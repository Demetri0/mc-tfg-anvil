import { createAppState } from '../../../src/lib/state/app-state.svelte'
import { STATE_KEY, emptyState } from '../../../src/lib/state/storage'
import { blockStorage } from '../support/block-storage'

test('the first seed becomes active and is saved', () => {
  const app = createAppState()
  const r = app.addSeed('-7347267541319917241', 'TFGM1')
  expect(r.ok).toBe(true)
  expect(app.activeSeed?.name).toBe('TFGM1')
  expect(app.activeSeedValue).toBe(-7347267541319917241n)
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).seeds).toHaveLength(1)
})

test('a seed with the same value is reported as a duplicate', () => {
  const app = createAppState()
  const a = app.addSeed('123')
  const b = app.addSeed('+123')
  expect(b).toMatchObject({ ok: true, duplicateOf: a.ok ? a.id : '' })
  expect(app.seeds).toHaveLength(2)
})

test('an invalid seed is rejected', () => {
  expect(createAppState().addSeed('   ')).toEqual({ ok: false, reason: 'invalid' })
})

test('rename changes the name only', () => {
  const app = createAppState()
  const r = app.addSeed('5')
  if (!r.ok) throw new Error()
  app.renameSeed(r.id, '  Server  ')
  expect(app.seeds[0]).toMatchObject({ name: 'Server', input: '5' })
})

test('deleting the active seed activates the next one, then none', () => {
  const app = createAppState()
  const a = app.addSeed('1')
  const b = app.addSeed('2')
  if (!a.ok || !b.ok) throw new Error()
  app.setActiveSeed(a.id)
  app.deleteSeed(a.id)
  expect(app.activeSeed?.id).toBe(b.id)
  app.deleteSeed(b.id)
  expect(app.activeSeed).toBeNull()
  expect(app.activeSeedValue).toBeNull()
})

test('a seed added in another tab appears here and is not overwritten', () => {
  const app = createAppState()
  const mine = app.addSeed('1')
  if (!mine.ok) throw new Error()
  const other = {
    ...emptyState(),
    seeds: [...app.seeds, { id: 'x', name: 'other tab', input: '2', createdAt: 'z' }],
  }
  other.activeSeedId = mine.id
  localStorage.setItem(STATE_KEY, JSON.stringify(other))
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.seeds.map((s) => s.id)).toEqual([mine.id, 'x'])
  app.renameSeed(mine.id, 'mine')
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).seeds.map((s: { id: string }) => s.id)).toEqual([
    mine.id,
    'x',
  ])
})

test('without storage, adding a seed works in memory', () => {
  blockStorage()
  const app = createAppState()
  expect(app.persistent).toBe(false)
  expect(app.addSeed('7').ok).toBe(true)
  expect(app.seeds).toHaveLength(1)
})

test('ui state is saved', () => {
  const app = createAppState()
  app.setUi({ group: 'armor', metal: 'bronze' })
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).ui).toEqual({ group: 'armor', metal: 'bronze' })
})

test('when another tab writes a newer version, this tab stops saving', () => {
  // Regression: an old tab overwrote the newer document on its next save.
  const app = createAppState()
  app.addSeed('1')
  const newer = JSON.stringify({ version: 3, seeds: [] })
  localStorage.setItem(STATE_KEY, newer)
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  app.addSeed('2')
  expect(localStorage.getItem(STATE_KEY)).toBe(newer)
  expect(app.persistent).toBe(false)
  expect(app.newerVersion).toBe(true)
})

test('another tab adds seeds here but never changes this tab’s recipe or active seed', () => {
  // Regression (review I-5): a pick in tab A swapped tab B's card and wiped its progress.
  const app = createAppState()
  const a = app.addSeed('1')
  if (!a.ok) throw new Error()
  app.setUi({ selected: 'family:pickaxe', metal: 'copper' })
  const other = {
    version: 1,
    seeds: [...app.seeds, { id: 'x', name: 'other', input: '2', createdAt: 'z' }],
    activeSeedId: 'x',
    ui: { selected: 'recipe:afc:anvil/tree_tap', metal: 'bronze' },
  }
  localStorage.setItem(STATE_KEY, JSON.stringify(other))
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.seeds.map((s) => s.id)).toEqual([a.id, 'x'])
  expect(app.activeSeed?.id).toBe(a.id)
  expect(app.ui).toEqual({ selected: 'family:pickaxe', metal: 'copper' })
})

test('if another tab deletes this tab’s active seed, this tab moves to a remaining one', () => {
  const app = createAppState()
  const a = app.addSeed('1')
  const b = app.addSeed('2')
  if (!a.ok || !b.ok) throw new Error()
  localStorage.setItem(
    STATE_KEY,
    JSON.stringify({ version: 1, seeds: app.seeds.filter((s) => s.id !== a.id), activeSeedId: b.id }),
  )
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.activeSeed?.id).toBe(b.id)
})

test('favourites toggle newest first and persist unknown goal ids', () => {
  const app = createAppState()
  expect(app.favourites).toEqual([])
  expect(app.isFavourite('x')).toBe(false)
  app.toggleFavourite('x')
  app.toggleFavourite('y')
  expect(app.favourites).toEqual(['y', 'x'])
  expect(app.isFavourite('x')).toBe(true)
  app.toggleFavourite('x')
  expect(app.favourites).toEqual(['y'])
  expect(app.isFavourite('x')).toBe(false)
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).favourites).toEqual(['y'])
})

test('another tab syncs favourites while keeping this tab ui', () => {
  const app = createAppState()
  app.setUi({ metal: 'copper' })
  localStorage.setItem(
    STATE_KEY,
    JSON.stringify({
      ...emptyState(),
      version: 2,
      favourites: ['z'],
      ui: { metal: 'bronze' },
    }),
  )
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.favourites).toEqual(['z'])
  expect(app.ui).toEqual({ metal: 'copper' })
})

test('a disposed state no longer follows other tabs', () => {
  // Regression: every createAppState left a global storage listener that kept changing old instances
  const app = createAppState()
  app.dispose()
  const other = { ...emptyState(), seeds: [{ id: 'x', name: 'other tab', input: '2', createdAt: 'z' }] }
  localStorage.setItem(STATE_KEY, JSON.stringify(other))
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.seeds).toEqual([])
})
