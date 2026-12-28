import { mergeIncoming, migrate, type StoredState } from '../../../src/lib/state/storage'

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

const seed = (id: string) => ({ id, name: '', input: id, createdAt: 'x' })
const doc = (patch: Partial<StoredState>): StoredState => ({
  version: 2,
  favourites: [],
  seeds: [],
  activeSeedId: null,
  ...patch,
})

test.each([
  {
    case: 'seeds, favourites and the pack default come from the stored document',
    current: doc({ seeds: [seed('a')], activeSeedId: 'a', favourites: ['f'] }),
    incoming: doc({ seeds: [seed('a'), seed('b')], activeSeedId: 'b', favourites: ['g'], sourceId: 'p' }),
    version: 2,
    expected: doc({ seeds: [seed('a'), seed('b')], activeSeedId: 'a', favourites: ['g'], sourceId: 'p' }),
  },
  {
    case: 'a version-1 document from an old tab keeps this tab’s favourites',
    current: doc({ favourites: ['f'] }),
    incoming: doc({ seeds: [seed('b')], activeSeedId: 'b' }),
    version: 1,
    expected: doc({ seeds: [seed('b')], activeSeedId: 'b', favourites: ['f'] }),
  },
  {
    case: 'this tab’s ui stays',
    current: doc({ ui: { metal: 'copper' } }),
    incoming: doc({ ui: { metal: 'bronze' } }),
    version: 2,
    expected: doc({ ui: { metal: 'copper' } }),
  },
  {
    case: 'an active seed deleted elsewhere falls back to the stored active seed',
    current: doc({ seeds: [seed('a'), seed('b')], activeSeedId: 'a' }),
    incoming: doc({ seeds: [seed('b')], activeSeedId: 'b' }),
    version: 2,
    expected: doc({ seeds: [seed('b')], activeSeedId: 'b' }),
  },
])('mergeIncoming: $case', ({ case: name, current, incoming, version, expected }) => {
  expect(mergeIncoming(current, incoming, version), name).toEqual(expected)
})
