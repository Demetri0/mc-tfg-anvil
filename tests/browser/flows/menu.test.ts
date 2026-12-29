import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { minimalDataset } from '../../fixtures/datasets'
import { renderApp, reopenApp } from '../support/render'
import { chainCard, chips, isMarked } from '../support/queries'
import { focusControl, tabCycle } from '../support/actions'

const menu = () => page.getByRole('dialog', { name: m.nav_menu() })
const openMenu = async () => {
  await renderApp({ seeds: [{ input: '1', name: 'Base' }] })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await expect.element(menu()).toBeVisible()
}

test('Escape closes the menu and focus returns to the menu button', async () => {
  await openMenu()
  await userEvent.keyboard('{Escape}')
  await expect.element(menu()).not.toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: m.nav_menu() })).toHaveFocus()
})

test('closing the menu opened from the seed chip returns focus to that chip', async () => {
  const seedName = 'Base'
  await renderApp({ seeds: [{ input: '1', name: seedName }] })
  const opener = page.getByRole('banner').getByRole('button', { name: seedName, exact: true })
  await opener.click()
  await expect.element(menu()).toBeVisible()
  await userEvent.keyboard('{Escape}')
  await expect.element(opener).toHaveFocus()
})

test('a click on the backdrop closes the menu', async () => {
  await openMenu()
  await page.getByRole('presentation').click({ position: { x: 5, y: 5 } })
  await expect.element(menu()).not.toBeInTheDocument()
})

test('Tab and Shift+Tab go round the menu and never leave it', async () => {
  await openMenu()
  await expect.element(menu().getByRole('button', { name: m.close() })).toHaveFocus()
  const forward = await tabCycle(menu())
  const back = await tabCycle(menu(), { back: true })
  expect(back).toHaveLength(forward.length)
})

test('the GitHub star button is reachable with Tab inside the menu', async () => {
  // Regression: github-buttons draws it in a closed shadow root, which the trap cannot see; as the last item the
  // trap wrapped Tab back to the top before it, so the keyboard never reached it.
  await openMenu()
  await expect.element(menu().getByRole('button', { name: m.close() })).toHaveFocus()
  const forward = await tabCycle(menu())
  await expect
    .poll(() => forward.some((el) => menu().getByTestId('github-stars').element().contains(el)))
    .toBe(true)
})

