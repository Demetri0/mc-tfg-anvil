import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset } from '../../fixtures/datasets'
import { reopenApp, renderApp } from '../support/render'
import { chips, chainCard, isMarked, names } from '../support/queries'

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
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.runs)
  await expect.poll(() => names(chips(step(3)))).toEqual(SHIELD_PLAN.runs)
})

test('Pairs changes every plan to the pairs order', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await pick(m.order_label(), m.order_pairs())
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs)
  await expect.poll(() => names(chips(step(3)))).toEqual(SHIELD_PLAN.pairs)
})

test('changing the hit order starts the marks over', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(chainCard()).nth(1).click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await pick(m.order_label(), m.order_pairs())
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs)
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
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs)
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
