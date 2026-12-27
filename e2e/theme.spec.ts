import { expect, test } from './support/test'

test('a stored theme is on the page before any app script runs', async ({ page, context }) => {
  await context.route('**/assets/*.js', (route) => route.abort())
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript(() => localStorage.setItem('mc-tfg-anvil:theme', 'light'))
  await page.goto('./')
  // eslint-disable-next-line playwright/no-raw-locators -- the document element has no role
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('a stored dark theme wins over a light system scheme', async ({ page, context }) => {
  await context.route('**/assets/*.js', (route) => route.abort())
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript(() => localStorage.setItem('mc-tfg-anvil:theme', 'dark'))
  await page.goto('./')
  // eslint-disable-next-line playwright/no-raw-locators -- the document element has no role
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
