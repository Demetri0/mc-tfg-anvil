import { freshApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

async function openLibrary(seeds = [{ input: '1', name: 'Home' }]) {
  const app = await freshApp({ seeds })
  app.render(app.App)
  await app.fireEvent.click(await app.screen.findByRole('button', { name: 'Manage seeds' }))
  const dialog = await app.screen.findByRole('dialog', { name: 'Seed library' })
  return { ...app, dialog, within: (await import('@testing-library/svelte')).within }
}

const savedSeeds = (store: { getItem(k: string): string | null }) =>
  JSON.parse(store.getItem('mc-tfg-anvil:v1:state')!).seeds as { name: string; input: string }[]

test('adding a duplicate warns first and adds on the second press', async () => {
  const { dialog, within, fireEvent, store } = await openLibrary()
  const d = within(dialog)
  await fireEvent.input(d.getByLabelText('World seed'), { target: { value: '+1' } })
  await fireEvent.click(d.getByRole('button', { name: 'Add seed' }))
  expect(d.getByText(/already in the library/)).toBeInTheDocument()
  expect(savedSeeds(store)).toHaveLength(1)
  await fireEvent.click(d.getByRole('button', { name: 'Add seed' }))
  expect(savedSeeds(store)).toHaveLength(2)
})

test('an invalid seed is refused', async () => {
  const { dialog, within, fireEvent, store } = await openLibrary()
  await fireEvent.click(within(dialog).getByRole('button', { name: 'Add seed' }))
  expect(within(dialog).getByText('Enter a number or a text seed')).toBeInTheDocument()
  expect(savedSeeds(store)).toHaveLength(1)
})

test('renaming a seed', async () => {
  const { dialog, within, fireEvent, store } = await openLibrary()
  const d = within(dialog)
  await fireEvent.click(d.getByRole('button', { name: 'Rename' }))
  await fireEvent.input(d.getByDisplayValue('Home'), { target: { value: 'Server' } })
  await fireEvent.click(d.getByRole('button', { name: 'Save' }))
  expect(savedSeeds(store)[0]!.name).toBe('Server')
})

test('deleting asks for confirmation; deleting the last seed returns to the welcome screen', async () => {
  const { dialog, within, fireEvent, store, screen } = await openLibrary()
  const d = within(dialog)
  await fireEvent.click(d.getByRole('button', { name: 'Delete' }))
  expect(d.getByText('Delete the seed “Home”?')).toBeInTheDocument()
  expect(savedSeeds(store)).toHaveLength(1)
  await fireEvent.click(d.getAllByRole('button', { name: 'Delete' }).at(-1)!)
  expect(savedSeeds(store)).toHaveLength(0)
  expect(await screen.findByTestId('welcome-screen')).toBeInTheDocument()
})

test('choosing a seed makes it active', async () => {
  const { dialog, within, fireEvent, store } = await openLibrary([
    { input: '1', name: 'A' },
    { input: '2', name: 'B' },
  ])
  const rows = within(dialog).getAllByRole('listitem')
  await fireEvent.click(within(rows[1]!).getByRole('button', { name: 'Use' }))
  expect(JSON.parse(store.getItem('mc-tfg-anvil:v1:state')!).activeSeedId).toBe('s1')
})

test('the dialog closes', async () => {
  const { dialog, within, fireEvent, screen } = await openLibrary()
  await fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
