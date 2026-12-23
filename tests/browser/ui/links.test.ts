import { chainDataset } from '../../fixtures/datasets'
import { buildHash } from '../../../src/lib/share'
import { applyLink, linkOf } from '../../../src/lib/state/links'
import { resolveSelection } from '../../../src/lib/data/select'
import { computeTarget } from '../../../src/lib/core/target'
import { renderApp } from '../helpers'

afterEach(() => vi.unstubAllGlobals())

const ID = 'tfc:anvil/copper_pickaxe_head'
const stored = (store: { getItem(k: string): string | null }) =>
  JSON.parse(store.getItem('mc-tfg-anvil:v1:state')!) as { seeds: { input: string }[]; activeSeedId: string }

test('choosing a recipe puts it and the seed in the address', async () => {
  const app = await renderApp({ seeds: [{ input: '-7347267541319917241' }] })
  await app.getByTestId('recipe-item').first().click()
  await expect.poll(() => location.hash).toBe(`#/r/${ID}?seed=-7347267541319917241`)
})

test('a custom recipe travels with its rules', async () => {
  const app = await renderApp({
    seeds: [{ input: '1' }],
    hash: '#/r/tfc:anvil/test?seed=1&rules=hit_last,draw_last',
  })
  await expect.element(app.getByText('No hit order meets these rules.')).toBeInTheDocument()
})

test('pasting a new link into the address bar switches to it', async () => {
  const app = await renderApp({ seeds: [{ input: '1' }] })
  await expect.element(app.getByTestId('recipe-item').first()).toBeInTheDocument()
  location.hash = `#/r/${ID}?seed=777`
  await vi.waitFor(() =>
    expect(Number(app.getByTestId('target').element().textContent)).toBe(computeTarget(777n, ID)),
  )
})

test('an unknown recipe in a link says so', async () => {
  const app = await renderApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/nope?seed=1' })
  await expect.element(app.getByText(/tfc:anvil\/nope/)).toBeInTheDocument()
})

test('the unknown-recipe notice goes away once another recipe is picked', async () => {
  // Regression: only a hashchange cleared it, and picking writes the address with pushState
  const app = await renderApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/nope?seed=1' })
  await expect.element(app.getByText(/tfc:anvil\/nope/)).toBeInTheDocument()
  await app.getByTestId('recipe-item').first().click()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  await expect.element(app.getByText(/tfc:anvil\/nope/)).not.toBeInTheDocument()
})

test('a custom recipe without rules is still shareable', async () => {
  const app = await renderApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/mine?seed=1&rules=' })
  await app.getByRole('button', { name: /Target \d+, step details/ }).click()
  await expect.element(app.getByText('tfc:anvil/mine')).toBeInTheDocument()
})

test('a shared link uses its seed without adding it to the library', async () => {
  const app = await renderApp({ hash: `#/r/${ID}?seed=12345` })
  await expect
    .poll(() => Number(app.getByTestId('target').element().textContent))
    .toBe(computeTarget(12345n, ID))
  expect(JSON.parse(localStorage.getItem('mc-tfg-anvil:v1:state') ?? '{"seeds":[]}').seeds).toEqual([])
  await expect.element(app.getByRole('button', { name: /Seed 12345.*from the link/ })).toBeInTheDocument()
})

test('a link seed that is in the library becomes the active library seed, with its name', async () => {
  const app = await renderApp({
    seeds: [
      { input: '1', name: 'A' },
      { input: '12345', name: 'B' },
    ],
    hash: `#/r/${ID}?seed=12345`,
  })
  await expect
    .poll(() => Number(app.getByTestId('target').element().textContent))
    .toBe(computeTarget(12345n, ID))
  await expect.element(app.getByRole('button', { name: 'B' })).toBeInTheDocument()
  const s = stored(localStorage)
  expect(s.seeds).toHaveLength(2)
  expect(s.activeSeedId).toBe('s1')
})

test('the link seed can be saved to the library from the menu', async () => {
  const app = await renderApp({ hash: `#/r/${ID}?seed=12345` })
  await expect.element(app.getByTestId('target')).toBeInTheDocument()
  await app.getByRole('button', { name: 'Menu' }).click()
  await app.getByRole('button', { name: 'Save to library' }).click()
  expect(stored(localStorage).seeds.map((s) => s.input)).toEqual(['12345'])
})

