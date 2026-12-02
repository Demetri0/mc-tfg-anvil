import { computeTarget } from '../../src/lib/core/target'
import { freshApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const ID = 'tfc:anvil/copper_pickaxe_head'
const stored = (store: { getItem(k: string): string | null }) =>
  JSON.parse(store.getItem('mc-tfg-anvil:v1:state')!) as { seeds: { input: string }[]; activeSeedId: string }

test('choosing a recipe puts it and the seed in the address', async () => {
  const app = await freshApp({ seeds: [{ input: '-7347267541319917241' }] })
  app.render(app.App)
  await app.fireEvent.click((await app.screen.findAllByTestId('recipe-item'))[0]!)
  await vi.waitFor(() => expect(location.hash).toBe(`#/r/${ID}?seed=-7347267541319917241`))
})

test('a custom recipe travels with its rules', async () => {
  const app = await freshApp({
    seeds: [{ input: '1' }],
    hash: '#/r/tfc:anvil/test?seed=1&rules=hit_last,draw_last',
  })
  app.render(app.App)
  expect(await app.screen.findByText('No hit order meets these rules.')).toBeInTheDocument()
})

test('pasting a new link into the address bar switches to it', async () => {
  const app = await freshApp({ seeds: [{ input: '1' }] })
  app.render(app.App)
  await app.screen.findAllByTestId('recipe-item')
  location.hash = `#/r/${ID}?seed=777`
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  await vi.waitFor(() =>
    expect(Number(app.screen.getByTestId('target').textContent)).toBe(computeTarget(777n, ID)),
  )
})

test('an unknown recipe in a link says so', async () => {
  const app = await freshApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/nope?seed=1' })
  app.render(app.App)
  expect(await app.screen.findByText(/tfc:anvil\/nope/)).toBeInTheDocument()
})

test('a custom recipe without rules is still shareable', async () => {
  const app = await freshApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/mine?seed=1&rules=' })
  app.render(app.App)
  expect(await app.screen.findByText('tfc:anvil/mine')).toBeInTheDocument()
})

test('a shared link uses its seed without adding it to the library', async () => {
  const app = await freshApp({ hash: `#/r/${ID}?seed=12345` })
  app.render(app.App)
  expect(Number((await app.screen.findByTestId('target')).textContent)).toBe(computeTarget(12345n, ID))
  expect(JSON.parse(app.store.getItem('mc-tfg-anvil:v1:state') ?? '{"seeds":[]}').seeds).toEqual([])
  expect(app.screen.getByRole('button', { name: /Seed 12345.*from the link/ })).toBeInTheDocument()
})

test('a link seed that is in the library shows its name and leaves the library alone', async () => {
  const app = await freshApp({
    seeds: [
      { input: '1', name: 'A' },
      { input: '12345', name: 'B' },
    ],
    hash: `#/r/${ID}?seed=12345`,
  })
  app.render(app.App)
  expect(Number((await app.screen.findByTestId('target')).textContent)).toBe(computeTarget(12345n, ID))
  expect(app.screen.getByRole('button', { name: 'B' })).toBeInTheDocument()
  const s = stored(app.store)
  expect(s.seeds).toHaveLength(2)
  expect(s.activeSeedId).toBe('s0')
})

test('the link seed can be saved to the library from the menu', async () => {
  const app = await freshApp({ hash: `#/r/${ID}?seed=12345` })
  app.render(app.App)
  await app.screen.findByTestId('target')
  await app.fireEvent.click(app.screen.getByRole('button', { name: 'Menu' }))
  await app.fireEvent.click(app.screen.getByRole('button', { name: 'Save to library' }))
  expect(stored(app.store).seeds.map((s) => s.input)).toEqual(['12345'])
})

test('choosing a library seed replaces the link seed and updates the address', async () => {
  const app = await freshApp({ seeds: [{ input: '1', name: 'Mine' }], hash: `#/r/${ID}?seed=12345` })
  app.render(app.App)
  await app.screen.findByTestId('target')
  await app.fireEvent.click(app.screen.getByRole('button', { name: 'Menu' }))
  await app.fireEvent.click(app.screen.getByRole('button', { name: /^Use Mine/ }))
  await app.fireEvent.click(app.screen.getByRole('button', { name: 'Close' }))
  expect(Number(app.screen.getByTestId('target').textContent)).toBe(computeTarget(1n, ID))
  await vi.waitFor(() => expect(location.hash).toBe(`#/r/${ID}?seed=1`))
})

test('deleting a library seed leaves the address as it is', async () => {
  const app = await freshApp({
    seeds: [
      { input: '1', name: 'A' },
      { input: '2', name: 'B' },
    ],
  })
  app.render(app.App)
  await app.fireEvent.click((await app.screen.findAllByTestId('recipe-item'))[0]!)
  await vi.waitFor(() => expect(location.hash).toContain('seed=1'))
  const before = location.hash
  await app.fireEvent.click(app.screen.getByRole('button', { name: 'Menu' }))
  const d = app.within(app.screen.getByRole('dialog', { name: 'Menu' }))
  await app.fireEvent.click(d.getAllByRole('button', { name: 'Delete' })[1]!)
  await app.fireEvent.click(d.getAllByRole('button', { name: 'Delete' }).at(-1)!)
  expect(stored(app.store).seeds).toHaveLength(1)
  expect(location.hash).toBe(before)
})
