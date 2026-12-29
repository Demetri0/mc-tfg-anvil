import { page, userEvent } from 'vitest/browser'
import WorkEditor from '../../../src/lib/components/WorkEditor.svelte'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'

const slider = () => page.getByRole('slider', { name: m.work_value() })

test('the focused native slider names its value and target and supports keyboard increments', async () => {
  const onapply = vi.fn()
  await renderWith(WorkEditor, { initial: 57, target: 80, onapply, oncancel: vi.fn() })
  await expect.element(page.getByRole('status')).toHaveTextContent('57')
  await expect.element(slider()).toHaveFocus()
  await expect
    .element(slider())
    .toHaveAttribute('aria-valuetext', m.work_valuetext({ value: 57, target: 80 }))
  await userEvent.keyboard('{ArrowRight}{PageUp}')
  await expect.element(slider()).toHaveValue('68')
  await userEvent.keyboard('{ArrowLeft}{PageDown}')
  await expect.element(slider()).toHaveValue('57')
  await page.getByRole('button', { name: m.work_apply() }).click()
  await expect.poll(() => onapply.mock.calls).toEqual([[57]])
})

test('the fine adjustment buttons stop at the legal work limits', async () => {
  await renderWith(WorkEditor, { initial: 0, target: 80, onapply: vi.fn(), oncancel: vi.fn() })
  await expect.element(page.getByRole('button', { name: m.work_less() })).toBeDisabled()
  await page.getByRole('button', { name: m.work_more() }).click()
  await expect.element(slider()).toHaveValue('1')
  await slider().click()
  await userEvent.keyboard('{End}')
  await expect.element(slider()).toHaveValue('150')
  await expect.element(page.getByRole('button', { name: m.work_more() })).toBeDisabled()
  await page.getByRole('button', { name: m.work_less() }).click()
  await expect.element(slider()).toHaveValue('149')
  await page.getByRole('button', { name: m.work_more() }).click()
  await expect.element(slider()).toHaveFocus()
})

test('the owner trial number can be hidden with one prop', async () => {
  await renderWith(WorkEditor, {
    initial: 57,
    target: 80,
    showNumber: false,
    onapply: vi.fn(),
    oncancel: vi.fn(),
  })
  await expect.element(page.getByRole('status')).not.toBeInTheDocument()
  await expect
    .element(slider())
    .toHaveAttribute('aria-valuetext', m.work_valuetext({ value: 57, target: 80 }))
})
