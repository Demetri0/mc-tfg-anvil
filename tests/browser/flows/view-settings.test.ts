import { render as renderStars } from 'github-buttons'
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset, mainMetalsDataset, pickerDataset } from '../../fixtures/datasets'
import { reopenApp, renderApp } from '../support/render'
import { chips, chainCard, isMarked, names, startingWith } from '../support/queries'

const SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'
const step = (i: number) => page.getByTestId('chain-step').nth(i)
const PLATE = {
  runs: ['Shrink +16 ×6', 'Punch +2', 'Light Hit −3 ×3'],
  pairs: ['Shrink +16 ×2', 'Punch +2', 'Shrink +16 ×4', 'Light Hit −3 ×3'],
}
const SHIELD_PLAN = {
  runs: ['Shrink +16 ×5', 'Upset +13 ×2', 'Light Hit −3 ×3'],
  pairs: ['Shrink +16', 'Upset +13', 'Shrink +16 ×2', 'Upset +13', 'Shrink +16 ×2', 'Light Hit −3 ×3'],
}
const openMenu = async () => {
  await page.getByRole('button', { name: m.nav_menu() }).click()
  return page.getByRole('dialog', { name: m.nav_menu() })
}
const pick = async (group: string, option: string) =>
  (await openMenu()).getByRole('group', { name: group }).getByRole('radio', { name: option }).click()

test('plans are in the Runs order by default', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.runs.map((hit) => m.fix_chip_label({ hit })))
  await expect
    .poll(() => names(chips(step(3))))
    .toEqual(SHIELD_PLAN.runs.map((hit) => m.fix_chip_label({ hit })))
})

test('Pairs changes every plan to the pairs order', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await pick(m.order_label(), m.order_pairs())
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs.map((hit) => m.fix_chip_label({ hit })))
  await expect
    .poll(() => names(chips(step(3))))
    .toEqual(SHIELD_PLAN.pairs.map((hit) => m.fix_chip_label({ hit })))
})

test('changing the hit order starts the marks over', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(chainCard()).nth(1).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await pick(m.order_label(), m.order_pairs())
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs.map((hit) => m.fix_chip_label({ hit })))
  await expect
    .poll(() =>
      chips(chainCard())
        .all()
        .some((c) => isMarked(c)),
    )
    .toBe(false)
})

test('the hit order is remembered', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await pick(m.order_label(), m.order_pairs())
  await reopenApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs.map((hit) => m.fix_chip_label({ hit })))
})

test('the menu switches the work bar to Simple, and the choice is remembered', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.element(step(1).getByRole('meter')).toHaveAttribute('data-look', 'standard')
  await pick(m.ruler_label(), m.ruler_simple())
  await expect.element(step(1).getByRole('meter')).toHaveAttribute('data-look', 'simple')
  await expect.element(step(3).getByRole('meter')).toHaveAttribute('data-look', 'simple')
  await reopenApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.element(step(1).getByRole('meter')).toHaveAttribute('data-look', 'simple')
})

// Regression: Main/All changed only the drawer's private copy, leaving the sidebar stale.
test('All chosen in the metals drawer updates the sidebar', async () => {
  const d = mainMetalsDataset()
  const bronze = d.metals.find((metal) => metal.key === 'bronze')!
  const copper = d.metals.find((metal) => metal.key === 'copper')!
  await page.viewport(360, 740)
  await renderApp({ dataset: d, hash: '#/m/copper?seed=1' })
  await page.getByRole('button', { name: copper.name.en, exact: true }).click()
  const drawer = page.getByRole('dialog', { name: m.nav_metals() })
  await drawer.getByRole('button', { name: m.metals_all(), exact: true }).click()
  await expect.element(drawer.getByRole('button', { name: startingWith(bronze.name.en) })).toBeVisible()
  await drawer.getByRole('button', { name: m.close(), exact: true }).click()
  await page.viewport(1280, 800)
  const sidebar = page.getByRole('navigation', { name: m.nav_metals() })
  await expect
    .element(sidebar.getByRole('button', { name: m.metals_all(), exact: true }))
    .toHaveAttribute('aria-pressed', 'true')
  await expect.element(sidebar.getByRole('button', { name: startingWith(bronze.name.en) })).toBeVisible()
})

test('Favourites grouping is remembered across reopening the app', async () => {
  const d = pickerDataset()
  const favourites = ['tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_sword_blade']
  await renderApp({ dataset: d, hash: '#/fav?seed=1', stored: { favourites } })
  const toggle = page.getByRole('button', { name: m.fav_group_by_metal() })
  await toggle.click()
  await expect.element(toggle).toHaveAttribute('aria-pressed', 'false')
  await reopenApp({ dataset: d, hash: '#/fav?seed=1' })
  await expect.element(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => names(page.getByRole('heading', { level: 3 }))).toEqual([])
})

test('choosing a theme redraws the GitHub star button in that theme', async () => {
  const draw = vi.mocked(renderStars)
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await pick(m.theme_label(), m.theme_dark())
  await expect
    .poll(() => draw.mock.calls.at(-1)?.[0])
    .toEqual(expect.objectContaining({ 'data-color-scheme': 'dark' }))
})
