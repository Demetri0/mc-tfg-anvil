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

function rgb(color: string): number[] {
  return color
    .match(/[\d.]+/g)!
    .slice(0, 3)
    .map(Number)
}

function luminance(color: number[]): number {
  return color.reduce((sum, channel, i) => {
    const c = channel / 255
    return sum + (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!
  }, 0)
}

function contrast(chip: Element): number {
  // The owner requires computed-colour contrast in layout tests for R1.
  // eslint-disable-next-line no-restricted-globals
  const style = getComputedStyle(chip)
  // eslint-disable-next-line no-restricted-globals
  const backdrop = rgb(getComputedStyle(document.body).backgroundColor)
  const opacity = Number(style.opacity)
  const composite = (color: string) => rgb(color).map((c, i) => c * opacity + backdrop[i]! * (1 - opacity))
  const foreground = luminance(composite(style.color))
  const background = luminance(composite(style.backgroundColor))
  return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
}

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
  await expect
    .poll(() => Math.min(...chips.elements().map(contrast)), { message: `${theme}, compact ${compact}` })
    .toBeGreaterThanOrEqual(4.5)
  await expect.poll(() => chips).toBeTouchSized()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})
