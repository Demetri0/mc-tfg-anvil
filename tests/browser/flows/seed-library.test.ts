import { computeTarget } from '../../../src/lib/core/target'
import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp, reopenApp } from '../support/render'
import { startingWith } from '../support/queries'

const menu = () => page.getByRole('dialog', { name: m.nav_menu() })
const headerSeed = (name: string) =>
  page.getByRole('banner').getByRole('button', { name: startingWith(name) })
async function openMenu(seeds = [{ input: '1', name: 'Base' }]) {
  await renderApp({ seeds })
  await page.getByRole('button', { name: m.nav_menu() }).click()
}
async function savedMenu() {
  await reopenApp()
  await page.getByRole('button', { name: m.nav_menu() }).click()
}
const rows = () => menu().getByRole('listitem')

test('the header shows the active seed and opens the menu from it', async () => {
  await renderApp({ seeds: [{ input: '1', name: 'Base' }] })
  await headerSeed('Base').click()
  await expect.element(menu()).toBeVisible()
})
test('adding a duplicate warns first and adds on the second press', async () => {
  await openMenu()
  await menu().getByRole('button', { name: m.seed_add() }).click()
  await menu().getByLabelText(m.seed_label()).fill('+1')
  await menu().getByRole('button', { name: m.save() }).click()
  await expect.element(menu().getByText(m.seed_duplicate())).toBeVisible()
  await expect.poll(() => rows().elements().length).toBe(1)
  await menu().getByRole('button', { name: m.save() }).click()
  await expect.poll(() => rows().elements().length).toBe(2)
  await savedMenu()
  await expect.poll(() => rows().elements().length).toBe(2)
})
test('an invalid seed is refused', async () => {
  await openMenu()
  await menu().getByRole('button', { name: m.seed_add() }).click()
  await menu().getByRole('button', { name: m.save() }).click()
  await expect.element(menu().getByText(m.seed_invalid())).toBeVisible()
  await savedMenu()
  await expect.poll(() => rows().elements().length).toBe(1)
})
test('the add form stays hidden until asked for, and cancel hides it again', async () => {
  await openMenu()
  await expect.element(menu().getByLabelText(m.seed_label())).not.toBeInTheDocument()
  await menu().getByRole('button', { name: m.seed_add() }).click()
  await expect.element(menu().getByLabelText(m.seed_label())).toBeVisible()
  await menu().getByRole('button', { name: m.cancel() }).click()
  await expect.element(menu().getByLabelText(m.seed_label())).not.toBeInTheDocument()
})
test('renaming a seed', async () => {
  await openMenu()
  await menu().getByRole('button', { name: m.seed_rename() }).click()
  await menu().getByLabelText(m.seed_name_label()).fill('Server')
  await menu().getByRole('button', { name: m.save() }).click()
  await expect.element(menu().getByRole('button', { name: startingWith('Server') })).toBeVisible()
  await reopenApp()
  await expect.element(headerSeed('Server')).toBeVisible()
})
test('escape in the rename field cancels the rename but keeps the menu open', async () => {
  await openMenu()
  await menu().getByRole('button', { name: m.seed_rename() }).click()
  await menu().getByLabelText(m.seed_name_label()).fill('Changed')
  await userEvent.keyboard('{Escape}')
  await expect.element(menu()).toBeVisible()
  await expect.element(menu().getByLabelText(m.seed_name_label())).not.toBeInTheDocument()
  await reopenApp()
  await expect.element(headerSeed('Base')).toBeVisible()
})
test('deleting asks for confirmation; deleting the last seed returns to the welcome screen', async () => {
  await openMenu()
  await menu().getByRole('button', { name: m.seed_delete() }).click()
  await expect.element(menu().getByText(m.seed_delete_confirm({ name: 'Base' }))).toBeVisible()
  await expect.poll(() => rows().elements().length).toBe(1)
  await menu().getByRole('button', { name: m.seed_delete() }).click()
  await expect.element(page.getByRole('heading', { name: m.welcome_form_title() })).toBeVisible()
  await reopenApp()
  await expect.element(page.getByRole('heading', { name: m.welcome_form_title() })).toBeVisible()
})
test('choosing a seed makes it active', async () => {
  await openMenu([
    { input: '1', name: 'A' },
    { input: '2', name: 'B' },
  ])
  await menu()
    .getByRole('button', { name: m.seed_use_named({ name: 'B' }) })
    .click()
  await menu().getByRole('button', { name: m.close() }).click()
  await expect.element(headerSeed('B')).toBeVisible()
  await reopenApp()
  await expect.element(headerSeed('B')).toBeVisible()
})
test('seed rows are named after their seed', async () => {
  // Regression (review I-2): every seed row had the same Use name.
  await openMenu([
    { input: '1', name: 'Alpha' },
    { input: '2', name: 'Beta' },
  ])
  await expect.element(menu().getByRole('button', { name: m.seed_use_named({ name: 'Beta' }) })).toBeVisible()
  await expect
    .element(menu().getByRole('button', { name: startingWith('Alpha') }))
    .toHaveAttribute('aria-current', 'true')
})

