import { page } from 'vitest/browser'
import type { ChipGroup } from '../../../src/lib/data/view/recovery'
import { stepLabel } from '../../../src/lib/i18n/labels'
import PlanChips from '../../../src/lib/components/PlanChips.svelte'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'

const groups: readonly ChipGroup[] = [
  { step: 'upset', value: 13, start: 0, n: 3, known: false, off: false },
  { step: 'hit_light', value: -3, start: 3, n: 1, known: true, off: true },
]
const upset = () => page.getByRole('button', { name: new RegExp(stepLabel.upset()) })
const light = () => page.getByRole('button', { name: new RegExp(stepLabel.hit_light()) })

test('the hit plan is a group named Hit plan', async () => {
  await renderWith(PlanChips, { groups, done: 0, ontap: vi.fn() })
  await expect.element(page.getByRole('group', { name: m.chain_hit_plan() })).toBeVisible()
})

test('a chip is mixed while some of its hits are marked and pressed when all are', async () => {
  const screen = await renderWith(PlanChips, { groups, done: 2, ontap: vi.fn() })
  await expect.element(upset()).toHaveAttribute('aria-pressed', 'mixed')
  await expect.element(light()).toHaveAttribute('aria-pressed', 'false')
  await screen.rerender({ done: 3 })
  await expect.element(upset()).toHaveAttribute('aria-pressed', 'true')
})

test('tapping a chip reports its group without changing marks', async () => {
  const ontap = vi.fn()
  await renderWith(PlanChips, { groups, done: 3, next: null, ontap })
  await light().click()
  await upset().click()
  await expect
    .poll(() => ontap.mock.calls)
    .toEqual([
      [3, 1],
      [0, 3],
    ])
  await expect.element(light()).toHaveAttribute('aria-pressed', 'false')
  await expect.element(upset()).toHaveAttribute('aria-pressed', 'true')
})

test('done and off-plan chips announce their state', async () => {
  await renderWith(PlanChips, { groups, done: 4, next: null, ontap: vi.fn() })
  await expect
    .element(light())
    .toHaveAccessibleName(
      `${m.fix_chip_label({ hit: `${stepLabel.hit_light()} −3` })}, ${m.chip_done()}, ${m.chip_off()}`,
    )
})

test('the next group is announced as the current step', async () => {
  await renderWith(PlanChips, { groups, done: 0, next: 0, ontap: vi.fn() })
  await expect.element(upset()).toHaveAttribute('aria-current', 'step')
  await expect.element(light()).not.toHaveAttribute('aria-current')
})

// Regression: the destroying chip was announced as done.
test('the destroying chip announces destruction without marking it done', async () => {
  await renderWith(PlanChips, { groups, done: 4, broken: true, ontap: vi.fn() })
  await expect
    .element(light())
    .toHaveAccessibleName(
      `${m.fix_chip_label({ hit: `${stepLabel.hit_light()} −3` })}, ${m.chip_destroyed()}, ${m.chip_off()}`,
    )
  await expect.element(light()).toHaveAttribute('aria-pressed', 'false')
  await expect.element(light()).toBeDisabled()
})
