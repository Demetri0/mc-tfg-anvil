import { expect, test } from './support/test'
import { asReturningUser } from './support/app'
import { msg } from './support/messages'

test('search on the real data finds an item in English and in Russian', async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./')
  const search = page.getByLabel(msg('search_label'))
  const first = page.getByRole('option').first()
  await search.fill('copper axe')
  await expect(first).toHaveAttribute('data-recipe', 'tfc:anvil/copper_axe_head')
  await search.fill('медный топор')
  await expect(first).toHaveAttribute('data-recipe', 'tfc:anvil/copper_axe_head')
})

test('arrow keys and enter choose a search result', { tag: '@desktop' }, async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./')
  const search = page.getByRole('combobox', { name: msg('search_label') })
  await search.fill('bronze head')
  const third = await page.getByRole('option').nth(2).getAttribute('data-recipe')
  await search.press('ArrowDown')
  await search.press('ArrowDown')
  await search.press('ArrowDown')
  await expect(page.getByRole('option').nth(2)).toHaveAttribute('aria-selected', 'true')
  await search.press('Enter')
  await expect(page).toHaveURL(new RegExp(`#/r/${third}\\?seed=`))
})

test('ctrl+k focuses the search in a real browser', async ({ page }) => {
  // Regression: the shortcut went to the browser's address bar instead of the page.
  await asReturningUser(page)
  await page.goto('./')
  await expect(page.getByRole('combobox', { name: msg('search_label') })).toBeVisible()
  await page.getByRole('button', { name: msg('nav_menu') }).focus()
  await page.keyboard.press('Control+k')
  await expect(page.getByLabel(msg('search_label'))).toBeFocused()
})
