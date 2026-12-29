import { page } from 'vitest/browser'
import PlanChips from '../../../src/lib/components/PlanChips.svelte'
import type { ChipGroup } from '../../../src/lib/data/view/recovery'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'
import { pageRoot } from '../support/queries'

const groups: readonly ChipGroup[] = [
  { step: 'upset', value: 13, start: 0, n: 3, known: true, off: true },
  { step: 'hit_light', value: -3, start: 3, n: 1, known: true, off: false },
]

beforeEach(() => page.viewport(360, 740))

test.each([
  ['light', false],
  ['dark', false],
  ['light', true],
  ['dark', true],
] as const)('done chips have readable text in %s theme (compact %s)', async (theme, compact) => {
  // Regression: done chips faded to 0.38 opacity, making their text unreadable.
  document.documentElement.dataset.theme = theme
  await renderWith(PlanChips, { groups, done: 4, compact, next: null, ontap: vi.fn() })
  const chips = page.getByRole('group', { name: m.chain_hit_plan() }).getByRole('button')
  await expect.poll(() => chips).toHaveTextContrast(4.5)
  await expect.poll(() => chips).toBeTouchSized()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})
