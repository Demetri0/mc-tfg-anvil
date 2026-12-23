import MetalNav from '../../../src/lib/components/MetalNav.svelte'
import { page } from 'vitest/browser'
import { renderApp, renderWith } from '../helpers'
import type { Dataset } from '../../../src/lib/data/schema'
import { minimalDataset } from '../../fixtures/datasets'
import { metalsMain } from '../../../src/lib/prefs'

const METALS_MAIN_KEY = metalsMain.key

function navDataset(): Dataset {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze', ru: 'бронза' }, tier: 2 })
  d.families.push({ key: 'helmet', name: { en: 'Helmet' }, group: 'armor' })
  const base = d.recipes[0]!
  d.recipes.push(
    { ...base, id: 'tfc:anvil/bronze_pickaxe_head', metal: 'bronze', tier: 2 },
    { ...base, id: 'tfc:anvil/bronze_helmet', family: 'helmet', metal: 'bronze', group: 'armor' },
  )
  return d
}

async function renderNav(locale: 'en' | 'ru' = 'en') {
  const onpick = vi.fn()
  const tl = await renderWith(MetalNav, { dataset: navDataset(), locale, onpick })
  const { appState } = tl.stores
  return { ...tl, screen: tl, appState, onpick }
}

test('lists every metal and Other, with no subgroups', async () => {
  const { screen } = await renderNav()
  const nav = screen.getByRole('navigation', { name: 'Metals' })
  const metals = [...nav.element().querySelectorAll('[data-metal]')].map(
    (x) => (x as HTMLElement).dataset.metal,
  )
  expect(metals).toEqual(['copper', 'bronze'])
  await expect
    .element(screen.getByRole('button', { name: /^Copper/ }))
    .toHaveAttribute('aria-current', 'true')
  await expect.element(screen.getByRole('button', { name: /Tools|Armor/ })).not.toBeInTheDocument()
  await expect.element(screen.getByRole('button', { name: /Other\s*1/ })).toBeInTheDocument()
})

test('choosing a metal shows it and closes the drawer', async () => {
  const { screen, appState, onpick } = await renderNav()
  await screen.getByRole('button', { name: /^Bronze/ }).click()
  expect(appState.ui.metal).toBe('bronze')
  expect(appState.ui.group).not.toBe('other')
  await expect
    .element(screen.getByRole('button', { name: /^Bronze/ }))
    .toHaveAttribute('aria-current', 'true')
  expect(onpick).toHaveBeenCalled()
})

test('Other picks the recipes without a metal', async () => {
  const { screen, appState } = await renderNav()
  await screen.getByRole('button', { name: /Other/ }).click()
  expect(appState.ui.group).toBe('other')
  await expect.element(screen.getByRole('button', { name: /Other/ })).toHaveAttribute('aria-current', 'true')
  await expect.element(screen.getByRole('button', { name: /^Copper/ })).not.toHaveAttribute('aria-current')
})

test('in russian, metals show the english name in brackets', async () => {
  const { screen } = await renderNav('ru')
  await expect.element(screen.getByRole('button', { name: /медь \(Copper\)/ })).toBeInTheDocument()
})

test('on a phone the metals open in a drawer that closes once something is picked', async () => {
  await page.viewport(360, 740)
  const app = await renderApp({ seeds: [{ input: '1' }] })
  await app.getByRole('button', { name: /^Copper/ }).click()
  const drawer = app.getByRole('dialog', { name: 'Metals' })
  expect(drawer.element().contains(document.activeElement)).toBe(true)
  await drawer.getByRole('button', { name: /Other/ }).click()
  await expect.element(app.getByRole('dialog', { name: 'Metals' })).not.toBeInTheDocument()
  expect(
    app
      .getByTestId('recipe-item')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.recipe),
  ).toEqual(['afc:anvil/tree_tap'])
})

test('choosing another metal keeps the open item and shows it in that metal', async () => {
  const app = await renderApp({
    seeds: [{ input: '1' }],
    fetch: vi.fn(async () => new Response(JSON.stringify(navDataset()))),
  })
  const nav = app.getByRole('navigation', { name: 'Metals' })
  await nav.getByRole('button', { name: /^Bronze/ }).click()
  const items = app.getByTestId('recipe-item').all()
  await items.find((x) => /Pickaxe Head/.test(x.element().textContent!))!.click()
  await expect
    .element(app.getByTestId('chain-step'))
    .toHaveAttribute('data-id', 'tfc:anvil/bronze_pickaxe_head')

  await nav.getByRole('button', { name: /^Copper/ }).click()
  await expect
    .element(app.getByTestId('chain-step'))
    .toHaveAttribute('data-id', 'tfc:anvil/copper_pickaxe_head')
  await expect.poll(() => app.getByTestId('card-title').element().textContent ?? '').toMatch(/Pickaxe Head/)
})

