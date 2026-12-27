import { migrate } from '../../../src/lib/state/storage'

test('migrate drops malformed seed entries but keeps good ones', () => {
  const s = migrate({
    version: 1,
    seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }, { id: 5 }],
    activeSeedId: 'a',
  })
  expect(s?.seeds.map((x) => x.id)).toEqual(['a'])
})

test('version 1 migrates to version 2 with no favourites', () => {
  const seed = { id: 's', name: 'world', input: '1', createdAt: 'x' }
  const old = { version: 1, seeds: [seed], activeSeedId: seed.id, ui: { metal: 'copper' } }
  const expected = { ...old, version: 2, favourites: [] }
  expect(migrate(old)).toEqual(expected)
})

test('version 2 keeps unique string favourites in first occurrence order', () => {
  expect(migrate({ version: 2, seeds: [], activeSeedId: null, favourites: ['a', 'b', 3, 'a'] })).toEqual({
    version: 2,
    seeds: [],
    activeSeedId: null,
    favourites: ['a', 'b'],
  })
})
