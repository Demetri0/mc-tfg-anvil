import { page } from 'vitest/browser'
import type { ForgingPlan } from '../../../src/lib/data/view/card'
import PlanChips from '../../../src/lib/components/PlanChips.svelte'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'

const groups: ForgingPlan['groups'] = [
  { step: 'upset', value: 13, start: 0, n: 3 },
  { step: 'hit_light', value: -3, start: 3, n: 1 },
]
// Exact accessible copy is the contract under test.
// eslint-disable-next-line no-restricted-syntax
const upset = () => page.getByRole('button', { name: 'Upset +13 ×3' })
// eslint-disable-next-line no-restricted-syntax
const light = () => page.getByRole('button', { name: 'Light Hit −3' })

test('the hit plan is a group named Hit plan', async () => {
  await renderWith(PlanChips, { groups, done: 0, onmark: vi.fn() })
  await expect.element(page.getByRole('group', { name: m.chain_hit_plan() })).toBeVisible()
})

test('a chip is mixed while some of its hits are marked and pressed when all are', async () => {
  const screen = await renderWith(PlanChips, { groups, done: 2, onmark: vi.fn() })
  await expect.element(upset()).toHaveAttribute('aria-pressed', 'mixed')
  await expect.element(light()).toHaveAttribute('aria-pressed', 'false')
  await screen.rerender({ done: 3 })
  await expect.element(upset()).toHaveAttribute('aria-pressed', 'true')
})

test('tapping the next chip marks up to its first hit; tapping a done chip undoes it', async () => {
  const onmark = vi.fn()
  await renderWith(PlanChips, { groups, done: 3, onmark })
  await light().click()
  await upset().click()
  await expect.poll(() => onmark.mock.calls).toEqual([[4], [0]])
})
