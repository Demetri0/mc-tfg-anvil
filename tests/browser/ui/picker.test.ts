import { tick } from 'svelte'
import RecipePicker from '../../../src/lib/components/RecipePicker.svelte'
import { page } from 'vitest/browser'
import { blockStorage } from '../storage'
import { getFavGrouped, setFavGrouped } from '../../../src/lib/fav-grouped'
import { renderApp, renderWith } from '../helpers'
import type { Dataset } from '../../../src/lib/data/schema'
import { chainDataset, minimalDataset } from '../../fixtures/datasets'

function pickerDataset(): Dataset {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze', ru: 'бронза' }, tier: 2 })
  d.families.push({ key: 'sword_blade', name: { en: 'Sword Blade' }, group: 'tool' })
  const base = d.recipes[0]!
  d.recipes.push(
    { ...base, id: 'tfc:anvil/bronze_pickaxe_head', metal: 'bronze', tier: 2 },
    { ...base, id: 'tfc:anvil/copper_sword_blade', family: 'sword_blade', metal: 'copper' },
  )
  return d
}

export async function renderPicker(locale: 'en' | 'ru' = 'en') {
  const onselect = vi.fn()
  const tl = await renderWith(RecipePicker, { dataset: pickerDataset(), locale, onselect })
  const { appState } = tl.stores
  return { ...tl, screen: tl, onselect, appState }
}

test('the chosen metal filters the grid to recipes in that metal', async () => {
  const { screen, appState } = await renderPicker()
  expect(
    screen
      .getByTestId('recipe-item')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.sel),
  ).toEqual(['family:pickaxe_head', 'family:sword_blade'])
  appState.setUi({ metal: 'bronze' })
  await tick()
  expect(
    screen
      .getByTestId('recipe-item')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.sel),
  ).toEqual(['family:pickaxe_head'])
})

test('clicking an item selects it', async () => {
  const { screen, onselect } = await renderPicker()
  await screen.getByTestId('recipe-item').all()[0]!.click()
  expect(onselect).toHaveBeenCalledWith('family:pickaxe_head')
})

test('russian names show in russian with the english name on a line below, falling back to english', async () => {
  const { screen } = await renderPicker('ru')
  const items = screen
    .getByTestId('recipe-item')
    .all()
    .map((x) => [
      x.element().querySelector('.title')!.textContent!.trim(),
      x.element().querySelector('.alt')?.textContent?.trim(),
    ])
  // the English name goes on its own grey line below, without brackets
  expect(items).toEqual([
    ['оголовье кирки', 'Pickaxe Head'],
    ['Sword Blade', undefined],
  ])
})

test('english shows no brackets', async () => {
  const { screen } = await renderPicker('en')
  const items = screen
    .getByTestId('recipe-item')
    .all()
    .map((x) => x.element().querySelector('.title')!.textContent!.trim())
  expect(items).toEqual(['Pickaxe Head', 'Sword Blade'])
})

test('the other group lists standalone recipes by output name', async () => {
  const { screen, appState } = await renderPicker()
  appState.setUi({ group: 'other' })
  await tick()
  expect(
    screen
      .getByTestId('recipe-item')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.sel),
  ).toEqual(['recipe:afc:anvil/tree_tap'])
  await expect.element(screen.getByText('Tree Tap')).toBeInTheDocument()
})

test('the grid is grouped by input material, each group with its own heading', async () => {
  const d = pickerDataset()
  d.families.push({ key: 'mace_head', name: { en: 'Mace Head' }, group: 'tool' })
  d.recipes.push({
    ...d.recipes[0]!,
    id: 'tfc:anvil/copper_mace_head',
    family: 'mace_head',
    input: { item: '#forge:double_ingots/copper', name: { en: 'Copper Double Ingot' } },
  })
  const tl = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
  const groups = tl.getByRole('group', { name: /^From:/ }).all()
  expect(groups.map((g) => g.element().getAttribute('aria-label'))).toEqual([
    'From: Copper Ingot',
    'From: Copper Double Ingot',
  ])
  expect(
    groups[0]!
      .getByTestId('recipe-item')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.sel),
  ).toEqual(['family:pickaxe_head', 'family:sword_blade'])
  expect(
    groups[1]!
      .getByTestId('recipe-item')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.sel),
  ).toEqual(['family:mace_head'])
  expect(groups[0]!.element().textContent).not.toMatch(/from: Copper Ingot/)
})

