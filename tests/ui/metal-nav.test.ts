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

test('lists every metal, with its groups and counts under the chosen one, and Other at the end', async () => {
  const { screen } = await renderNav()
  const nav = screen.getByRole('navigation', { name: 'Metals' })
  const metals = [...nav.querySelectorAll('[data-metal]')].map((x) => (x as HTMLElement).dataset.metal)
  expect(metals).toEqual(['copper', 'bronze'])
  expect(screen.getByRole('button', { name: /Tools\s*1/ })).toHaveAttribute('aria-current', 'true')
  expect(screen.queryByRole('button', { name: /Armor/ })).toBeNull() // copper has no armor
  expect(screen.getByRole('button', { name: /Other\s*1/ })).toBeInTheDocument()
})

test('choosing a metal opens its groups and picks the first one', async () => {
  const { screen, fireEvent, appState, onpick } = await renderNav()
  await fireEvent.click(screen.getByRole('button', { name: /^Bronze/ }))
  expect(appState.ui).toMatchObject({ metal: 'bronze', group: 'tool' })
  expect(screen.getByRole('button', { name: /Armor\s*1/ })).toBeInTheDocument()
  expect(onpick).not.toHaveBeenCalled() // a metal only opens its groups; the drawer stays open
})

test('choosing a group under a metal shows that group', async () => {
  const { screen, fireEvent, appState, onpick } = await renderNav()
  await fireEvent.click(screen.getByRole('button', { name: /^Bronze/ }))
  await fireEvent.click(screen.getByRole('button', { name: /Armor/ }))
  expect(appState.ui).toMatchObject({ metal: 'bronze', group: 'armor' })
  expect(onpick).toHaveBeenCalled()
})

test('Other picks the recipes without a metal', async () => {
  const { screen, fireEvent, appState } = await renderNav()
  await fireEvent.click(screen.getByRole('button', { name: /Other/ }))
  expect(appState.ui.group).toBe('other')
  expect(screen.getByRole('button', { name: /Other/ })).toHaveAttribute('aria-current', 'true')
})

test('in russian, metals show the english name in brackets', async () => {
  const { screen } = await renderNav('ru')
  expect(screen.getByRole('button', { name: /медь \(Copper\)/ })).toBeInTheDocument()
})

test('on a phone the metals open in a drawer that closes once a group is picked', async () => {
  const { freshApp } = await import('./helpers')
  const app = await freshApp({ seeds: [{ input: '1' }] })
  app.render(app.App)
  await app.fireEvent.click(await app.screen.findByRole('button', { name: /Copper · Tools/ }))
  const drawer = app.screen.getByRole('dialog', { name: 'Metals' })
  expect(drawer.contains(document.activeElement)).toBe(true)
  await app.fireEvent.click(app.within(drawer).getByRole('button', { name: /Other/ }))
  expect(app.screen.queryByRole('dialog', { name: 'Metals' })).toBeNull()
  expect(app.screen.getAllByTestId('recipe-item').map((x) => x.dataset.recipe)).toEqual([
    'afc:anvil/tree_tap',
  ])
})
