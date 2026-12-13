import { STATE_KEY, emptyState, loadState, migrate, saveState } from '../../../src/lib/state/storage'
import { blockStorage, storedKeys } from '../storage'

test('state survives a save and a load', () => {
  const s = emptyState()
  s.seeds.push({ id: 'a', name: 'TFGM1', input: '-7347267541319917241', createdAt: '2026-12-02T00:00:00Z' })
  s.activeSeedId = 'a'
  expect(saveState(s)).toBe(true)
  expect(loadState()).toEqual({ state: s, persistent: true, newer: false })
})

test('no stored state gives an empty persistent state', () => {
  expect(loadState()).toEqual({ state: emptyState(), persistent: true, newer: false })
})

test('corrupt json is kept aside under a corrupt key, not discarded', () => {
  localStorage.setItem(STATE_KEY, '{broken')
  expect(loadState().state).toEqual(emptyState())
  const backup = storedKeys().find((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))
  expect(backup).toBeDefined()
  expect(localStorage.getItem(backup!)).toBe('{broken')
})

test('a document from a newer app version is left untouched and the app runs in memory', () => {
  // Regression: an old tab used to move a newer build's live state aside, wiping the user's seeds.
  const newer = JSON.stringify({ version: 3, seeds: [{ id: 'a' }], whatever: true })
  localStorage.setItem(STATE_KEY, newer)
  expect(loadState()).toEqual({ state: emptyState(), persistent: false, newer: true })
  expect(localStorage.getItem(STATE_KEY)).toBe(newer)
  expect(storedKeys().some((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))).toBe(false)
  expect(saveState(emptyState())).toBe(true) // saveState itself still works; the app decides not to call it
})

test('an unrecognised document is kept aside', () => {
  localStorage.setItem(STATE_KEY, JSON.stringify({ hello: 'world' }))
  expect(loadState().state).toEqual(emptyState())
  expect(storedKeys().some((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))).toBe(true)
})

test('invalid ui fields are dropped so a bad document cannot break every load', () => {
  const s = migrate({
    version: 1,
    seeds: [],
    activeSeedId: null,
    ui: { group: 'armor', metal: 5, custom: { id: 'tfc:anvil/x', rules: 'hit_last' } },
  })
  expect(s?.ui).toEqual({ group: 'armor' })
})

test('when entries are dropped, the original document is backed up first', () => {
  const original = JSON.stringify({
    version: 1,
    seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }, { id: 5 }],
    activeSeedId: 'a',
  })
  localStorage.setItem(STATE_KEY, original)
  expect(loadState().state.seeds).toHaveLength(1)
  const backup = storedKeys().find((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))
  expect(backup && localStorage.getItem(backup)).toBe(original)
})

test('a clean document makes no backup', () => {
  const s = emptyState()
  s.seeds.push({ id: 'a', name: 'n', input: '1', createdAt: 'x' })
  s.activeSeedId = 'a'
  s.ui = { group: 'tool', custom: { id: 'tfc:anvil/x', rules: ['hit_last'] } }
  localStorage.setItem(STATE_KEY, JSON.stringify(s))
  loadState()
  expect(storedKeys().filter((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))).toEqual([])
})

test('migrate drops malformed seed entries but keeps good ones', () => {
  const s = migrate({
    version: 1,
    seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }, { id: 5 }],
    activeSeedId: 'a',
  })
  expect(s?.seeds.map((x) => x.id)).toEqual(['a'])
})

test('without localStorage the app runs in memory', () => {
  blockStorage()
  expect(loadState()).toEqual({ state: emptyState(), persistent: false, newer: false })
  expect(saveState(emptyState())).toBe(false)
})

test('version 1 migrates without a lossy backup', () => {
  const seed = { id: 's', name: 'world', input: '1', createdAt: 'x' }
  const old = { version: 1, seeds: [seed], activeSeedId: seed.id, ui: { metal: 'copper' } }
  const expected = { ...old, version: 2, favourites: [] }
  expect(migrate(old)).toEqual(expected)
  localStorage.setItem(STATE_KEY, JSON.stringify(old))
  expect(loadState().state).toEqual(expected)
  expect(storedKeys().some((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))).toBe(false)
})

test('version 2 keeps unique string favourites in first occurrence order', () => {
  expect(migrate({ version: 2, seeds: [], activeSeedId: null, favourites: ['a', 'b', 3, 'a'] })).toEqual({
    version: 2,
    seeds: [],
    activeSeedId: null,
    favourites: ['a', 'b'],
  })
})
