/** Looks that only a picture can check (D6). Run in the pinned Playwright container: npm run visual. */
import type { Locator, Page } from '@playwright/test'
import type { StoredState } from '../src/lib/state/storage.ts'
import { asReturningUser } from './support/app.ts'
import { msg } from './support/messages.ts'
import { expect, test } from './support/test.ts'

const PHONE = { width: 360, height: 740 }
const DESKTOP = { width: 1280, height: 800 }
const WELD_OUTPUT = 'Wrought Iron Chestplate'
const FAVOURITE: Partial<StoredState> = { favourites: ['tfc:anvil/copper_pickaxe_head'] }

interface Row {
  png: string
  viewport: { width: number; height: number }
  url: string
  state?: Partial<StoredState>
  ruler?: 'standard' | 'simple'
  act?: (page: Page) => Promise<void>
  /** the element to picture, or the top `clip` px of the page */
  capture: ((page: Page) => Locator) | { clip: number }
}

/** Takes the row's picture: one element, or the top of the page. */
function expectScreenshot(row: Row, page: Page, name: string): Promise<void> {
  const mask = [page.getByTestId('github-stars')]
  if (typeof row.capture === 'function') return expect(row.capture(page)).toHaveScreenshot(name, { mask })
  const clip = { x: 0, y: 0, width: row.viewport.width, height: row.capture.clip }
  return expect(page).toHaveScreenshot(name, { mask, clip })
}

const ROWS: Row[] = (
  [
    {
      png: 'custom-recipe-collapsed',
      viewport: PHONE,
      url: './#/m/copper?seed=1',
      capture: (page) => page.getByText(msg('custom_title'), { exact: true }),
    },
    {
      png: 'custom-recipe-open',
      viewport: PHONE,
      url: './#/m/copper?seed=1',
      act: (page) => page.getByText(msg('custom_title'), { exact: true }).click(),
      capture: (page) =>
        page.getByRole('group').filter({ has: page.getByText(msg('custom_title'), { exact: true }) }),
    },
    {
      png: 'weld-step',
      viewport: PHONE,
      url: './#/r/tfc:welding/wrought_iron_chestplate?seed=12345',
      act: (page) =>
        page
          .getByRole('group', { name: msg('chain_weld_step'), exact: true })
          .filter({ hasText: WELD_OUTPUT })
          .scrollIntoViewIfNeeded(),
      capture: (page) =>
        page.getByTestId('chain-step').filter({
          has: page
            .getByRole('group', { name: msg('chain_weld_step'), exact: true })
            .filter({ hasText: WELD_OUTPUT }),
        }),
    },
    {
      png: 'metal-nav-hover',
      viewport: DESKTOP,
      url: './#/m/bronze?seed=1',
      act: async (page) => {
        const target = page
          .getByRole('navigation', { name: msg('nav_metals') })
          .getByRole('button', { name: /^Copper/ })
        await target.scrollIntoViewIfNeeded()
        await target.hover()
        await expect.poll(() => target.evaluate((element) => element.matches(':hover'))).toBe(true)
      },
      capture: (page) =>
        page.getByRole('navigation', { name: msg('nav_metals') }).getByRole('button', { name: /^Copper/ }),
    },
    {
      png: 'picker-tiles-hover',
      viewport: DESKTOP,
      url: './#/r/tfc:anvil/copper_pickaxe_head?seed=1',
      act: async (page) => {
        const target = page.getByRole('button', { name: /^Sword Head/ })
        await target.scrollIntoViewIfNeeded()
        await target.hover()
        await expect.poll(() => target.evaluate((element) => element.matches(':hover'))).toBe(true)
      },
      capture: (page) => page.getByRole('button', { name: /^Sword Head/ }),
    },
    {
      png: 'picker-tile-favourite',
      viewport: DESKTOP,
      url: './#/m/copper?seed=1',
      state: FAVOURITE,
      // the tile in the Tools group; the Favourites group's own tile is "Favourite Copper Pickaxe Head"
      capture: (page) => page.getByRole('button', { name: new RegExp(`^${msg('fav_marker')} Pickaxe Head`) }),
    },
    {
      png: 'picker-tile-weld',
      viewport: PHONE,
      url: './#/m/wrought_iron?seed=1',
      capture: (page) =>
        page.getByRole('button', { name: new RegExp(`^${msg('chain_weld_step')} Chestplate`) }),
    },
    {
      png: 'favourites-title-row',
      viewport: PHONE,
      url: './#/fav?seed=1',
      state: { favourites: ['tfc:anvil/copper_pickaxe_head', 'tfc:anvil/bronze_pickaxe_head'] },
      act: (page) => expect(page.getByRole('button', { name: msg('fav_group_by_metal') })).toBeVisible(),
      capture: { clip: 300 },
    },
    {
      png: 'search-row-favourite',
      viewport: PHONE,
      url: './#/m/copper?seed=1',
      state: FAVOURITE,
      act: (page) => page.getByRole('combobox', { name: msg('search_label') }).fill('pickaxe'),
      capture: (page) =>
        page.getByRole('option', { name: new RegExp(`^${msg('fav_marker')} Copper Pickaxe Head`) }),
    },
    {
      png: 'ruler-standard',
      viewport: PHONE,
      url: './#/r/tfc:anvil/copper_pickaxe_head?seed=1',
      act: async (page) => {
        await page
          .getByRole('group', { name: msg('chain_hit_plan') })
          .getByRole('button')
          .first()
          .click()
        await page.getByRole('button', { name: msg('fix_mark') }).click()
      },
      capture: (page) => page.getByRole('meter'),
    },
    {
      png: 'ruler-simple',
      viewport: PHONE,
      url: './#/r/tfc:anvil/copper_pickaxe_head?seed=1',
      ruler: 'simple',
      act: async (page) => {
        await page
          .getByRole('group', { name: msg('chain_hit_plan') })
          .getByRole('button')
          .first()
          .click()
        await page.getByRole('button', { name: msg('fix_mark') }).click()
      },
      capture: (page) => page.getByRole('meter'),
    },
  ] satisfies Row[]
).map((row) => ({ ruler: 'standard', ...row }))

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme })
    for (const row of ROWS) {
      test(row.png, async ({ page }) => {
        await page.setViewportSize(row.viewport)
        await asReturningUser(page, row.state)
        await page.addInitScript((v) => localStorage.setItem('mc-tfg-anvil:ruler', v), row.ruler)
        await page.goto(row.url)
        await row.act?.(page)
        await expectScreenshot(row, page, `${row.png}-${theme}.png`)
      })
    }
  })
}

