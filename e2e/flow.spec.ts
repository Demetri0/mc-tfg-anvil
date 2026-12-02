import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const SEED = '-7347267541319917241'
const target = Number(
  readFileSync(`tests/fixtures/targets/seed_${SEED}.txt`, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('tfc:anvil/copper_pickaxe_head '))!
    .split(' ')[1],
)

async function noHorizontalOverflow(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }))
  expect(scroll, 'page scrolls sideways').toBeLessThanOrEqual(width)
}

test('welcome → seed → recipe → mark hits', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await page.goto('./')
  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await noHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-1-welcome.png`, fullPage: true })

  await page.getByLabel('World seed').fill(SEED)
  await page.getByLabel('Name (optional)').fill('TFGM1')
  await page.getByRole('button', { name: 'Start forging' }).click()
  await expect(page.getByTestId('calculator-screen')).toBeVisible()
  await noHorizontalOverflow(page)

  await page.getByLabel('Search recipes').fill('pickaxe head')
  await page.locator('[data-sel="family:tfc_anvil_m_pickaxe_head"]').click()
  await expect(page.getByTestId('target')).toHaveText(String(target))
  await noHorizontalOverflow(page)

  const chips = page.getByTestId('chip')
  for (const box of await chips.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
  }
  await chips.first().click()
  await expect(page.getByTestId('progress')).toHaveText(/^Done 1 of \d+, work \d+$/)
  await page.screenshot({ path: `test-results/${info.project.name}-2-card.png`, fullPage: true })

  await page.getByRole('button', { name: 'Menu' }).click()
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
  await noHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-3-menu.png` })
})

test('on a phone the picker collapses after choosing a recipe', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout only')
  await page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await page.goto('./')
  await page.getByLabel('World seed').fill('1')
  await page.getByRole('button', { name: 'Start forging' }).click()
  await page.getByTestId('recipe-item').first().click()
  await expect(page.getByLabel('Search recipes')).toBeHidden()
  await page.getByRole('button', { name: 'Change recipe' }).click()
  await expect(page.getByLabel('Search recipes')).toBeVisible()
})

test('in russian on a phone the header fits and the menu button is on screen', async ({ page }, info) => {
  // Regression: the long Russian title pushed the menu button off a 360 px screen.
  test.skip(info.project.name !== 'phone', 'phone layout only')
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'ru')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '110251487', createdAt: 'x' }],
        activeSeedId: 'a',
      }),
    )
  })
  await page.goto('./')
  const menu = page.getByRole('button', { name: 'Меню' })
  await expect(menu).toBeVisible()
  const box = (await menu.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(360)
  await noHorizontalOverflow(page)
})