const ID = 'tfc:anvil/copper_pickaxe_head'
test('a shared link uses its seed without adding it to the library', async () => {
  await renderApp({ hash: `#/r/${ID}?seed=12345` })
  await expect
    .element(headerSeed(m.seed_unnamed({ value: '12345' })))
    .toHaveAccessibleName(new RegExp(m.seed_from_link()))
  await expect
    .element(
      page.getByRole('button', { name: m.chain_target_details({ target: computeTarget(12345n, ID) }) }),
    )
    .toBeVisible()
  await reopenApp()
  await expect.element(page.getByRole('heading', { name: m.welcome_form_title() })).toBeVisible()
})
test('a link seed that is in the library becomes the active library seed, with its name', async () => {
  await renderApp({
    seeds: [
      { input: '1', name: 'A' },
      { input: '12345', name: 'B' },
    ],
    hash: `#/r/${ID}?seed=12345`,
  })
  await expect.element(headerSeed('B')).toBeVisible()
  await expect
    .element(
      page.getByRole('button', { name: m.chain_target_details({ target: computeTarget(12345n, ID) }) }),
    )
    .toBeVisible()
  await reopenApp()
  await expect.element(headerSeed('B')).toBeVisible()
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await expect.poll(() => rows().elements().length).toBe(2)
})
test('the link seed can be saved to the library from the menu', async () => {
  await renderApp({ hash: `#/r/${ID}?seed=12345` })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await menu().getByRole('button', { name: m.seed_save_link() }).click()
  await expect.poll(() => rows().elements().length).toBe(1)
  await reopenApp()
  await expect.element(headerSeed(m.seed_unnamed({ value: '12345' }))).toBeVisible()
  await expect
    .element(headerSeed(m.seed_unnamed({ value: '12345' })))
    .not.toHaveAccessibleName(new RegExp(m.seed_from_link()))
})
test('choosing a library seed replaces the link seed and updates the address', async () => {
  await renderApp({ seeds: [{ input: '1', name: 'Mine' }], hash: `#/r/${ID}?seed=12345` })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await menu()
    .getByRole('button', { name: m.seed_use_named({ name: 'Mine' }) })
    .click()
  await menu().getByRole('button', { name: m.close() }).click()
  await expect.element(headerSeed('Mine')).toBeVisible()
  await expect
    .element(page.getByRole('button', { name: m.chain_target_details({ target: computeTarget(1n, ID) }) }))
    .toBeVisible()
  await expect.poll(() => location.hash).toBe(`#/r/${ID}?seed=1`)
})
test('deleting a library seed leaves the address as it is', async () => {
  await renderApp({
    seeds: [
      { input: '1', name: 'A' },
      { input: '2', name: 'B' },
    ],
    hash: `#/r/${ID}?seed=1`,
  })
  await expect.poll(() => location.hash).toBe(`#/r/${ID}?seed=1`)
  await page.getByRole('button', { name: m.nav_menu() }).click()
  const row = rows().filter({ has: page.getByRole('button', { name: m.seed_use_named({ name: 'B' }) }) })
  await row.getByRole('button', { name: m.seed_delete() }).click()
  await rows()
    .filter({ hasText: m.seed_delete_confirm({ name: 'B' }) })
    .getByRole('button', { name: m.seed_delete() })
    .click()
  await expect.poll(() => location.hash).toBe(`#/r/${ID}?seed=1`)
  await savedMenu()
  await expect.poll(() => rows().elements().length).toBe(1)
})
