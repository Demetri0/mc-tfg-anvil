import { expect, test } from './support/test'
import { expectNoHorizontalOverflow, gameTarget, openFresh } from './support/app'
import { msg } from './support/messages'

const SEED = '-7347267541319917241'
const target = gameTarget(SEED, 'tfc:anvil/copper_pickaxe_head')

test('welcome → seed → recipe → mark hits', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1, name: msg('app_title') })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByLabel(msg('seed_label')).fill(SEED)
  await page.getByLabel(msg('seed_name_label')).fill('TFGM1')
  await page.getByRole('button', { name: msg('welcome_start') }).click()
  await expect(page.getByRole('combobox', { name: msg('search_label') })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByLabel(msg('search_label')).fill('copper pickaxe head')
  await page
    .getByRole('option')
    .filter({ hasText: /Copper Pickaxe Head/i })
    .click()
  await expect(page.getByRole('button', { name: /^Target / })).toHaveAccessibleName(
    msg('chain_target_details', { target }),
  )
  await expectNoHorizontalOverflow(page)

  const chip = page
    .getByRole('group', { name: msg('chain_hit_plan') })
    .getByRole('button', { name: /^(?!.*×)/ })
    .first()
  await chip.click()
  await page.getByRole('button', { name: msg('fix_mark') }).click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: msg('nav_menu') }).click()
  await expect(page.getByRole('dialog', { name: msg('nav_menu') })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('a shared link opens the same recipe and target in a fresh browser', async ({ page, browser }, info) => {
  await page.goto('./')
  await page.getByLabel(msg('seed_label')).fill(SEED)
  await page.getByRole('button', { name: msg('welcome_start') }).click()
  await page.getByLabel(msg('search_label')).fill('copper pickaxe head')
  await page.getByRole('option').first().click()
  await expect(page.getByRole('button', { name: /^Target / })).toHaveAccessibleName(
    msg('chain_target_details', { target }),
  )
  const link = page.url()
  await expect(page).toHaveURL(/#\/r\/tfc:anvil\/copper_pickaxe_head\?seed=-7347267541319917241/)

  const fresh = await openFresh(browser, info)
  await fresh.page.goto(link)
  await expect(fresh.page.getByRole('button', { name: /^Target / })).toHaveAccessibleName(
    msg('chain_target_details', { target }),
  )
  await fresh.close()
})

test('a chain on the real data shows the chestplate steps and materials for three shields', async ({
  page,
}) => {
  await page.goto('./#/r/tfc:welding/wrought_iron_chestplate?seed=12345')
  const steps = page.getByTestId('chain-step')
  await expect(steps).toHaveCount(5)
  await expect(steps).toHaveText([
    /Double Ingot/i,
    /Plate/i,
    /Double Plate/i,
    /Wrought Iron Unfinished Chestplate/i,
    /Wrought Iron Chestplate/i,
  ])
  const plate = steps.nth(1)
  const plateTarget = gameTarget('12345', 'tfc:anvil/wrought_iron_sheet')
  await expect(plate.getByRole('button', { name: /^Target / })).toHaveAccessibleName(
    msg('chain_target_details', { target: plateTarget }),
  )
  await expect(steps.filter({ has: page.getByRole('button', { name: /^Target / }) })).toHaveCount(2)
  await expectNoHorizontalOverflow(page)

  await page.getByLabel(msg('search_label')).fill('wrought iron shield')
  await page
    .getByRole('option')
    .filter({ hasText: /Wrought Iron Shield/i })
    .click()
  await page.getByRole('button', { name: msg('chain_quantity_more') }).click()
  await page.getByRole('button', { name: msg('chain_quantity_more') }).click()
  await expect(page.getByRole('button', { name: msg('chain_quantity_value', { quantity: 3 }) })).toHaveText(
    '3',
  )
  await expect(page.getByRole('article')).toContainText(/12\s+Wrought Iron ingot/i)
  await expect(page).toHaveURL(/n=3/)
  await expectNoHorizontalOverflow(page)
})