test('a metal without the open item says so, keeps the choice, and shows it again on a metal that has it', async () => {
  const app = await renderApp({
    seeds: [{ input: '1' }],
    fetch: vi.fn(async () => new Response(JSON.stringify(navDataset()))),
  })
  const nav = app.getByRole('navigation', { name: 'Metals' })
  await nav.getByRole('button', { name: /^Bronze/ }).click()
  const items = app.getByTestId('recipe-item').all()
  await items.find((x) => /Helmet/.test(x.element().textContent!))!.click()
  await expect.element(app.getByTestId('chain-step')).toHaveAttribute('data-id', 'tfc:anvil/bronze_helmet')

  // copper makes no helmet: no card from some other metal, a note instead
  await nav.getByRole('button', { name: /^Copper/ }).click()
  await expect.element(app.getByTestId('card-title')).not.toBeInTheDocument()
  const note = app.getByTestId('not-in-metal')
  await expect.poll(() => note.element().textContent ?? '').toMatch(/Unable to build there\..*Helmet.*Copper/)
  // shown as an alert box, announced politely
  await expect.element(note).toHaveAttribute('role', 'status')
  await expect.element(note).toHaveClass('alert')
  expect(app.stores.appState.ui.selected).toBe('family:helmet')

  await nav.getByRole('button', { name: /^Bronze/ }).click()
  await expect.element(app.getByTestId('chain-step')).toHaveAttribute('data-id', 'tfc:anvil/bronze_helmet')
})

test('a recipe without a family stays on its own page: another metal or Other says where it is made', async () => {
  // Regression: the red steel bucket and the paper (no family) stayed open on every metal page
  const d = navDataset()
  d.recipes.push({
    ...d.recipes[1]!,
    id: 'tfc:anvil/bronze_bucket',
    metal: 'bronze',
    group: 'tool',
    output: { item: 'x:bucket', name: { en: 'Bucket' }, count: 1 },
  })
  const app = await renderApp({
    seeds: [{ input: '1' }],
    fetch: vi.fn(async () => new Response(JSON.stringify(d))),
  })
  const nav = app.getByRole('navigation', { name: 'Metals' })
  await nav.getByRole('button', { name: /^Bronze/ }).click()
  await app.getByTestId('recipe-item').filter({ hasText: 'Bucket' }).click()
  await expect.element(app.getByTestId('card-title')).toHaveTextContent('Bucket')

  await nav.getByRole('button', { name: /^Copper/ }).click()
  await expect.element(app.getByTestId('card-title')).not.toBeInTheDocument()
  const note = app.getByTestId('not-in-metal')
  await expect
    .poll(() => note.element().textContent ?? '')
    .toMatch(/Unable to build there\..*Bucket.*made from Bronze/)
  await nav.getByRole('button', { name: /^Other/ }).click()
  await expect.poll(() => note.element().textContent ?? '').toMatch(/Bucket.*made from Bronze/)
  await nav.getByRole('button', { name: /^Bronze/ }).click()
  await expect.element(app.getByTestId('card-title')).toHaveTextContent('Bucket')

  // a recipe of no metal (the paper) is made on no metal page
  await nav.getByRole('button', { name: /^Other/ }).click()
  await app.getByTestId('recipe-item').filter({ hasText: 'Tree Tap' }).click()
  await expect.element(app.getByTestId('card-title')).toHaveTextContent('Tree Tap')
  await nav.getByRole('button', { name: /^Copper/ }).click()
  await expect.poll(() => note.element().textContent ?? '').toMatch(/Tree Tap.*is not made from Copper/)
})

afterEach(async () => {
  await page.viewport(1280, 800)
})

