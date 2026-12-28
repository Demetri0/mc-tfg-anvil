import { page, userEvent } from 'vitest/browser'
import SeedForm from '../../../src/lib/components/SeedForm.svelte'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'

test('an empty seed is refused with a message', async () => {
  const onadded = vi.fn()
  await renderWith(SeedForm, { onadded })
  await page.getByRole('button', { name: m.save() }).click()
  await expect.element(page.getByText(m.seed_invalid())).toBeVisible()
  await expect.poll(() => onadded.mock.calls.length).toBe(0)
})
test('a text seed shows the number it hashes to', async () => {
  await renderWith(SeedForm, { onadded: vi.fn() })
  await page.getByLabelText(m.seed_label()).fill('TFGM1')
  await expect.element(page.getByText(m.seed_text_hint({ value: '79731801' }))).toBeVisible()
})
test('adding a duplicate warns first and adds on the second press', async () => {
  const onadded = vi.fn()
  const { stores } = await renderWith(SeedForm, { onadded }, { seeds: [{ input: '1' }] })
  await page.getByLabelText(m.seed_label()).fill('+1')
  await page.getByRole('button', { name: m.save() }).click()
  await expect.element(page.getByText(m.seed_duplicate())).toBeVisible()
  await expect.poll(() => stores.appState.seeds.length).toBe(1)
  await page.getByRole('button', { name: m.save() }).click()
  await expect.poll(() => stores.appState.seeds.length).toBe(2)
  await expect.poll(() => onadded.mock.calls.length).toBe(1)
})

test('Enter saves the named seed and reports completion', async () => {
  const onadded = vi.fn()
  const { stores } = await renderWith(SeedForm, { onadded })
  await page.getByLabelText(m.seed_label()).fill('123')
  await page.getByLabelText(m.seed_name_label()).fill('Server')
  await userEvent.keyboard('{Enter}')
  await expect
    .poll(() => stores.appState.seeds.map(({ input, name }) => ({ input, name })))
    .toEqual([{ input: '123', name: 'Server' }])
  await expect.poll(() => onadded.mock.calls.length).toBe(1)
})

test('changing a duplicate seed clears its confirmation', async () => {
  await renderWith(SeedForm, { onadded: vi.fn() }, { seeds: [{ input: '1' }] })
  await page.getByLabelText(m.seed_label()).fill('+1')
  await page.getByRole('button', { name: m.save() }).click()
  await expect.element(page.getByText(m.seed_duplicate())).toBeVisible()
  await page.getByLabelText(m.seed_label()).fill('2')
  await expect.element(page.getByText(m.seed_duplicate())).not.toBeInTheDocument()
})

// Regression: the welcome form silently added a duplicate that the menu asked to confirm.
test('the welcome form also asks before adding an existing seed', async () => {
  const onadded = vi.fn()
  const { stores } = await renderWith(SeedForm, { welcome: true, onadded }, { seeds: [{ input: '1' }] })
  await page.getByLabelText(m.seed_label()).fill('+1')
  await page.getByRole('button', { name: m.welcome_start() }).click()
  await expect.element(page.getByText(m.seed_duplicate())).toBeVisible()
  await expect.poll(() => stores.appState.seeds.length).toBe(1)
  await page.getByRole('button', { name: m.welcome_start() }).click()
  await expect.poll(() => stores.appState.seeds.length).toBe(2)
  await expect.poll(() => onadded.mock.calls.length).toBe(1)
})
