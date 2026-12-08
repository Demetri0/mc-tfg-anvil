import { describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import HitTiles from '../../../src/lib/components/HitTiles.svelte'
import type { StepId } from '../../../src/lib/core/steps'
import { stepLabel } from '../../../src/lib/i18n/labels'
import { renderWith } from '../helpers'

const eight: StepId[] = ['shrink', 'upset', 'bend', 'punch', 'hit_light', 'hit_medium', 'shrink', 'draw']

async function setup(plan = eight, done = 0, cols = 6, size: 'full' | 'compact' = 'full') {
  const onmark = vi.fn()
  const screen = await renderWith(HitTiles, { plan, done, onmark, cols, size })
  return { ...screen, onmark, root: screen.container.querySelector('[data-testid="hit-tiles"]')! }
}

describe('hit tiles', () => {
  it('wraps 8 groups into 6 + 2 with one continuation and a reserved column on every row', async () => {
    const { root } = await setup()
    const rows = root.querySelectorAll('[data-testid="hit-row"]')
    expect([...rows].map((r) => r.querySelectorAll('button').length)).toEqual([6, 2])
    expect(root.textContent?.match(/↳/g)).toHaveLength(1)
    expect(root.querySelectorAll('[data-testid="hit-lead"]')).toHaveLength(2)
    const buttons = root.querySelectorAll('button')
    expect(buttons[0]!.getBoundingClientRect().width).toBeCloseTo(buttons[6]!.getBoundingClientRect().width)
  })

  it('renders 5 groups on one row without a continuation and flags only the last tile', async () => {
    const { root } = await setup(eight.slice(0, 5))
    expect(root.querySelectorAll('[data-testid="hit-row"]')).toHaveLength(1)
    expect(root.textContent).not.toContain('↳')
    expect(root.querySelectorAll('[data-last]')).toHaveLength(1)
    expect(root.querySelector('button:last-child')).toHaveAttribute('data-last')
  })

  it('collapses three repeats into ×3, leaves singles without a count, and labels both', async () => {
    const { root } = await setup(['shrink', 'shrink', 'shrink', 'draw'])
    const buttons = root.querySelectorAll('button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]!.textContent).toContain('×3')
    expect(buttons[1]!.textContent).not.toContain('×')
    expect(buttons[0]).toHaveAttribute('aria-label', `${stepLabel.shrink()} +16 ×3`)
    expect(buttons[1]).toHaveAttribute('aria-label', `${stepLabel.draw()} −15 ×1`)
  })

  it.each([0, 1, 3])('advances or undoes a repeated group with done=%i', async (done) => {
    const { root, onmark } = await setup(['shrink', 'shrink', 'shrink', 'draw'], done)
    await page.getByRole('button', { name: `${stepLabel.shrink()} +16 ×3`, exact: true }).click()
    expect(onmark).toHaveBeenCalledExactlyOnceWith(done >= 3 ? 0 : done + 1)
    expect(root.querySelector('button')?.classList.contains('done')).toBe(done >= 3)
  })

  it('marks a later group starting at its first hit', async () => {
    const { onmark } = await setup(['shrink', 'shrink', 'draw'])
    await page.getByRole('button', { name: `${stepLabel.draw()} −15 ×1`, exact: true }).click()
    expect(onmark).toHaveBeenCalledExactlyOnceWith(3)
  })

  it('renders dimmed non-interactive tiles when onmark is omitted', async () => {
    await page.viewport(360, 740)
    const { container } = await renderWith(HitTiles, {
      plan: ['shrink', 'shrink', 'draw'],
      done: 2,
      cols: 8,
      size: 'compact',
    })
    expect(container.querySelectorAll('button, [tabindex]')).toHaveLength(0)
    const tiles = container.querySelectorAll('.tile')
    expect(tiles).toHaveLength(2)
    expect(Number(getComputedStyle(tiles[0]!).opacity)).toBe(0.3)
    expect(Number(getComputedStyle(tiles[1]!).opacity)).toBe(1)
    expect(tiles[0]!.getBoundingClientRect().height).toBeLessThan(44)
    expect(tiles[0]!.textContent).toContain('×2')
    expect(tiles[1]).toHaveAttribute('data-last')
  })

  it.each(['full', 'compact'] as const)('fits a 360 px viewport in %s size', async (size) => {
    await page.viewport(360, 740)
    const { root } = await setup(eight, 0, 6, size)
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
    for (const button of root.querySelectorAll('button')) {
      expect(button.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
      expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    }
  })
})