test('choosing a library seed replaces the link seed and updates the address', async () => {
  const app = await renderApp({ seeds: [{ input: '1', name: 'Mine' }], hash: `#/r/${ID}?seed=12345` })
  await expect.element(app.getByTestId('target')).toBeInTheDocument()
  await app.getByRole('button', { name: 'Menu' }).click()
  await app.getByRole('button', { name: /^Use Mine/ }).click()
  await app.getByRole('button', { name: 'Close' }).click()
  expect(Number(app.getByTestId('target').element().textContent)).toBe(computeTarget(1n, ID))
  await expect.poll(() => location.hash).toBe(`#/r/${ID}?seed=1`)
})

test('deleting a library seed leaves the address as it is', async () => {
  const app = await renderApp({
    seeds: [
      { input: '1', name: 'A' },
      { input: '2', name: 'B' },
    ],
  })
  await app.getByTestId('recipe-item').first().click()
  await expect.poll(() => location.hash).toContain('seed=1')
  const before = location.hash
  await app.getByRole('button', { name: 'Menu' }).click()
  const d = app.getByRole('dialog', { name: 'Menu' })
  await d.getByRole('button', { name: 'Delete' }).all()[1]!.click()
  await d.getByRole('button', { name: 'Delete' }).all().at(-1)!.click()
  expect(stored(localStorage).seeds).toHaveLength(1)
  expect(location.hash).toBe(before)
})

test.each([
  ['#/m/andesite?seed=1', undefined],
  ['#/r/tfc:anvil/wrought_iron_from_bloom?seed=1', 'tfc:anvil/wrought_iron_from_bloom'],
  ['#/r/tfc:welding/wrought_iron_chestplate?seed=1', 'tfc:welding/wrought_iron_chestplate'],
])('%s opens the expected goal and metal', async (hash, id) => {
  const d = chainDataset()
  const app = await renderApp({ dataset: d, hash })
  await expect.element(app.getByTestId('calculator-screen')).toBeInTheDocument()
  await expect
    .poll(() => resolveSelection(d, app.stores.appState.ui.selected, app.stores.appState.ui.metal)?.id)
    .toBe(id)
  await expect.poll(() => location.hash).toContain(id ? `#/r/${id}?seed=1` : '#/m/wrought_iron?seed=1')
})

test('unknown via ids are dropped and chain options are runtime only and reset with the goal', async () => {
  const d = chainDataset()
  const app = await renderApp({
    dataset: d,
    hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=1&n=20&via=tfc:anvil/wrought_iron_rod,tfc:anvil/nope,tfc:anvil/wrought_iron_plate',
  })
  await expect.element(app.getByTestId('calculator-screen')).toBeInTheDocument()
  const state = app.stores.appState
  expect(state.chain).toEqual({ quantity: 20, via: ['tfc:anvil/wrought_iron_rod'] })
  const before = localStorage.getItem('mc-tfg-anvil:v1:state')
  state.setChain({ quantity: 3 })
  expect(localStorage.getItem('mc-tfg-anvil:v1:state')).toBe(before)
  state.setUi({ selected: 'recipe:tfc:anvil/wrought_iron_plate' })
  await expect.poll(() => state.chain).toEqual({ quantity: 1, via: [] })
  applyLink(state, d, { route: 'calculator', recipeId: 'tfc:anvil/wrought_iron_bolt_from_rod' })
  expect(state.chain).toEqual({ quantity: 1, via: [] })
})

test('favourites addresses preserve the page and the goal metal', async () => {
  const app = await renderApp({ hash: '#/fav?seed=1' })
  await expect.poll(() => app.stores.appState.ui.group).toBe('fav')
  expect(buildHash(linkOf(chainDataset(), app.stores.appState.ui, '1'))).toBe('#/fav?seed=1')
  applyLink(app.stores.appState, chainDataset(), {
    route: 'calculator',
    fav: true,
    recipeId: 'tfc:anvil/wrought_iron_plate',
  })
  await expect.poll(() => app.stores.appState.ui.group).toBe('fav')
  expect(app.stores.appState.ui.metal).toBe('wrought_iron')
  expect(buildHash(linkOf(chainDataset(), app.stores.appState.ui, '1'))).toBe(
    '#/r/tfc:anvil/wrought_iron_plate?seed=1&at=fav',
  )
})

test('a second custom link fills the custom recipe form with its own id', async () => {
  // Regression: the form read its initial value once, so it kept the first link's id
  const app = await renderApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/first?seed=1&rules=hit_last' })
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  location.hash = '#/r/tfc:anvil/second?seed=1&rules=hit_last'
  app.container.querySelector<HTMLElement>('details.custom summary')!.click()
  await expect.element(app.getByLabelText('Recipe id')).toHaveValue('tfc:anvil/second')
})
