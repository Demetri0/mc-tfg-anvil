import { page, userEvent } from 'vitest/browser'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../helpers'
import { watchScrolledAbove } from '../../../src/lib/offscreen'

// Scroll completion and the observer update are separate browser events.
async function scrollTo(top: number) {
  window.scrollTo({ top, behavior: 'instant' })
  await expect.poll(() => window.scrollY).toBe(top)
}

async function open() {
  const app = await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345',
    locale: 'en',
  })
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const pad = document.createElement('div')
  pad.style.height = '3000px'
  app.container.append(pad)
  return app
}

test.each([360, 1280])(
  'compact chain at %i px preserves all steps without names or controls',
  async (width) => {
    await page.viewport(width, 740)
    try {
      const app = await open()
      await scrollTo(2000)
      const bar = app.getByTestId('card-compact')
      await expect.element(bar).toBeVisible()
      const rows = bar.element().querySelectorAll('[data-testid="compact-step"]')
      expect([...rows].map((r) => r.getAttribute('data-id'))).toEqual(
        app
          .getByTestId('chain-step')
          .elements()
          .map((r) => r.getAttribute('data-id')),
      )
      expect(rows).toHaveLength(4)
      expect(bar.element().querySelectorAll('.weld')).toHaveLength(2)
      expect(bar.element().querySelectorAll('button, [tabindex]')).toHaveLength(0)
      expect(bar.element().textContent).not.toMatch(/Wrought|shield|plate|Need|Flux/)
      const grids = bar.getByTestId('hit-tiles').elements()
      expect(grids).toHaveLength(2)
      for (const grid of grids) {
        expect((grid as HTMLElement).style.getPropertyValue('--cols')).toBe(width === 360 ? '8' : '12')
        expect(grid.getBoundingClientRect().right).toBeCloseTo(
          bar.element().getBoundingClientRect().right - 9,
          0,
        )
        expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth)
      }
      for (const target of bar.getByTestId('compact-target').elements()) {
        const item = target.closest('.step')!.querySelector('.item')!
        expect(target.parentElement).not.toBe(item)
        expect(
          target.getBoundingClientRect().left - item.getBoundingClientRect().right,
        ).toBeGreaterThanOrEqual(6)
      }
      expect(bar.element().textContent).toContain('×2')
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
      await scrollTo(0)
      await expect.element(bar).not.toBeInTheDocument()
    } finally {
      await scrollTo(0)
      await page.viewport(1280, 720)
    }
  },
)

test('marking a full-view tile dims the same compact tile only', async () => {
  const app = await open()
  const tiles = app.getByTestId('hit-tiles').first().element().querySelectorAll<HTMLButtonElement>('button')
  for (let n = 0; n < 30 && !tiles[0]!.classList.contains('done'); n++) await userEvent.click(tiles[0]!)
  await scrollTo(2000)
  const bar = app.getByTestId('card-compact')
  await expect.element(bar).toBeVisible()
  expect(bar.getByTestId('hit-tiles').first().element().querySelector('.tile.done')).not.toBeNull()
  expect(bar.getByTestId('hit-tiles').last().element().querySelector('.done')).toBeNull()
})

test('a jump from below the viewport to above it updates the compact watcher', async () => {
  const space = document.createElement('div')
  space.style.height = '4000px'
  const steps = document.createElement('div')
  steps.style.cssText = 'position: absolute; top: 1200px; height: 50px; width: 50px'
  space.append(steps)
  document.body.append(space)
  const changed = vi.fn()
  const stop = watchScrolledAbove(steps, changed)
  try {
    // Wait for the native observer's initial non-intersecting sample below the
    // viewport before jumping straight to another non-intersecting position.
    await new Promise<void>((resolve) => {
      const observer = new IntersectionObserver(() => {
        observer.disconnect()
        resolve()
      })
      observer.observe(steps)
    })
    expect(changed).toHaveBeenLastCalledWith(false)
    await scrollTo(2000)
    await expect.poll(() => changed.mock.lastCall?.[0]).toBe(true)
    await scrollTo(0)
    await expect.poll(() => changed.mock.lastCall?.[0]).toBe(false)
  } finally {
    stop()
    space.remove()
    await scrollTo(0)
  }
})
