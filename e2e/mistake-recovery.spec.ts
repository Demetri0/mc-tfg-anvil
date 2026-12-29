import { expect, test } from './support/test'
import { asReturningUser } from './support/app'
import { msg } from './support/messages'

test('a pad correction on the built dataset can be undone', async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  const row = page.getByRole('group', { name: msg('chain_hit_plan') }).first()
  const before = await row
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')!))
  await row.getByRole('button').first().click()
  const panel = page
    .getByRole('region')
    .filter({ has: page.getByRole('heading', { name: new RegExp(msg('fix_title', { hit: '' })) }) })
  await panel.getByRole('button', { name: /\+7/ }).click()
  await expect(page.getByRole('button', { name: msg('fix_undo') })).toBeVisible()
  await page.getByRole('button', { name: msg('fix_undo') }).click()
  await expect(row.getByRole('button')).toHaveCount(before.length)
  for (const [i, name] of before.entries()) {
    await expect(row.getByRole('button').nth(i), `restored chip ${i}`).toHaveAccessibleName(name)
  }
})

test('lost count plans from the slider and remains local after reload', async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  await page.getByRole('button', { name: msg('work_open') }).click()
  const slider = page.getByRole('slider', { name: msg('work_value') })
  await expect(slider).toBeFocused()
  await slider.press('End')
  await page.getByRole('button', { name: msg('work_apply') }).click()
  await expect(page.getByRole('img', { name: msg('work_unknown_before') })).toBeVisible()
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '150')
  await page.reload()
  await expect(page.getByRole('img', { name: msg('work_unknown_before') })).toHaveCount(0)
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
})
