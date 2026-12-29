import { page } from 'vitest/browser'
import FixPanel from '../../../src/lib/components/FixPanel.svelte'
import type { FixPanelView } from '../../../src/lib/data/view/recovery'
import { stepLabel } from '../../../src/lib/i18n/labels'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'
import { names } from '../support/queries'

const view: FixPanelView = {
  group: { step: 'shrink', value: 16, start: 0, n: 3, known: false, off: false },
  press: 1,
  more: { n: 4, breaks: false },
  less: { n: 2 },
  workBefore: 0,
  keys: [
    [
      { step: 'hit_light', value: -3, caption: 'refused' },
      { step: 'hit_medium', value: -6, caption: 'refused' },
      { step: 'punch', value: 2, caption: 'ok' },
      { step: 'bend', value: 7, caption: 'ok' },
    ],
    [
      { step: 'hit_hard', value: -9, caption: 'refused' },
      { step: 'draw', value: -15, caption: 'breaks' },
      { step: 'upset', value: 13, caption: 'ok' },
      { step: 'shrink', value: 16, caption: 'plan' },
    ],
  ],
}
const callbacks = () => ({
  oncorrect: vi.fn(),
  onpress: vi.fn(),
  onmark: vi.fn(),
  onopenwork: vi.fn(),
  onclose: vi.fn(),
})

test('the pad follows the game button order', async () => {
  await renderWith(FixPanel, { view, ...callbacks() })
  await expect
    .poll(() => names(page.getByRole('group', { name: m.fix_pad() }).getByRole('button')))
    .toEqual([
      `${stepLabel.hit_light()} −3, ${m.fix_key_refused()}`,
      `${stepLabel.hit_medium()} −6, ${m.fix_key_refused()}`,
      `${stepLabel.punch()} +2`,
      `${stepLabel.bend()} +7`,
      `${stepLabel.hit_hard()} −9, ${m.fix_key_refused()}`,
      `${stepLabel.draw()} −15, ${m.fix_key_breaks()}`,
      `${stepLabel.upset()} +13`,
      `${stepLabel.shrink()} +16, ${m.fix_key_plan()}`,
    ])
})

test('the planned key is disabled', async () => {
  await renderWith(FixPanel, { view, ...callbacks() })
  await expect
    .element(page.getByRole('button', { name: `${stepLabel.shrink()} +16, ${m.fix_key_plan()}` }))
    .toBeDisabled()
})

test('a refused key is disabled', async () => {
  await renderWith(FixPanel, { view, ...callbacks() })
  await expect
    .element(page.getByRole('button', { name: `${stepLabel.hit_light()} −3, ${m.fix_key_refused()}` }))
    .toBeDisabled()
})

test('the selected press is announced', async () => {
  const onpress = vi.fn()
  await renderWith(FixPanel, { view, ...callbacks(), onpress })
  const selector = page.getByRole('group', { name: m.fix_press() })
  const two = String(2)
  await selector.getByRole('button', { name: two, exact: true }).click()
  await expect.poll(() => onpress.mock.calls).toEqual([[2]])
  const one = String(1)
  await expect
    .element(selector.getByRole('button', { name: one, exact: true }))
    .toHaveAttribute('aria-pressed', 'true')
})
