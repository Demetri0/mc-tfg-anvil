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

test('the atlas and pack version follow the loaded source', async () => {
  routeNetwork({
    dataset: (packVersion) => new Response(JSON.stringify({ ...minimalDataset(), packVersion })),
  })
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const data = createDatasetState(app)
  expect(data.atlas).toBeNull()
  expect(data.packVersion).toBeUndefined()
  await data.reload()
  await expect.poll(() => data.packVersion).toBe('0.13.21')
  await expect
    .poll(() => data.atlas)
    .toMatchObject({ cols: 4, rows: 2, url: expect.stringContaining('0.13.21/icons.png') })
  await data.selectSource('bundled:tfg-0.13.19')
  await expect.poll(() => data.packVersion).toBe('0.13.19')
  await expect.poll(() => data.atlas?.url).toContain('0.13.19/icons.png')
})

test('a failed pack switch keeps the atlas and pack version', async () => {
  routeNetwork({
    dataset: (packVersion) =>
      packVersion === '0.13.21'
        ? new Response(JSON.stringify({ ...minimalDataset(), packVersion }))
        : new Response('', { status: 503 }),
  })
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const data = createDatasetState(app)
  await data.reload()
  await expect.poll(() => data.packVersion).toBe('0.13.21')
  const atlas = data.atlas
  await data.selectSource('bundled:tfg-0.13.19')
  await expect.poll(() => data.packVersion).toBe('0.13.21')
  await expect.poll(() => data.atlas).toBe(atlas)
})