test('inputs with the same name form one group even when one is a tag and one an item', async () => {
  // Regression: "#forge:ingots/copper" and "minecraft:copper_ingot" both read "Copper Ingot" but made two groups.

  const d = pickerDataset()
  const sword = d.recipes.find((r) => r.family === 'sword_blade')!
  sword.input = { item: 'minecraft:copper_ingot', name: { en: 'Copper Ingot', ru: 'Медный слиток' } }
  const tl = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
  expect(tl.getByRole('group', { name: /^From:/ }).all()).toHaveLength(1)
})

test('with a known form the group heading is short: the form with the material icon', async () => {
  const d = pickerDataset()
  for (const r of d.recipes) r.input = { ...r.input, kind: { en: 'Ingot', ru: 'Слиток' }, icon: 1 }
  const tl = await renderWith(RecipePicker, { dataset: d, locale: 'ru', onselect: vi.fn() })
  const group = tl.getByRole('group', { name: /Слиток/ })
  const head = group.element().querySelector('.input-head')!
  expect(head.textContent!.replace(/\s+/g, ' ').trim()).toBe('Слиток (Ingot)')
  expect(head.querySelector('.ico')).not.toBeNull()
})

test('a metal page groups recipes by input first, then into faint Tools / Armor / Parts subgroups', async () => {
  const d = pickerDataset()
  d.families.push(
    { key: 'helmet', name: { en: 'Helmet' }, group: 'armor' },
    { key: 'chestplate', name: { en: 'Chestplate' }, group: 'armor' },
  )
  const plate = { item: '#forge:plates/bronze', name: { en: 'Bronze Plate' } }
  d.recipes.push(
    { ...d.recipes[0]!, id: 'tfc:anvil/bronze_helmet', family: 'helmet', metal: 'bronze', group: 'armor' },
    {
      ...d.recipes[0]!,
      id: 'tfc:anvil/bronze_chestplate',
      family: 'chestplate',
      metal: 'bronze',
      group: 'armor',
      input: plate,
    },
  )
  const tl = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
  const { appState } = tl.stores

  appState.setUi({ metal: 'bronze', group: 'tool' })

  await tick()
  // the input is the top level; no top-level Tools / Armor sections any more
  expect(tl.getByRole('region').all()).toEqual([])
  const inputs = tl.getByRole('group', { name: /^From:/ }).all()
  expect(inputs.map((g) => g.element().getAttribute('aria-label'))).toEqual([
    'From: Copper Ingot',
    'From: Bronze Plate',
  ])
  const cats = (g: ReturnType<typeof page.getByRole>) =>
    g
      .getByRole('group', { name: /^(Tools|Armor|Parts|Other)$/ })
      .all()
      .map((c) => [
        c.element().getAttribute('aria-label'),
        c
          .getByTestId('recipe-item')
          .all()
          .map((x) => (x.element() as HTMLElement).dataset.recipe),
      ])
  expect(cats(inputs[0]!)).toEqual([
    ['Tools', ['tfc:anvil/bronze_pickaxe_head']],
    ['Armor', ['tfc:anvil/bronze_helmet']],
  ])
  expect(cats(inputs[1]!)).toEqual([['Armor', ['tfc:anvil/bronze_chestplate']]])
  // the category is a quiet second-level label, under the input heading
  const label = inputs[0]!.element().querySelector('.cat-head')!
  expect(label.textContent!.trim()).toMatch(/^Tools/)
  expect(inputs[0]!.element().querySelector('.input-head')!.compareDocumentPosition(label)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
})

describe('standalone recipes made from a metal', () => {
  async function render(group: 'tool' | 'other') {
    const d = pickerDataset()
    d.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!.metal = 'copper'
    d.recipes.push({
      ...d.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!,
      id: 'tfc:anvil/paper',
      metal: undefined,
    })
    const tl = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
    const { appState } = tl.stores

    appState.setUi({ metal: 'copper', group })

    await tick()
    return tl
  }

  test('show on their metal page in an Other section', async () => {
    const tl = await render('tool')
    const other = tl.getByRole('group', { name: 'Other' })
    expect(
      other
        .getByTestId('recipe-item')
        .all()
        .map((x) => (x.element() as HTMLElement).dataset.recipe),
    ).toEqual(['afc:anvil/tree_tap'])
  })

  test('the Other page keeps only recipes without a metal', async () => {
    const tl = await render('other')
    expect(
      tl
        .getByTestId('recipe-item')
        .all()
        .map((x) => (x.element() as HTMLElement).dataset.recipe),
    ).toEqual(['tfc:anvil/paper'])
  })
})

test('a weld uses its first input with a kind for the metal-page heading; welds without kinds share an unheaded bucket', async () => {
  const d = chainDataset()
  const chestplate = d.welds.find((w) => w.family === 'chestplate')!
  chestplate.inputs[1].kind = { en: 'Double Plate' }
  const tl = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
  const group = tl.getByRole('group', { name: 'From: Double Plate' })
  await expect.element(group.getByText('chestplate', { exact: true })).toBeInTheDocument()
  const unheaded = [...tl.container.querySelectorAll('.input-group')].filter(
    (g) => !g.querySelector('.input-head'),
  )
  expect(unheaded).toHaveLength(1)
  expect(unheaded[0]!.querySelector('[data-recipe="tfc:welding/wrought_iron_double_ingot"]')).not.toBeNull()
  expect(unheaded[0]!.querySelector('[data-recipe="tfc:anvil/wrought_iron_shield"]')).toBeNull()
})

test('a recipe input without a kind keeps its input-name heading on a metal page', async () => {
  const d = minimalDataset()
  expect(d.recipes[0]!.input.kind).toBeUndefined()
  const tl = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
  const group = tl.getByRole('group', { name: 'From: Copper Ingot' })
  await expect.element(group.getByRole('heading', { name: 'Copper Ingot' })).toBeInTheDocument()
  await expect.element(group.getByTestId('recipe-item')).toBeInTheDocument()
})

test.each(['en', 'ru'] as const)(
  'weld tiles in Armor have a corner badge and open the chain at 360 px (%s)',
  async (locale) => {
    await page.viewport(360, 740)
    try {
      const d = chainDataset()
      d.anvils!['2']!.icon = 1
      const app = await renderApp({ dataset: d, locale, hash: '#/m/wrought_iron?seed=12345' })
      const armor = app.getByRole('group', { name: locale === 'en' ? 'Armor' : 'Броня', exact: true })
      const tile = armor.getByRole('button', {
        name: locale === 'en' ? /^(Weld )?chestplate/ : /^(Сварка )?Нагрудник/,
      })
      await expect.element(tile).toBeInTheDocument()
      const badge = tile.element().querySelector('[role="img"]')!
      expect(badge).not.toBeNull()
      expect(badge.getAttribute('aria-label')).toBe(locale === 'en' ? 'Weld' : 'Сварка')
      expect(badge.querySelector('.ico')?.getAttribute('style')).toContain('18px')
      expect(badge.querySelector('.ico')?.getAttribute('style')).toContain('background-position: -18px 0px')
      expect(getComputedStyle(badge).position).toBe('absolute')
      const box = tile.element().getBoundingClientRect()
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
      await tile.click()
      await expect.element(app.getByTestId('chain')).toBeInTheDocument()
      expect(app.getByTestId('chain-step').elements().at(-1)?.getAttribute('data-id')).toBe(
        'tfc:welding/wrought_iron_chestplate',
      )
    } finally {
      await page.viewport(1280, 720)
    }
  },
)

test('favourites page picks a family in its own metal and opens that recipe card', async () => {
  const screen = await renderApp({ dataset: pickerDataset(), hash: '#/fav?seed=1' })
  const { appState } = screen.stores
  appState.toggleFavourite('tfc:anvil/bronze_pickaxe_head')
  appState.setUi({ group: 'fav', metal: 'copper' })
  await tick()
  await screen.getByTestId('recipe-item').click()
  expect(appState.ui.metal).toBe('bronze')
  expect(appState.ui.group).toBe('fav')
  await expect.element(screen.getByTestId('chain')).toBeInTheDocument()
  expect(screen.getByTestId('chain-step').elements().at(-1)?.getAttribute('data-id')).toBe(
    'tfc:anvil/bronze_pickaxe_head',
  )
})

const recipeIds = (element: Element) =>
  [...element.querySelectorAll<HTMLElement>('[data-testid="recipe-item"]')].map((e) => e.dataset.recipe)

const regularGroups = (container: Element) =>
  [...container.querySelectorAll('.input-group')].map((g) => ({
    label: g.getAttribute('aria-label'),
    items: recipeIds(g),
    categories: [...g.querySelectorAll('.cat')].map((c) => c.getAttribute('aria-label')),
  }))

test('metal favourites come first, contain only this metal, and leave regular groups unchanged', async () => {
  const { screen, appState } = await renderPicker()
  const before = regularGroups(screen.container)
  appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
  appState.toggleFavourite('tfc:anvil/bronze_pickaxe_head')
  await tick()
  const favourites = screen.getByRole('group', { name: 'Favourites', exact: true })
  await expect.element(favourites.getByRole('heading', { name: 'Favourites' })).toBeInTheDocument()
  expect(recipeIds(favourites.element())).toEqual(['tfc:anvil/copper_pickaxe_head'])
  expect(screen.container.querySelector('.cat')).toBe(favourites.element())
  expect(regularGroups(screen.container)).toEqual(before)
  const regularItem = screen
    .getByRole('group', { name: /^From:/ })
    .getByTestId('recipe-item')
    .first()
  await expect.element(regularItem.getByText('Favourite', { exact: true })).toHaveClass('sr-only')
  await expect.element(regularItem).toHaveAttribute('data-favourite', 'true')
})

test('Other favourites contain only recipes without a metal', async () => {
  const { screen, appState } = await renderPicker()
  appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
  appState.toggleFavourite('afc:anvil/tree_tap')
  appState.setUi({ group: 'other' })
  await tick()
  const favourites = screen.getByRole('group', { name: 'Favourites', exact: true })
  await expect.element(favourites.getByRole('heading', { name: 'Favourites' })).toBeInTheDocument()
  expect(recipeIds(favourites.element())).toEqual(['afc:anvil/tree_tap'])
})

test.each([{ ids: [] }, { ids: ['missing:recipe'] }])(
  'metal page has no favourites category for $ids',
  async ({ ids }) => {
    const { screen, appState } = await renderPicker()
    for (const id of ids) appState.toggleFavourite(id)
    await tick()
    expect(screen.getByRole('group', { name: 'Favourites', exact: true }).all()).toHaveLength(0)
    expect(regularGroups(screen.container)[0]?.items).toEqual([
      'tfc:anvil/copper_pickaxe_head',
      'tfc:anvil/copper_sword_blade',
    ])
  },
)

test('favourites page shows its empty message or one newest-first grid without input headings or empty notes', async () => {
  const { screen, appState } = await renderPicker()
  appState.setUi({ group: 'fav' })
  await tick()
  await expect
    .element(screen.getByText('Nothing here yet. Tap ☆ on a chain card to add it.'))
    .toBeInTheDocument()
  expect(screen.container.querySelectorAll('.note.empty')).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Group by metal' }).all()).toHaveLength(0)
  appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
  appState.toggleFavourite('tfc:anvil/bronze_pickaxe_head')
  await tick()
  expect(screen.container.querySelector('[data-favourite]')).toBeNull()
  expect(screen.container.querySelector('[data-testid=recipe-item] .sr-only')).toBeNull()
  const toggle = screen.getByRole('button', { name: 'Group by metal' })
  await expect.element(toggle).toHaveAttribute('aria-pressed', 'true')
  expect(recipeIds(screen.container)).toEqual([
    'tfc:anvil/copper_pickaxe_head',
    'tfc:anvil/bronze_pickaxe_head',
  ])
  expect(screen.container.querySelectorAll('.input-head')).toHaveLength(2)
  await toggle.click()
  expect(localStorage.getItem('mc-tfg-anvil:fav-grouped')).toBe('false')
  expect(recipeIds(screen.container)).toEqual([
    'tfc:anvil/bronze_pickaxe_head',
    'tfc:anvil/copper_pickaxe_head',
  ])
  expect(screen.container.querySelector('[data-favourite]')).toBeNull()
  expect(screen.container.querySelector('[data-testid=recipe-item] .sr-only')).toBeNull()
  expect(screen.container.querySelectorAll('.grid')).toHaveLength(1)
  expect(screen.container.querySelectorAll('.input-head, .cat-head, .input-group')).toHaveLength(0)
  expect(screen.container.querySelectorAll('.note.empty')).toHaveLength(0)
})

test('grouped favourites follow metal order, keep newest first within each, and put Other last', async () => {
  const { screen, appState } = await renderPicker('ru')
  for (const id of [
    'afc:anvil/tree_tap',
    'tfc:anvil/copper_pickaxe_head',
    'tfc:anvil/bronze_pickaxe_head',
    'tfc:anvil/copper_sword_blade',
  ])
    appState.toggleFavourite(id)
  appState.setUi({ group: 'fav' })
  await tick()
  expect(recipeIds(screen.container)).toEqual([
    'tfc:anvil/copper_sword_blade',
    'tfc:anvil/copper_pickaxe_head',
    'tfc:anvil/bronze_pickaxe_head',
    'afc:anvil/tree_tap',
  ])
  const headings = [...screen.container.querySelectorAll('.input-head')]
  expect(headings.map((x) => x.textContent?.trim())).toEqual(['медь (Copper)', 'бронза (Bronze)', 'Other'])
  expect(headings[0]!.querySelector('.ico')).not.toBeNull()
})

test('grouping preference survives a new picker', async () => {
  const first = await renderPicker()
  first.appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
  first.appState.setUi({ group: 'fav' })
  await tick()
  await first.screen.getByRole('button', { name: 'Group by metal' }).click()
  await first.unmount()
  const next = await renderWith(
    RecipePicker,
    { dataset: pickerDataset(), locale: 'en', onselect: vi.fn() },
    { keepStorage: true },
  )
  next.stores.appState.setUi({ group: 'fav' })
  await tick()
  await expect
    .element(next.getByRole('button', { name: 'Group by metal' }))
    .toHaveAttribute('aria-pressed', 'false')
})

test.each(['light', 'dark'])(
  '%s picker hover veils selected and plain items while preserving selection',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    try {
      const { screen, appState } = await renderPicker()
      appState.setUi({ selected: 'family:pickaxe_head' })
      await tick()
      for (const item of screen.getByTestId('recipe-item').all()) {
        const node = item.element()
        const before = getComputedStyle(node)
        const background = before.backgroundColor
        const border = before.borderColor
        const shadow = before.boxShadow
        await item.hover()
        expect(getComputedStyle(node).backgroundColor).toBe(background)
        expect(getComputedStyle(node).backgroundImage).toContain('linear-gradient')
        if (node.getAttribute('aria-pressed') === 'true') {
          expect(getComputedStyle(node).borderColor).toBe(border)
          expect(getComputedStyle(node).boxShadow).toBe(shadow)
        }
      }
    } finally {
      delete document.documentElement.dataset.theme
    }
  },
)

