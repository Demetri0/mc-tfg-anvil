import { asReturningUser, openFresh, openMetals } from './app.ts'
import { msg } from './messages.ts'
import { expect, test } from './test.ts'

test('openMetals shows the metal list from a recipe page', async ({ page }, info) => {
  await asReturningUser(page)
  await page.goto('./#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  const metals = await openMetals(page, info.project.name, 'Copper')
  await expect(metals.getByRole('button', { name: /^Bronze/ })).toBeVisible()
})

test('openMetals shows the metal list from a metal page', async ({ page }, info) => {
  await asReturningUser(page)
  await page.goto('./#/m/bronze?seed=1')
  const metals = await openMetals(page, info.project.name, 'Bronze')
  await expect(metals.getByRole('button', { name: /^Copper/ })).toBeVisible()
})

test('openFresh opens the same device with nothing stored', async ({ browser }, info) => {
  const fresh = await openFresh(browser, info)
  await fresh.page.goto('./')
  // nothing stored: the app starts at the welcome screen
  await expect(fresh.page.getByRole('heading', { name: msg('welcome_form_title') })).toBeVisible()
  expect(fresh.page.viewportSize()).toEqual(info.project.use.viewport)
  await fresh.close()
})