test('Favourites counts known goals and opens before every metal', async () => {
  const { screen, appState } = await renderNav()
  appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
  appState.toggleFavourite('missing:recipe')
  const button = screen.getByRole('button', { name: /Favourites\s*1/ })
  await expect.element(button).toBeInTheDocument()
  expect(getComputedStyle(button.element()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(button.element().parentElement?.classList.contains('favourites-item')).toBe(true)
  await button.click()
  expect(screen.container.querySelector('button')).toBe(button.element())
  await expect.element(button).not.toHaveClass('favourites')
  const star = button.element().querySelector('.favourite-icon')
  expect(star?.textContent).toBe('★')
  expect(star?.getAttribute('aria-hidden')).toBe('true')
  expect(appState.ui.group).toBe('fav')
  await expect.element(button).toHaveAttribute('aria-current', 'true')
  expect(
    button.element().compareDocumentPosition(screen.getByRole('button', { name: /Other/ }).element()) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test.each(['light', 'dark'])(
  '%s menu hover adds a veil and preserves only the current accent border',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    try {
      const { screen } = await renderNav()
      for (const name of [/Favourites/, /^Copper/, /^Bronze/]) {
        const button = screen.getByRole('button', { name })
        const node = button.element()
        const background = getComputedStyle(node).backgroundColor
        const border = getComputedStyle(node).borderColor
        await button.hover()
        expect(getComputedStyle(node).backgroundColor).toBe(background)
        expect(getComputedStyle(node).backgroundImage).toContain('linear-gradient')
        if (node.getAttribute('aria-current') === 'true')
          expect(getComputedStyle(node).borderColor).toBe(border)
        else expect(getComputedStyle(node).borderColor).not.toBe(border)
      }
    } finally {
      delete document.documentElement.dataset.theme
    }
  },
)

/** copper and tin are main metals, bronze is not */
function mainDataset(): Dataset {
  const d = navDataset()
  d.metals = d.metals.map((x) => (x.key === 'bronze' ? x : { ...x, main: true as const }))
  d.metals.push({ key: 'tin', name: { en: 'Tin' }, tier: 2, main: true })
  d.recipes.push({ ...d.recipes[0]!, id: 'tfc:anvil/tin_pickaxe_head', metal: 'tin', tier: 2 })
  return d
}

const listed = (root: HTMLElement) =>
  [...root.querySelectorAll('[data-metal]')].map((x) => (x as HTMLElement).dataset.metal)

test('the menu shows the main metals by default, with Main pressed', async () => {
  const screen = await renderWith(MetalNav, { dataset: mainDataset(), locale: 'en' })
  const group = screen.getByRole('group', { name: 'Metals shown' })
  await expect.element(group.getByRole('button', { name: 'Main' })).toHaveAttribute('aria-pressed', 'true')
  await expect.element(group.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false')
  expect(listed(screen.container)).toEqual(['copper', 'tin'])
  // the switch sits above Favourites, and Other stays
  expect(
    group.element().compareDocumentPosition(screen.getByRole('button', { name: /Favourites/ }).element()) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  await expect.element(screen.getByRole('button', { name: /Other/ })).toBeInTheDocument()
})

test('All lists every metal and is remembered for the next menu', async () => {
  const screen = await renderWith(MetalNav, { dataset: mainDataset(), locale: 'en' })
  await screen.getByRole('button', { name: 'All' }).click()
  expect(listed(screen.container)).toEqual(['copper', 'bronze', 'tin'])
  expect(localStorage.getItem(METALS_MAIN_KEY)).toBe('false')
  screen.unmount()

  const again = await renderWith(MetalNav, { dataset: mainDataset(), locale: 'en' }, { keepStorage: true })
  await expect.element(again.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
  expect(listed(again.container)).toEqual(['copper', 'bronze', 'tin'])
  await again.getByRole('button', { name: 'Main' }).click()
  expect(listed(again.container)).toEqual(['copper', 'tin'])
  expect(localStorage.getItem(METALS_MAIN_KEY)).toBe('true')
})

test('Main keeps the open metal listed even when it is not a main one', async () => {
  const screen = await renderWith(MetalNav, { dataset: mainDataset(), locale: 'en' })
  screen.stores.appState.setUi({ metal: 'bronze', group: 'tool' })
  await expect.poll(() => listed(screen.container)).toEqual(['copper', 'bronze', 'tin'])
  await expect
    .element(screen.getByRole('button', { name: /^Bronze/ }))
    .toHaveAttribute('aria-current', 'true')
})

test('a dataset without main metals shows no switch', async () => {
  const { screen } = await renderNav()
  await expect.element(screen.getByRole('group', { name: 'Metals shown' })).not.toBeInTheDocument()
})

test('the switch buttons are touch-sized and fit the phone drawer', async () => {
  await page.viewport(360, 740)
  const screen = await renderWith(MetalNav, { dataset: mainDataset(), locale: 'ru' }, { locale: 'ru' })
  for (const name of ['Основные', 'Все']) {
    const box = screen.getByRole('button', { name }).element().getBoundingClientRect()
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.right).toBeLessThanOrEqual(360)
  }
})
