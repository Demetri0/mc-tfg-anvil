import { listSources, savedSourceId } from '../../../src/lib/data/registry'

test('only an older source is saved as the default', async () => {
  const sources = await listSources()
  expect(savedSourceId(sources, sources[0]!.id)).toBeUndefined()
  expect(savedSourceId(sources, sources[1]!.id)).toBe(sources[1]!.id)
})
