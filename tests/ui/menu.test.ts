import { freshApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

async function openMenu(seeds = [{ input: '1', name: 'Home' }]) {
  const app = await freshApp({ seeds })
  app.render(app.App)
  await app.fireEvent.click(await app.screen.findByRole('button', { name: 'Menu' }))
  const dialog = await app.screen.findByRole('dialog', { name: 'Menu' })
  return { ...app, dialog, within: (await import('@testing-library/svelte')).within }
}

const savedSeeds = (store: { getItem(k: string): string | null }) =>
  JSON.parse(store.getItem('mc-tfg-anvil:v1:state')!).seeds as { name: string; input: string }[]

test('the header shows the active seed and opens the menu from it', async () => {
  const app = await freshApp({ seeds: [{ input: '1', name: 'Home' }] })
  app.render(app.App)
  await app.fireEvent.click(await app.screen.findByRole('button', { name: /Home/ }))
  expect(await app.screen.findByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
})

test('adding a duplicate warns first and adds on the second press', async () => {
  const { dialog, within, fireEvent, store } = await openMenu()
  const d = within(dialog)
  await fireEvent.click(d.getByRole('button', { name: 'Add seed' }))
  await fireEvent.input(d.getByLabelText('World seed'), { target: { value: '+1' } })
  await fireEvent.click(d.getByRole('button', { name: 'Save' }))
  expect(d.getByText(/already in the library/)).toBeInTheDocument()
  expect(savedSeeds(store)).toHaveLength(1)
  await fireEvent.click(d.getByRole('button', { name: 'Save' }))
  expect(savedSeeds(store)).toHaveLength(2)
})

test('an invalid seed is refused', async () => {
  const { dialog, within, fireEvent, store } = await openMenu()
  await fireEvent.click(within(dialog).getByRole('button', { name: 'Add seed' }))
  await fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
  expect(within(dialog).getByText('Enter a number or a text seed')).toBeInTheDocument()
  expect(savedSeeds(store)).toHaveLength(1)
})

test('the add form stays hidden until asked for, and cancel hides it again', async () => {
  const { dialog, within, fireEvent } = await openMenu()
  const d = within(dialog)
  expect(d.queryByLabelText('World seed')).toBeNull()
  await fireEvent.click(d.getByRole('button', { name: 'Add seed' }))
  expect(d.getByLabelText('World seed')).toBeInTheDocument()
  await fireEvent.click(d.getByRole('button', { name: 'Cancel' }))
  expect(d.queryByLabelText('World seed')).toBeNull()
})

test('renaming a seed', async () => {
  const { dialog, within, fireEvent, store } = await openMenu()
  const d = within(dialog)
  await fireEvent.click(d.getByRole('button', { name: 'Rename' }))
  await fireEvent.input(d.getByDisplayValue('Home'), { target: { value: 'Server' } })
  await fireEvent.click(d.getByRole('button', { name: 'Save' }))
  expect(savedSeeds(store)[0]!.name).toBe('Server')
})

test('escape in the rename field cancels the rename but keeps the menu open', async () => {
  const { dialog, within, fireEvent, store, screen } = await openMenu()
  const d = within(dialog)
  await fireEvent.click(d.getByRole('button', { name: 'Rename' }))
  const field = d.getByDisplayValue('Home')
  await fireEvent.input(field, { target: { value: 'Changed' } })
  await fireEvent.keyDown(field, { key: 'Escape' })
  expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
  expect(d.queryByDisplayValue('Changed')).toBeNull()
  expect(savedSeeds(store)[0]!.name).toBe('Home')
})

test('deleting asks for confirmation; deleting the last seed returns to the welcome screen', async () => {
  const { dialog, within, fireEvent, store, screen } = await openMenu()
  const d = within(dialog)
  await fireEvent.click(d.getByRole('button', { name: 'Delete' }))
  expect(d.getByText('Delete the seed “Home”?')).toBeInTheDocument()
  expect(savedSeeds(store)).toHaveLength(1)
  await fireEvent.click(d.getAllByRole('button', { name: 'Delete' }).at(-1)!)
  expect(savedSeeds(store)).toHaveLength(0)
  expect(await screen.findByTestId('welcome-screen')).toBeInTheDocument()
})

test('choosing a seed makes it active', async () => {
  const { dialog, within, fireEvent, store } = await openMenu([
    { input: '1', name: 'A' },
    { input: '2', name: 'B' },
  ])
  const rows = within(dialog).getAllByRole('listitem')
  await fireEvent.click(within(rows[1]!).getByRole('button', { name: /^Use/ }))
  expect(JSON.parse(store.getItem('mc-tfg-anvil:v1:state')!).activeSeedId).toBe('s1')
})

test('the theme can be set by hand', async () => {
  const { dialog, within, fireEvent } = await openMenu()
  const d = within(dialog)
  expect(d.getByRole('radio', { name: 'Auto' })).toBeChecked()
  await fireEvent.click(d.getByRole('radio', { name: 'Dark' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('the menu holds the language switch and the home link', async () => {
  const { dialog, within } = await openMenu()
  const d = within(dialog)
  expect(d.getByLabelText('Language')).toBeInTheDocument()
  expect(d.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '#/welcome')
})

test('the menu closes', async () => {
  const { dialog, within, fireEvent, screen } = await openMenu()
  await fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

describe('the menu is a real modal', () => {
  // Regression (review I-2, I-3): same "Use" name on every seed row; focus stayed behind the menu.
  test('seed rows are named after their seed', async () => {
    const { dialog, within } = await openMenu([
      { input: '1', name: 'Alpha' },
      { input: '2', name: 'Beta' },
    ])
    const d = within(dialog)
    expect(d.getByRole('button', { name: /Beta/ })).toBeInTheDocument()
    expect(d.getByRole('button', { name: /Alpha/ })).toHaveAttribute('aria-current', 'true')
  })

  test('opening moves focus into the menu and closing returns it to the menu button', async () => {
    const { dialog, within, fireEvent, screen } = await openMenu()
    expect(dialog.contains(document.activeElement)).toBe(true)
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Menu' }))
  })

  test('the page behind the menu is inert', async () => {
    const { screen } = await openMenu()
    expect(screen.getByTestId('main-content')).toHaveAttribute('inert')
  })

  test('tab stays inside the menu', async () => {
    const { dialog, fireEvent } = await openMenu()
    const focusable = [...dialog.querySelectorAll<HTMLElement>('button, input, select, a[href]')]
    focusable.at(-1)!.focus()
    await fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(focusable[0])
    await fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(focusable.at(-1))
  })

  test('ctrl+k does not reach the search behind an open menu', async () => {
    const { fireEvent, screen } = await openMenu()
    await fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true })
    expect(document.activeElement).not.toBe(screen.getByLabelText('Search recipes'))
  })
})