test('blocked preference storage defaults on and allows toggling', async () => {
  const { screen, appState } = await renderPicker()
  appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
  appState.setUi({ group: 'fav' })
  await tick()
  blockStorage()
  expect(getFavGrouped()).toBe(true)
  expect(() => setFavGrouped(false)).not.toThrow()
  await screen.getByRole('button', { name: 'Group by metal' }).click()
  await expect
    .element(screen.getByRole('button', { name: 'Group by metal' }))
    .toHaveAttribute('aria-pressed', 'false')
})

test.each(['light', 'dark'])(
  '%s favourite picker items have a corner mark without consuming text space',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    try {
      const { screen, appState } = await renderPicker()
      appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
      await tick()
      const items = screen
        .getByTestId('recipe-item')
        .all()
        .map((x) => x.element())
      const favourite = items.find((x) => x.hasAttribute('data-favourite'))!
      const plain = items.find((x) => !x.hasAttribute('data-favourite'))!
      expect(getComputedStyle(favourite).backgroundColor).toBe(getComputedStyle(plain).backgroundColor)
      expect(getComputedStyle(favourite, '::before').width).toBe('10px')
      expect(favourite.querySelector('.sr-only')?.textContent).toBe('Favourite')
      expect(favourite.textContent).not.toContain('★')
    } finally {
      delete document.documentElement.dataset.theme
    }
  },
)

