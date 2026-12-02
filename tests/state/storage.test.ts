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
  expect(loadState()).toEqual({ state: s, persistent: true })
})

test('no stored state gives an empty persistent state', () => {
  expect(loadState()).toEqual({ state: emptyState(), persistent: true })
})

test('corrupt json is kept aside under a corrupt key, not discarded', () => {
  store.setItem(STATE_KEY, '{broken')
  expect(loadState().state).toEqual(emptyState())
  const backup = store.keys().find((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))
  expect(backup).toBeDefined()
  expect(store.getItem(backup!)).toBe('{broken')
})

test('an unknown version is kept aside too', () => {
  store.setItem(STATE_KEY, JSON.stringify({ version: 99, seeds: [] }))
  expect(loadState().state).toEqual(emptyState())
  expect(store.keys().some((k) => k.startsWith('mc-tfg-anvil:v1:corrupt:'))).toBe(true)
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
  expect(loadState()).toEqual({ state: emptyState(), persistent: false })
  expect(saveState(emptyState())).toBe(false)
})
