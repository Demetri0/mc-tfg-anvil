import { STATE_KEY, emptyState, loadState, migrate, saveState } from '../../src/lib/state/storage'
import { MemoryStorage, setLocalStorage } from './helpers'

let store: MemoryStorage
beforeEach(() => {
  store = new MemoryStorage()
  setLocalStorage(store)
})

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
  store.setItem(STATE_KEY, '{broken')
  expect(loadState().state).toEqual(emptyState())
  const backup = store.keys().find((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))
  expect(backup).toBeDefined()
  expect(store.getItem(backup!)).toBe('{broken')
})

test('a document from a newer app version is left untouched and the app runs in memory', () => {
  // Regression: an old tab used to move a newer build's live state aside, wiping the user's seeds.
  const newer = JSON.stringify({ version: 2, seeds: [{ id: 'a' }], whatever: true })
  store.setItem(STATE_KEY, newer)
  expect(loadState()).toEqual({ state: emptyState(), persistent: false, newer: true })
  expect(store.getItem(STATE_KEY)).toBe(newer)
  expect(store.keys().some((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))).toBe(false)
  expect(saveState(emptyState())).toBe(true) // saveState itself still works; the app decides not to call it
})

test('an unrecognised document is kept aside', () => {
  store.setItem(STATE_KEY, JSON.stringify({ hello: 'world' }))
  expect(loadState().state).toEqual(emptyState())
  expect(store.keys().some((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))).toBe(true)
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
  store.setItem(STATE_KEY, original)
  expect(loadState().state.seeds).toHaveLength(1)
  const backup = store.keys().find((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))
  expect(backup && store.getItem(backup)).toBe(original)
})

test('a clean document makes no backup', () => {
  const s = emptyState()
  s.seeds.push({ id: 'a', name: 'n', input: '1', createdAt: 'x' })
  s.activeSeedId = 'a'
  s.ui = { group: 'tool', custom: { id: 'tfc:anvil/x', rules: ['hit_last'] } }
  store.setItem(STATE_KEY, JSON.stringify(s))
  loadState()
  expect(store.keys().filter((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))).toEqual([])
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
  setLocalStorage(() => {
    throw new DOMException('denied', 'SecurityError')
  })
  expect(loadState()).toEqual({ state: emptyState(), persistent: false, newer: false })
  expect(saveState(emptyState())).toBe(false)
})
