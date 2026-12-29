import { expect, test } from './support/test'
import { asReturningUser, expectNoHorizontalOverflow, openMetals } from './support/app'
import { msg } from './support/messages'

test(
  'on a phone the catalog collapses after choosing a recipe, the search stays',
  { tag: '@phone' },
  async ({ page }) => {
    await page.goto('./')
    await page.getByLabel(msg('seed_label')).fill('1')
    await page.getByRole('button', { name: msg('welcome_start') }).click()
    await page.getByRole('button', { name: /head/i }).first().click()
    await expect(page.getByRole('button', { name: /head/i }).first()).toBeHidden()
    await expect(page.getByLabel(msg('search_label'))).toBeVisible()
    await page.getByRole('button', { name: msg('picker_change') }).click()
    await expect(page.getByRole('button', { name: /head/i }).first()).toBeVisible()
    // the metals open in a drawer on a phone
    await openMetals(page, 'phone', 'Copper')
    await expect(page.getByRole('dialog', { name: msg('nav_metals') })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  },
)

test.describe('in Russian', () => {
  test.use({ appLocale: 'ru' })

  test(
    'in russian on a phone the header fits and the menu button is on screen',
    { tag: '@phone' },
    async ({ page }) => {
      // Regression: the long Russian title pushed the menu button off a 360 px screen.
      await asReturningUser(page, { seeds: [{ id: 'a', name: '', input: '110251487', createdAt: 'x' }] })
      await page.goto('./')
      const menu = page.getByRole('button', { name: msg('nav_menu', {}, 'ru') })
      await expect(menu).toBeVisible()
      const box = (await menu.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      await expectNoHorizontalOverflow(page)
    },
  )
})

test('the search bar stays on screen while scrolling', async ({ page }) => {
  await asReturningUser(page, { ui: { selected: 'family:tfc_anvil_m_pickaxe_head' } })
  await page.goto('./')
  await expect(page.getByRole('button', { name: /^Target / })).toBeVisible()
  await page.mouse.wheel(0, 2000)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await expect
    .poll(async () => (await page.getByLabel(msg('search_label')).boundingBox())?.y)
    .toBeGreaterThanOrEqual(0)
  const box = (await page.getByLabel(msg('search_label')).boundingBox())!
  expect(box.y).toBeLessThan(80)
})

test('the open menu covers the sticky search bar', async ({ page }) => {
  // Regression: the sticky search bar was drawn on top of the menu drawer.
  await asReturningUser(page)
  await page.goto('./')
  await page.getByRole('button', { name: msg('nav_menu') }).click()
  const drawer = page.getByRole('dialog', { name: msg('nav_menu') })
  await expect(drawer).toBeVisible()
  const bar = (await page.getByLabel(msg('search_label')).boundingBox())!
  const d = (await drawer.boundingBox())!
  const x = Math.max(bar.x, d.x) + 10
  const y = bar.y + bar.height / 2
  const insideDrawer = await page.evaluate(
    ([px, py]) => !!document.elementFromPoint(px!, py!)?.closest('[role="dialog"]'),
    [x, y],
  )
  expect(insideDrawer).toBe(true)
})

test('renaming and deleting in the menu stay inside the drawer', async ({ page }) => {
  // Regression: the rename field pushed the row past the drawer's right edge.
  await asReturningUser(page, {
    seeds: [
      { id: 'a', name: '', input: '110251487', createdAt: 'x' },
      { id: 'b', name: 'test', input: '2', createdAt: 'x' },
    ],
    activeSeedId: 'b',
  })
  await page.goto('./')
  await page.getByRole('button', { name: msg('nav_menu') }).click()
  await page
    .getByRole('button', { name: msg('seed_delete') })
    .nth(1)
    .click()
  await page
    .getByRole('button', { name: msg('seed_rename') })
    .first()
    .click()
  await expect
    .poll(() =>
      page.getByRole('dialog', { name: msg('nav_menu') }).evaluate((d) => d.scrollWidth - d.clientWidth),
    )
    .toBe(0)
})

test('on a desktop the metals are a left column', { tag: '@desktop' }, async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./')
  const nav = page.getByRole('navigation', { name: msg('nav_metals') })
  await expect(nav).toBeVisible()
  await nav.getByRole('button', { name: /^Bronze/ }).click()
  const firstArmour = page
    .getByRole('group', { name: msg('group_armor') })
    .getByRole('button')
    .first()
  const shieldName = 'Shield'
  const bronzeShieldName = 'Bronze Shield'
  await expect(firstArmour).toHaveAccessibleName(shieldName)
  await firstArmour.click()
  await expect(page.getByRole('article')).toHaveAccessibleName(bronzeShieldName)
})

test('scrolling past the chain shows tappable sticky rows with shared progress', async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./#/r/tfg:anvil/black_bronze_spindle_head?seed=1')
  await expect(page.getByRole('article')).toBeVisible()
  await expect(page.getByTestId('card-compact')).toHaveCount(0)
  const full = page.getByRole('article')
  const tile = full
    .getByRole('group', { name: msg('chain_hit_plan') })
    .first()
    .getByRole('button', { name: /^(?!.*×)/ })
    .first()
  await tile.click()
  await page.getByRole('button', { name: msg('fix_mark') }).click()
  const targets = (await full.getByRole('button', { name: /^Target / }).allTextContents()).map((text) =>
    text.replace(/\D/g, ''),
  )
  const stepCount = await full.getByTestId('chain-step').count()
  await page.evaluate(() => {
    const pad = document.createElement('div')
    pad.style.height = '3000px'
    document.body.append(pad)
    window.scrollTo(0, 2000)
  })
  const bar = page.getByTestId('card-compact')
  await expect(bar).toBeVisible()
  await expect.poll(async () => (await bar.boundingBox())!.y).toBeGreaterThanOrEqual(50)
  expect((await bar.boundingBox())!.y).toBeLessThan(70)
  await expect(bar.getByTestId('compact-target')).toHaveText(targets)
  await expect(bar.getByTestId('compact-step')).toHaveCount(stepCount)
  const compactChip = bar
    .getByRole('group', { name: msg('chain_hit_plan') })
    .first()
    .getByRole('button', { name: /^(?!.*×)/ })
    .first()
  await expect(compactChip).toHaveAttribute('aria-pressed', 'true')
  const cardBox = (await full.boundingBox())!
  const barBox = (await bar.boundingBox())!
  expect(barBox.x).toBeCloseTo(cardBox.x)
  expect(barBox.width).toBeCloseTo(cardBox.width)
  await compactChip.click()
  await expect(
    page
      .getByRole('region')
      .filter({ has: page.getByRole('heading', { name: new RegExp(msg('fix_title', { hit: '' })) }) }),
  ).toBeVisible()
  await expect(tile).toHaveAttribute('aria-pressed', 'true')
  await expect(bar).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(bar).toHaveCount(0)
})

test('the "not made from this metal" alert stays on screen while scrolling the list', async ({
  page,
}, info) => {
  await asReturningUser(page)
  await page.goto('./#/r/tfg:anvil/bronze_spindle_head?seed=1')
  await expect(page.getByRole('article')).toBeVisible()
  // zinc makes no spindle head
  const metals = await openMetals(page, info.project.name, 'Bronze')
  await metals.getByRole('button', { name: msg('metals_all'), exact: true }).click()
  await metals.getByRole('button', { name: /^Zinc/ }).click()
  const alert = page.getByText(msg('card_not_in_metal', { item: 'Spindle Head', metal: 'Zinc' }), {
    exact: true,
  })
  await expect(alert).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(alert).toBeInViewport()
  const box = (await alert.boundingBox())!
  expect(box.y).toBeLessThan(80) // pinned under the search bar
  await expectNoHorizontalOverflow(page)
})