// Recovery's approved prototype is reviewed on a phone and desktop in Russian dark theme.
const recoveryChips = (page: Page) =>
  page
    .getByTestId('chain-step')
    .first()
    .getByRole('group', { name: msg('chain_hit_plan', {}, 'ru') })
    .getByRole('button')
const openRecovery = (page: Page) => recoveryChips(page).first().click()
const RECOVERY_STATES: [string, (page: Page) => Promise<void>][] = [
  ['rest', async () => {}],
  ['panel', openRecovery],
  [
    'work-editor',
    async (page) => {
      await page.getByRole('button', { name: msg('work_open', {}, 'ru') }).click()
      await page.getByRole('slider').press('ArrowRight')
    },
  ],
  [
    'work-applied',
    async (page) => {
      await page.getByRole('button', { name: msg('work_open', {}, 'ru') }).click()
      await page.getByRole('slider').press('End')
      await page.getByRole('button', { name: msg('work_apply', {}, 'ru') }).click()
    },
  ],
  [
    'corrected',
    async (page) => {
      await openRecovery(page)
      await page.getByRole('button', { name: new RegExp(msg('fix_more', {}, 'ru')) }).click()
      await page.getByRole('button', { name: msg('fix_close', {}, 'ru') }).click()
    },
  ],
  [
    'destroyed',
    async (page) => {
      await openRecovery(page)
      await page.getByRole('region').getByRole('button', { name: /\+2/ }).click()
      await page.getByRole('button', { name: msg('fix_close', {}, 'ru') }).click()
      await recoveryChips(page).nth(1).click()
      await page.getByRole('region').getByRole('button', { name: /−15/ }).click()
      await expect(page.getByRole('alert')).toBeVisible()
    },
  ],
]

test.describe('recovery', () => {
  test.use({ appLocale: 'ru', colorScheme: 'dark' })
  for (const [screen, viewport] of [
    ['phone', PHONE],
    ['desktop', DESKTOP],
  ] as const) {
    for (const [state, act] of RECOVERY_STATES) {
      test(`${state} ${screen}`, async ({ page }) => {
        await page.setViewportSize(viewport)
        await asReturningUser(page)
        await page.goto('./#/r/tfc:anvil/copper_pickaxe_head?seed=1')
        await act(page)
        await expect(page.getByTestId('chain-step').first()).toHaveScreenshot(
          `recovery-${state}-${screen}-ru-dark.png`,
          { mask: [page.getByTestId('github-stars')] },
        )
      })
    }
  }
})
