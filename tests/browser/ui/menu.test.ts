import { STATE_KEY } from '../../../src/lib/state/storage'
import { page, userEvent } from 'vitest/browser'
import { renderApp } from '../helpers'
import { minimalDataset } from '../../fixtures/datasets'

async function openMenu(seeds = [{ input: '1', name: 'Home' }]) {
  const app = await renderApp({ seeds })
  await app.getByRole('button', { name: 'Menu' }).click()
  const dialog = app.getByRole('dialog', { name: 'Menu' })
  return { ...app, screen: app, dialog }
}

const savedSeeds = (localStorage: { getItem(k: string): string | null }) =>
  JSON.parse(localStorage.getItem(STATE_KEY)!).seeds as { name: string; input: string }[]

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
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).activeSeedId).toBe('s1')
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

  test('the GitHub star button is reachable with Tab inside the menu', async () => {
    // Regression: github-buttons draws it in a closed shadow root, which the trap cannot see; as the last item the
    // trap wrapped Tab back to the top before it, so the keyboard never reached it.
    const { dialog } = await openMenu()
    const star = dialog.element().querySelector<HTMLElement>('[data-testid="github-stars"]')!
    await expect.poll(() => star.querySelector('a')).toBeNull() // drawn: the fallback link is gone
    const focusable = [...dialog.element().querySelectorAll<HTMLElement>('button, input, select, a[href]')]
    const before = focusable
      .filter((el) => el.compareDocumentPosition(star) & Node.DOCUMENT_POSITION_FOLLOWING)
      .at(-1)!
    before.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(star.firstElementChild)
  })

  test('ctrl+k does not reach the search behind an open menu', async () => {
    const { screen } = await openMenu()
    await userEvent.keyboard('{Control>}k{/Control}')
    await expect.element(screen.getByLabelText('Search recipes')).not.toHaveFocus()
  })
})

/** Bundled data answers with its own version; the pack's GitHub release API with `upstream` (or fails). */
function packFetch(upstream: string | null) {
  return vi.fn(async (url: string) => {
    if (String(url).startsWith('https://api.github.com/')) {
      return upstream
        ? new Response(JSON.stringify({ tag_name: upstream }))
        : new Response('', { status: 403 })
    }
    const version = /data\/([^/]+)\/dataset\.json/.exec(String(url))?.[1] ?? '?'
    return new Response(JSON.stringify({ ...minimalDataset(), packVersion: version }))
  }) as unknown as typeof fetch
}

async function openPackSwitch(upstream: string | null) {
  const app = await renderApp({ seeds: [{ input: '1' }], fetch: packFetch(upstream) })
  await expect.element(app.getByTestId('pack-version')).toHaveTextContent('0.13.21')
  await app.getByRole('button', { name: 'Menu' }).click()
  // the menu is rendered at the end of <body>, outside the app container
  return { app, select: page.getByRole('combobox', { name: 'TerraFirmaGreg-Modern version' }) }
}

test('the pack version switch loads the older data, remembers it, and the newest clears the choice', async () => {
  const { app, select } = await openPackSwitch('0.13.21')
  await expect.element(select).toHaveValue('bundled:tfg-0.13.21')
  await expect.element(page.getByRole('option', { name: '0.13.21 (latest)' })).toBeInTheDocument()
  await select.selectOptions('0.13.19')
  await expect.element(app.getByTestId('pack-version')).toHaveTextContent('0.13.19')
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).sourceId).toBe('bundled:tfg-0.13.19')
  await select.selectOptions('0.13.21 (latest)')
  await expect.element(app.getByTestId('pack-version')).toHaveTextContent('0.13.21')
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).sourceId).toBeUndefined()
})

test('a newer pack release on GitHub drops "latest" and says the data is behind', async () => {
  await openPackSwitch('0.13.22')
  await expect
    .element(page.getByTestId('pack-newer'))
    .toHaveTextContent('TerraFirmaGreg-Modern 0.13.22 is out; its recipes are not here yet.')
  expect(page.getByRole('option', { name: '0.13.21', exact: true }).element()).toBeTruthy()
  expect(document.querySelector('.pack option')?.textContent).not.toContain('latest')
})

test('without an answer from GitHub nothing is claimed', async () => {
  await openPackSwitch(null)
  await expect.element(page.getByRole('option', { name: '0.13.21', exact: true })).toBeInTheDocument()
  expect(document.querySelector('[data-testid="pack-newer"]')).toBeNull()
})

test('the menu has the GitHub star button', async () => {
  const app = await renderApp({ seeds: [{ input: '1' }] })
  await app.getByRole('button', { name: 'Menu' }).click()
  await expect.element(page.getByRole('dialog').getByTestId('github-stars')).toBeVisible()
})
