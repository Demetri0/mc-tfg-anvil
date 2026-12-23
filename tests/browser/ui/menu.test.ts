import { userEvent } from 'vitest/browser'
import { renderApp } from '../helpers'

afterEach(() => vi.unstubAllGlobals())

async function openMenu(seeds = [{ input: '1', name: 'Home' }]) {
  const app = await renderApp({ seeds })
  await app.getByRole('button', { name: 'Menu' }).click()
  const dialog = app.getByRole('dialog', { name: 'Menu' })
  return { ...app, screen: app, dialog }
}

const savedSeeds = (localStorage: { getItem(k: string): string | null }) =>
  JSON.parse(localStorage.getItem('mc-tfg-anvil:v1:state')!).seeds as { name: string; input: string }[]

test('the header shows the active seed and opens the menu from it', async () => {
  const app = await renderApp({ seeds: [{ input: '1', name: 'Home' }] })
  await app.getByRole('button', { name: /Home/ }).click()
  await expect.element(app.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
})

test('adding a duplicate warns first and adds on the second press', async () => {
  const { dialog } = await openMenu()
  const d = dialog
  await d.getByRole('button', { name: 'Add seed' }).click()
  await d.getByLabelText('World seed').fill('+1')
  await d.getByRole('button', { name: 'Save' }).click()
  await expect.element(d.getByText(/already in the library/)).toBeInTheDocument()
  expect(savedSeeds(localStorage)).toHaveLength(1)
  await d.getByRole('button', { name: 'Save' }).click()
  expect(savedSeeds(localStorage)).toHaveLength(2)
})

test('an invalid seed is refused', async () => {
  const { dialog } = await openMenu()
  await dialog.getByRole('button', { name: 'Add seed' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect.element(dialog.getByText('Enter a number or a text seed')).toBeInTheDocument()
  expect(savedSeeds(localStorage)).toHaveLength(1)
})

test('the add form stays hidden until asked for, and cancel hides it again', async () => {
  const { dialog } = await openMenu()
  const d = dialog
  await expect.element(d.getByLabelText('World seed')).not.toBeInTheDocument()
  await d.getByRole('button', { name: 'Add seed' }).click()
  await expect.element(d.getByLabelText('World seed')).toBeInTheDocument()
  await d.getByRole('button', { name: 'Cancel' }).click()
  await expect.element(d.getByLabelText('World seed')).not.toBeInTheDocument()
})

test('renaming a seed', async () => {
  const { dialog } = await openMenu()
  const d = dialog
  await d.getByRole('button', { name: 'Rename' }).click()
  await d.getByLabelText('Name (optional)').fill('Server')
  await d.getByRole('button', { name: 'Save' }).click()
  expect(savedSeeds(localStorage)[0]!.name).toBe('Server')
})

test('escape in the rename field cancels the rename but keeps the menu open', async () => {
  const { dialog, screen } = await openMenu()
  const d = dialog
  await d.getByRole('button', { name: 'Rename' }).click()
  const field = d.getByLabelText('Name (optional)')
  await field.fill('Changed')
  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
  await expect.element(d.getByLabelText('Name (optional)')).not.toBeInTheDocument()
  expect(savedSeeds(localStorage)[0]!.name).toBe('Home')
})

test('deleting asks for confirmation; deleting the last seed returns to the welcome screen', async () => {
  const { dialog, screen } = await openMenu()
  const d = dialog
  await d.getByRole('button', { name: 'Delete' }).click()
  await expect.element(d.getByText('Delete the seed “Home”?')).toBeInTheDocument()
  expect(savedSeeds(localStorage)).toHaveLength(1)
  await d.getByRole('button', { name: 'Delete' }).all().at(-1)!.click()
  expect(savedSeeds(localStorage)).toHaveLength(0)
  await expect.element(screen.getByTestId('welcome-screen')).toBeInTheDocument()
})

test('choosing a seed makes it active', async () => {
  const { dialog } = await openMenu([
    { input: '1', name: 'A' },
    { input: '2', name: 'B' },
  ])
  const rows = dialog.getByRole('listitem').all()
  await rows[1]!.getByRole('button', { name: /^Use/ }).click()
  expect(JSON.parse(localStorage.getItem('mc-tfg-anvil:v1:state')!).activeSeedId).toBe('s1')
})

test('the theme can be set by hand', async () => {
  const { dialog } = await openMenu()
  const d = dialog
  await expect.element(d.getByRole('radio', { name: 'Auto' })).toBeChecked()
  await d.getByRole('radio', { name: 'Dark' }).click()
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('the menu holds the language switch and the home link', async () => {
  const { dialog } = await openMenu()
  const d = dialog
  await expect.element(d.getByRole('combobox', { name: 'Language' })).toBeInTheDocument()
  await expect.element(d.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '#/welcome')
})

test('the menu closes', async () => {
  const { dialog, screen } = await openMenu()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument()
})

describe('the menu is a real modal', () => {
  // Regression (review I-2, I-3): same "Use" name on every seed row; focus stayed behind the menu.
  test('seed rows are named after their seed', async () => {
    const { dialog } = await openMenu([
      { input: '1', name: 'Alpha' },
      { input: '2', name: 'Beta' },
    ])
    const d = dialog
    await expect.element(d.getByRole('button', { name: /Beta/ })).toBeInTheDocument()
    await expect.element(d.getByRole('button', { name: /Alpha/ })).toHaveAttribute('aria-current', 'true')
  })

  test('opening moves focus into the menu and closing returns it to the menu button', async () => {
    const { dialog, screen } = await openMenu()
    expect(dialog.element().contains(document.activeElement)).toBe(true)
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect.element(screen.getByRole('button', { name: 'Menu' })).toHaveFocus()
  })

  test('the page behind the menu is inert', async () => {
    const { screen } = await openMenu()
    await expect.element(screen.getByTestId('main-content')).toHaveAttribute('inert')
    // Regression: the header (seed chip, menu button) stayed reachable behind the open menu
    expect(screen.getByRole('button', { name: 'Menu' }).element().closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('dialog').element().closest('[inert]')).toBeNull()
  })

  test('tab stays inside the menu', async () => {
    const { dialog } = await openMenu()
    const focusable = [...dialog.element().querySelectorAll<HTMLElement>('button, input, select, a[href]')]
    focusable.at(-1)!.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(focusable[0])
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(focusable.at(-1))
  })

  test('ctrl+k does not reach the search behind an open menu', async () => {
    const { screen } = await openMenu()
    await userEvent.keyboard('{Control>}k{/Control}')
    await expect.element(screen.getByLabelText('Search recipes')).not.toHaveFocus()
  })
})
