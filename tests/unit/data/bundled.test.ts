import { createBundledSource } from '../../../src/lib/data/bundled'
import { DataLoadError } from '../../../src/lib/data/source'
import { listSources } from '../../../src/lib/data/registry'
import { minimalDataset } from '../../fixtures/datasets'

afterEach(() => vi.unstubAllGlobals())

const respond = (body: string, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status })),
  )

async function loadError(): Promise<DataLoadError> {
  const err = await createBundledSource('0.13.19', '/base/')
    .load()
    .catch((e: unknown) => e)
  expect(err).toBeInstanceOf(DataLoadError)
  return err as DataLoadError
}

test('loads and validates the dataset from the versioned path', async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify(minimalDataset())))
  vi.stubGlobal('fetch', fetch)
  const d = await createBundledSource('0.13.19', '/base/').load()
  expect(d.recipes).toHaveLength(2)
  expect(fetch).toHaveBeenCalledWith('/base/data/0.13.19/dataset.json')
})

test('a network failure is a network error', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Promise.reject(new TypeError('offline'))),
  )
  expect((await loadError()).kind).toBe('network')
})

test('a 404 is an http error with its status', async () => {
  respond('nope', 404)
  const e = await loadError()
  expect(e.kind).toBe('http')
  expect(e.status).toBe(404)
})

test('broken json is a parse error', async () => {
  respond('{not json')
  expect((await loadError()).kind).toBe('parse')
})

test('a schema violation is a schema error', async () => {
  respond(JSON.stringify({ ...minimalDataset(), schema: 3 }))
  expect((await loadError()).kind).toBe('schema')
})

test('the registry lists the bundled sources asynchronously', async () => {
  const sources = await listSources()
  expect(sources.length).toBeGreaterThan(0)
  expect(sources.every((s) => s.kind === 'bundled' && s.id === `bundled:tfg-${s.packVersion}`)).toBe(true)
})
