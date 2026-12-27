import { asReturningUser } from './support/app'
import { msg } from './support/messages'
import { expect, test } from './support/test'

test('choosing Русский in the menu reloads in Russian and keeps the screen', async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./#/m/bronze?seed=1')
  await page.getByRole('button', { name: msg('nav_menu') }).click()
  await page.getByRole('combobox', { name: msg('language') }).selectOption('ru')
  await expect(page.getByRole('button', { name: msg('nav_menu', {}, 'ru') })).toBeVisible()
  await expect(page).toHaveURL(/#\/m\/bronze\?seed=1$/)
})
