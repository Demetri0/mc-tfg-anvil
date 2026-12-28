import { createAppState } from '../../../src/lib/state/app-state.svelte'
import { createDatasetState } from '../../../src/lib/state/dataset.svelte'
import { minimalDataset } from '../../fixtures/datasets'
import { routeNetwork } from '../support/network'

// Regression: a failed pack pick during initial loading cancelled that load and left the app loading forever.
test('a pack pick cannot cancel the initial dataset load', async () => {
  let finish!: (response: Response) => void
  const pending = new Promise<Response>((resolve) => {
    finish = resolve
  })
  routeNetwork({ dataset: (v) => (v === '0.13.21' ? pending : new Response('', { status: 503 })) })
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const data = createDatasetState(app)
  const loading = data.reload()
  await expect.poll(() => data.sources.length).toBe(2)
  await data.selectSource('bundled:tfg-0.13.19')
  finish(new Response(JSON.stringify(minimalDataset())))
  await loading
  await expect.poll(() => data.status).toBe('ready')
  await expect.poll(() => data.source?.id).toBe('bundled:tfg-0.13.21')
})
