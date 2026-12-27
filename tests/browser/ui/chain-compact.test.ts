import { page } from 'vitest/browser'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'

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
  'compact chain at %i px preserves all steps with tappable chips and no names',
  async (width) => {
    await page.viewport(width, 740)
    try {
      const app = await open()
      await scrollTo(2000)
      const bar = app.getByTestId('card-compact')
      await expect.element(bar).toBeVisible()
      const rows = bar.element().querySelectorAll('[data-testid="compact-step"]')
      expect(rows).toHaveLength(4)
      expect(bar.element().querySelectorAll('.weld')).toHaveLength(2)
      expect(bar.getByTestId('chip').elements().length).toBeGreaterThan(0)
      expect(bar.element().textContent).not.toMatch(/Wrought|shield|plate|Need|Flux/)
      const sequences = bar.element().querySelectorAll('.seq.compact')
      expect(sequences).toHaveLength(2)
      expect(bar.element().querySelector('.legend')).toBeNull()
      expect(bar.element().querySelector('[role="meter"]')).toBeNull()
      for (const chip of bar.getByTestId('chip').elements()) {
        expect(chip.getAttribute('title')).toBe(chip.getAttribute('aria-label'))
        expect(chip.getAttribute('title')).toMatch(/[A-Za-z]+ [＋+−]/)
      }
      for (const sequence of sequences) {
        expect(getComputedStyle(sequence).flexWrap).toBe('nowrap')
        expect(getComputedStyle(sequence).overflowX).toBe('auto')
        for (const chip of sequence.querySelectorAll('[data-testid="chip"]')) {
          expect(chip.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
        }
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