test('grouped favourites fit 360 px and the toggle has a 44 px touch target', async () => {
  await page.viewport(360, 740)
  try {
    const { screen, appState } = await renderPicker()
    appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
    appState.setUi({ group: 'fav' })
    await tick()
    const toggle = screen.getByRole('button', { name: 'Group by metal' }).element()
    expect(toggle.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(toggle.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
  } finally {
    await page.viewport(1280, 800)
  }
})

test('the grouping toggle sits in the title row, pinned to the right edge', async () => {
  const { screen, appState } = await renderPicker()
  appState.setUi({ group: 'fav' })
  appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
  await tick()
  const toggle = screen.getByRole('button', { name: 'Group by metal' }).element()
  const row = screen.container.querySelector('.current')!
  expect(toggle.parentElement).toBe(row)
  const picker = screen.container.querySelector('.picker')!.getBoundingClientRect()
  expect(Math.abs(picker.right - toggle.getBoundingClientRect().right)).toBeLessThan(1)
})

test('a metal page starts with Making the metal: the bloom steps in working order, not repeated below', async () => {
  const d = chainDataset()
  const tl = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
  tl.stores.appState.toggleFavourite('tfc:anvil/wrought_iron_plate')
  const making = tl.getByRole('group', { name: 'Making the metal' })
  await expect.element(making.getByRole('heading', { name: 'Making the metal' })).toBeInTheDocument()
  const ids = [...making.element().querySelectorAll('[data-recipe]')].map(
    (x) => (x as HTMLElement).dataset.recipe,
  )
  expect(ids).toEqual(['tfc:anvil/refined_iron_bloom', 'tfc:anvil/wrought_iron_from_bloom'])
  for (const id of ids) expect(tl.container.querySelectorAll(`[data-recipe="${id}"]`)).toHaveLength(1)
  // right under Favourites, above the input groups
  const favourites = tl.getByRole('group', { name: 'Favourites' }).element()
  const firstInput = tl.container.querySelector('.input-group')!
  expect(favourites.compareDocumentPosition(making.element()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(making.element().compareDocumentPosition(firstInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('a metal without making steps and the Other page have no Making the metal section', async () => {
  const tl = await renderWith(RecipePicker, { dataset: minimalDataset(), locale: 'en', onselect: vi.fn() })
  await expect.element(tl.getByTestId('recipe-item').first()).toBeInTheDocument()
  await expect.element(tl.getByRole('group', { name: 'Making the metal' })).not.toBeInTheDocument()
  tl.stores.appState.setUi({ group: 'other' })
  await tick()
  await expect.element(tl.getByRole('group', { name: 'Making the metal' })).not.toBeInTheDocument()
})

test('Making the metal names each step by what it makes, even a recipe of a family', async () => {
  const d = chainDataset()
  d.families.push({ key: 'ingot', name: { en: 'Ingot from Bloom' }, group: 'part' })
  Object.assign(
    d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_from_bloom')!,
    {
      family: 'ingot',
      group: 'part',
    },
  )
  const tl = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
  const making = tl.getByRole('group', { name: 'Making the metal' })
  await expect.element(making.getByRole('button', { name: /^Wrought Iron Ingot/ })).toBeInTheDocument()
  await expect.element(tl.getByText('Ingot from Bloom')).not.toBeInTheDocument()
})
