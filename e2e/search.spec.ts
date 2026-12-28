import { expect, test } from './support/test'
import { asReturningUser } from './support/app'
import { msg } from './support/messages'

const axeName = /^Copper Axe Head(?:\s|$)/

test('search on the real data finds an item in English and in Russian', async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./')
  const search = page.getByLabel(msg('search_label'))
  const first = page.getByRole('option').first()
  await search.fill('copper axe')
  await expect(first).toHaveAccessibleName(axeName)
  await search.fill('медный топор')
  await expect(first).toHaveAccessibleName(axeName)
})

test('arrow keys and enter choose a search result', { tag: '@desktop' }, async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./')
  const search = page.getByRole('combobox', { name: msg('search_label') })
  await search.fill('bronze head')
  const third = page.getByRole('option').nth(2)
  await expect(third).toBeVisible()
  const title = (await third.innerText()).split('\n')[0]!.trim()
  await search.press('ArrowDown')
  await search.press('ArrowDown')
  await search.press('ArrowDown')
  await expect(page.getByRole('option').nth(2)).toHaveAttribute('aria-selected', 'true')
  await search.press('Enter')
  await expect(page.getByRole('article')).toHaveAccessibleName(title)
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
