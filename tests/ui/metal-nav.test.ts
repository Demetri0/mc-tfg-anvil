import type { Dataset } from '../../src/lib/data/schema'
import { minimalDataset } from '../data/fixtures'
import { MemoryStorage, setLocalStorage } from '../state/helpers'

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
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: MetalNav } = await import('../../src/lib/components/MetalNav.svelte')
  const { appState } = await import('../../src/lib/state/stores.svelte')
  const onpick = vi.fn()
  tl.render(MetalNav, { dataset: navDataset(), locale, onpick })
  return { ...tl, appState, onpick }
}

test('lists every metal and Other, with no subgroups', async () => {
  const { screen } = await renderNav()
  const nav = screen.getByRole('navigation', { name: 'Metals' })
  const metals = [...nav.querySelectorAll('[data-metal]')].map((x) => (x as HTMLElement).dataset.metal)
  expect(metals).toEqual(['copper', 'bronze'])
  expect(screen.getByRole('button', { name: /^Copper/ })).toHaveAttribute('aria-current', 'true')
  expect(screen.queryByRole('button', { name: /Tools|Armor/ })).toBeNull()
  expect(screen.getByRole('button', { name: /Other\s*1/ })).toBeInTheDocument()
})

test('choosing a metal shows it and closes the drawer', async () => {
  const { screen, fireEvent, appState, onpick } = await renderNav()
  await fireEvent.click(screen.getByRole('button', { name: /^Bronze/ }))
  expect(appState.ui.metal).toBe('bronze')
  expect(appState.ui.group).not.toBe('other')
  expect(screen.getByRole('button', { name: /^Bronze/ })).toHaveAttribute('aria-current', 'true')
  expect(onpick).toHaveBeenCalled()
})

test('Other picks the recipes without a metal', async () => {
  const { screen, fireEvent, appState } = await renderNav()
  await fireEvent.click(screen.getByRole('button', { name: /Other/ }))
  expect(appState.ui.group).toBe('other')
  expect(screen.getByRole('button', { name: /Other/ })).toHaveAttribute('aria-current', 'true')
  expect(screen.getByRole('button', { name: /^Copper/ })).not.toHaveAttribute('aria-current')
})

test('in russian, metals show the english name in brackets', async () => {
  const { screen } = await renderNav('ru')
  expect(screen.getByRole('button', { name: /медь \(Copper\)/ })).toBeInTheDocument()
})

test('on a phone the metals open in a drawer that closes once something is picked', async () => {
  const { freshApp } = await import('./helpers')
  const app = await freshApp({ seeds: [{ input: '1' }] })
  app.render(app.App)
  const toggles = await app.screen.findAllByRole('button', { name: /^Copper/ })
  await app.fireEvent.click(toggles.find((b) => b.getAttribute('aria-haspopup') === 'dialog')!)
  const drawer = app.screen.getByRole('dialog', { name: 'Metals' })
  expect(drawer.contains(document.activeElement)).toBe(true)
  await app.fireEvent.click(app.within(drawer).getByRole('button', { name: /Other/ }))
  expect(app.screen.queryByRole('dialog', { name: 'Metals' })).toBeNull()
  expect(app.screen.getAllByTestId('recipe-item').map((x) => x.dataset.recipe)).toEqual([
    'afc:anvil/tree_tap',
  ])
})

test('choosing another metal keeps the open item and shows it in that metal', async () => {
  const { freshApp } = await import('./helpers')
  const app = await freshApp({
    seeds: [{ input: '1' }],
    fetch: vi.fn(async () => new Response(JSON.stringify(navDataset()))),
  })
  app.render(app.App)
  const { within } = app
  const nav = await app.screen.findByRole('navigation', { name: 'Metals' })
  await app.fireEvent.click(within(nav).getByRole('button', { name: /^Bronze/ }))
  const items = await app.screen.findAllByTestId('recipe-item')
  await app.fireEvent.click(items.find((x) => /Pickaxe Head/.test(x.textContent!))!)
  expect(app.screen.getByText('tfc:anvil/bronze_pickaxe_head')).toBeInTheDocument()

  await app.fireEvent.click(within(nav).getByRole('button', { name: /^Copper/ }))
  expect(app.screen.getByText('tfc:anvil/copper_pickaxe_head')).toBeInTheDocument()
  expect(app.screen.getByTestId('card-title').textContent).toMatch(/Pickaxe Head/)
})

test('a metal without the open item says so, keeps the choice, and shows it again on a metal that has it', async () => {
  const { freshApp } = await import('./helpers')
  const app = await freshApp({
    seeds: [{ input: '1' }],
    fetch: vi.fn(async () => new Response(JSON.stringify(navDataset()))),
  })
  app.render(app.App)
  const { within } = app
  const nav = await app.screen.findByRole('navigation', { name: 'Metals' })
  await app.fireEvent.click(within(nav).getByRole('button', { name: /^Bronze/ }))
  const items = await app.screen.findAllByTestId('recipe-item')
  await app.fireEvent.click(items.find((x) => /Helmet/.test(x.textContent!))!)
  expect(app.screen.getByText('tfc:anvil/bronze_helmet')).toBeInTheDocument()

  // copper makes no helmet: no card from some other metal, a note instead
  await app.fireEvent.click(within(nav).getByRole('button', { name: /^Copper/ }))
  expect(app.screen.queryByTestId('card-title')).toBeNull()
  const note = app.screen.getByTestId('not-in-metal')
  expect(note.textContent).toMatch(/Unable to build there\..*Helmet.*Copper/)
  // shown as an alert box, announced politely
  expect(note).toHaveAttribute('role', 'status')
  expect(note).toHaveClass('alert')
  const { appState } = await import('../../src/lib/state/stores.svelte')
  expect(appState.ui.selected).toBe('family:helmet')

  await app.fireEvent.click(within(nav).getByRole('button', { name: /^Bronze/ }))
  expect(app.screen.getByText('tfc:anvil/bronze_helmet')).toBeInTheDocument()
})
