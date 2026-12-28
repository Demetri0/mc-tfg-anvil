import { expect, test } from './support/test'
import { msg } from './support/messages'

const SEED = '-7347267541319917241'

test('Back after choosing another chain returns to the item', async ({ page }) => {
  await page.goto(`./#/r/tfg:anvil/copper_spindle_head?seed=${SEED}`)
  await expect(page).toHaveURL(/#\/r\/tfg:anvil\/copper_spindle_head\?seed=/)
  await page.getByLabel(msg('search_label')).fill('copper rod')
  await page.getByRole('option', { name: /^Copper Rod / }).click()
  await expect(page).toHaveURL(/#\/r\/tfc:anvil\/copper_rod\?seed=/)
  await page.goBack()
  await expect(page).toHaveURL(/#\/r\/tfg:anvil\/copper_spindle_head\?seed=/)
  await page.getByLabel(msg('search_label')).fill('copper rod')
  await page.getByRole('option', { name: /^Copper Rod / }).click()
  await expect(page).toHaveURL(/#\/r\/tfc:anvil\/copper_rod\?seed=/)
  await page.goBack()
  await expect(page).toHaveURL(/#\/r\/tfg:anvil\/copper_spindle_head\?seed=/)
  await page.goForward()
  await expect(page).toHaveURL(/#\/r\/tfc:anvil\/copper_rod\?seed=/)
})
