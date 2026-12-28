import { expect, test } from './support/test'
import { asReturningUser } from './support/app'
import { msg } from './support/messages'

// Regression: a touch tap that did not focus the seed chip returned focus to it instead of Menu.
test('closing after a non-focusing seed tap returns focus to Menu @phone', async ({ page }) => {
  const seedName = 'Base'
  await asReturningUser(page, {
    seeds: [{ id: 'a', name: seedName, input: '1', createdAt: '2026-01-01T00:00:00.000Z' }],
  })
  await page.goto('./#/m/copper?seed=1')
  const chip = page.getByRole('banner').getByRole('button', { name: seedName, exact: true })
  // Chromium focuses tapped buttons; prevent that default to exercise WebKit's touch behaviour.
  await chip.evaluate((el) => el.addEventListener('mousedown', (event) => event.preventDefault()))
  await chip.tap()
  const menu = page.getByRole('dialog', { name: msg('nav_menu') })
  await expect(menu).toBeVisible()
  await menu.getByRole('button', { name: msg('close'), exact: true }).tap()
  await expect(menu).not.toBeVisible()
  await expect(page.getByRole('button', { name: msg('nav_menu'), exact: true })).toBeFocused()
})
