import { page } from 'vitest/browser'
import PackSwitch from '../../../src/lib/components/PackSwitch.svelte'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'

// Regression: remembering the newest pack pins it instead of following future bundled versions.
test('picking the newest pack clears the remembered choice', async () => {
  const { stores } = await renderWith(PackSwitch, {}, { stored: { sourceId: 'bundled:tfg-0.13.19' } })
  // PackSwitch receives loaded sources from App; it does not load them on mount.
  await stores.datasetState.reload()
  const select = page.getByRole('combobox', { name: m.pack_label() })
  await expect.element(select).toHaveValue('bundled:tfg-0.13.19')
  await select.selectOptions('bundled:tfg-0.13.21')
  await expect.poll(() => stores.appState.sourceId).toBeUndefined()
})
