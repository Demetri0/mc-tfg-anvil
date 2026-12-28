import { page } from 'vitest/browser'
import PackSwitch from '../../../src/lib/components/PackSwitch.svelte'
import { m } from '../../../src/lib/paraglide/messages.js'
import { minimalDataset } from '../../fixtures/datasets'
import { renderApp, reopenApp, renderWith } from '../support/render'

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

// Regression: a failed pack download saved an unusable version and discarded the current one.
test('a failed switch keeps the current version and says so', async () => {
  const network = {
    dataset: (v: string) => (v === '0.13.19' ? new Response('', { status: 503 }) : minimalDataset()),
  }
  const screen = await renderWith(PackSwitch, {}, { seeds: [{ input: '1' }], network })
  await screen.stores.datasetState.reload()
  const select = page.getByRole('combobox', { name: m.pack_label() })
  await select.selectOptions('bundled:tfg-0.13.19')
  await expect
    .element(page.getByRole('status'))
    .toHaveTextContent(m.pack_switch_failed({ version: '0.13.19' }))
  await expect.element(select).toHaveValue('bundled:tfg-0.13.21')
  await screen.unmount()
  await renderApp({ keepStorage: true, network })
  const reopened = await reopenApp({ network })
  await expect.poll(() => reopened.stores.datasetState.source?.id).toBe('bundled:tfg-0.13.21')
  await expect.poll(() => reopened.stores.appState.sourceId).toBeUndefined()
})