test('the menu holds the language switch and the home link', async () => {
  await openMenu()
  await expect.element(menu().getByRole('combobox', { name: m.language() })).toBeVisible()
  await expect.element(menu().getByRole('link', { name: m.nav_about() })).toHaveAttribute('href', '#/welcome')
})
test('the menu closes', async () => {
  await openMenu()
  await menu().getByRole('button', { name: m.close() }).click()
  await expect.element(menu()).not.toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: m.nav_menu() })).toHaveFocus()
})
test('the page behind the menu is inert', async () => {
  await openMenu()
  // Regression: the header remained reachable behind the open menu.
  await expect.element(menu()).toHaveAttribute('aria-modal', 'true')
  focusControl(page.getByRole('banner').getByRole('button', { name: m.nav_menu() }))
  await expect.element(menu().getByRole('button', { name: m.close() })).toHaveFocus()
})
test('ctrl+k does not reach the search behind an open menu', async () => {
  await openMenu()
  await userEvent.keyboard('{Control>}k{/Control}')
  await expect.element(page.getByRole('combobox', { name: m.search_label() })).not.toHaveFocus()
})
test('the menu has the GitHub star button', async () => {
  await openMenu()
  await expect.element(menu().getByTestId('github-stars')).toBeVisible()
})
test('the theme can be set by hand', async () => {
  await openMenu()
  await expect.element(menu().getByRole('radio', { name: m.theme_system() })).toBeChecked()
  await menu().getByRole('radio', { name: m.theme_dark() }).click()
  await expect.poll(() => document.documentElement.dataset.theme).toBe('dark')
  await reopenApp({ seeds: [{ input: '1' }] })
  await expect.poll(() => document.documentElement.dataset.theme).toBe('dark')
})
const newest = '0.13.21'
async function openPackSwitch(upstream: string | null) {
  await renderApp({
    seeds: [{ input: '1' }],
    network: { dataset: (v) => ({ ...minimalDataset(), packVersion: v }), upstream },
  })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  return menu().getByRole('combobox', { name: m.pack_label() })
}
test('the pack version switch remembers selected data across reopen', async () => {
  let select = await openPackSwitch('0.13.21')
  await expect.element(select).toHaveValue('bundled:tfg-0.13.21')
  await expect
    .element(select.getByRole('option', { name: m.pack_latest({ version: '0.13.21' }) }))
    .toBeInTheDocument()
  await select.selectOptions('bundled:tfg-0.13.19')
  await page.getByRole('button', { name: m.close() }).click()
  await expect.element(page.getByRole('banner').getByText('0.13.19', { exact: true })).toBeVisible()
  const network = { dataset: (v: string) => ({ ...minimalDataset(), packVersion: v }), upstream: '0.13.21' }
  await reopenApp({ network })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  select = menu().getByRole('combobox', { name: m.pack_label() })
  await expect.element(select).toHaveValue('bundled:tfg-0.13.19')
  await select.selectOptions('bundled:tfg-0.13.21')
  await page.getByRole('button', { name: m.close() }).click()
  await expect.element(page.getByRole('banner').getByText('0.13.21', { exact: true })).toBeVisible()
  await reopenApp({
    network: { dataset: (v) => ({ ...minimalDataset(), packVersion: v }), upstream: '0.13.22' },
  })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await expect
    .element(menu().getByRole('combobox', { name: m.pack_label() }))
    .toHaveValue('bundled:tfg-0.13.21')
})
test('a newer pack release on GitHub drops "latest" and says the data is behind', async () => {
  const select = await openPackSwitch('0.13.22')
  await expect.element(menu().getByText(m.pack_upstream_newer({ version: '0.13.22' }))).toBeVisible()
  await expect.element(select.getByRole('option', { name: newest, exact: true })).toBeInTheDocument()
  await expect
    .element(select.getByRole('option', { name: m.pack_latest({ version: '0.13.21' }) }))
    .not.toBeInTheDocument()
})
test('without an answer from GitHub nothing is claimed', async () => {
  const select = await openPackSwitch(null)
  await expect.element(select.getByRole('option', { name: newest, exact: true })).toBeInTheDocument()
  await expect
    .element(menu().getByText(m.pack_upstream_newer({ version: '0.13.22' })))
    .not.toBeInTheDocument()
})

// Regression: switching packs unmounted the calculator, losing hit marks and the search draft even on failure.
test('a pack switch keeps the open card while it loads', async () => {
  let finish!: (response: Response) => void
  const pending = new Promise<Response>((resolve) => {
    finish = resolve
  })
  const { stores } = await renderApp({
    hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1',
    network: {
      dataset: (v) => (v === '0.13.19' ? pending : minimalDataset()),
    },
  })
  await chips(chainCard()).nth(1).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  const search = page.getByRole('combobox', { name: m.search_label() })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await menu().getByRole('combobox', { name: m.pack_label() }).selectOptions('bundled:tfg-0.13.19')
  await expect.element(menu().getByRole('status')).toHaveTextContent(m.pack_switching({ version: '0.13.19' }))
  await page.getByRole('button', { name: m.close() }).click()
  await expect.element(chainCard()).toBeVisible()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await search.fill('pick')
  await expect.element(search).toHaveValue('pick')
  finish(new Response('', { status: 503 }))
  await expect.poll(() => stores.datasetState.switchError).toEqual({ packVersion: '0.13.19' })
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await expect.element(search).toHaveValue('pick')
})

// Regression: after a successful pack switch the hit marks stayed, though the other version may plan the forging differently.
test('a successful pack switch clears the hit marks', async () => {
  const { stores } = await renderApp({
    hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1',
    network: { dataset: () => minimalDataset() },
  })
  await page.getByRole('button', { name: m.work_open() }).click()
  await page.getByRole('button', { name: m.work_apply() }).click()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).toBeVisible()
  await chips(chainCard()).nth(1).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await chips(chainCard()).first().click()
  await page.getByRole('button', { name: m.fix_more(), exact: false }).click()
  await page.getByRole('button', { name: m.fix_close() }).click()
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).toBeVisible()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await menu().getByRole('combobox', { name: m.pack_label() }).selectOptions('bundled:tfg-0.13.19')
  await expect.poll(() => stores.datasetState.source?.id).toBe('bundled:tfg-0.13.19')
  await page.getByRole('button', { name: m.close() }).click()
  await expect.element(chainCard()).toBeVisible()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(false)
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).not.toBeInTheDocument()
})
