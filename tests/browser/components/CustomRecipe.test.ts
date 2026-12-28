import { page } from 'vitest/browser'
import CustomRecipe from '../../../src/lib/components/CustomRecipe.svelte'
import { m } from '../../../src/lib/paraglide/messages.js'
import { minimalDataset } from '../../fixtures/datasets'
import { renderWith } from '../support/render'

// Regression: editing a refused known id left an action that opened the previous id.
test('editing a refused recipe id removes the action for its previous value', async () => {
  const known = minimalDataset().recipes[0]!
  await renderWith(CustomRecipe, { known: (id: string) => id === known.id, onsubmit: vi.fn() })
  await page.getByText(m.custom_title(), { exact: true }).click()
  await page.getByLabelText(m.custom_id_label()).fill(known.id)
  await page.getByRole('button', { name: m.custom_calc() }).click()
  await expect.element(page.getByRole('button', { name: m.custom_open_known() })).toBeVisible()
  await page.getByLabelText(m.custom_id_label()).fill('test:custom')
  await expect.element(page.getByRole('button', { name: m.custom_open_known() })).not.toBeInTheDocument()
  await expect.element(page.getByText(m.custom_id_known(), { exact: true })).not.toBeInTheDocument()
})
