import { createDatasetState } from '../../../src/lib/state/dataset.svelte'
import { routeNetwork } from '../support/network'
import { createAppState, type AddSeedResult } from '../../../src/lib/state/app-state.svelte'
import { STATE_KEY, emptyState } from '../../../src/lib/state/storage'
import { blockStorage, fillStorage } from '../support/block-storage'

const added = (r: AddSeedResult) => {
  expect(r).toMatchObject({ ok: true })
  return (r as Extract<AddSeedResult, { ok: true }>).id
}

test('the first seed becomes active and is saved', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const r = app.addSeed('-7347267541319917241', 'TFGM1')
  expect(r.ok).toBe(true)
  expect(app.activeSeed?.name).toBe('TFGM1')
  expect(app.activeSeedValue).toBe(-7347267541319917241n)
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).seeds).toHaveLength(1)
})

test('a seed with the same value is reported as a duplicate', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const a = added(app.addSeed('123'))
  const b = app.addSeed('+123')
  expect(b).toMatchObject({ ok: true, duplicateOf: a })
  expect(app.seeds).toHaveLength(2)
})

test('an invalid seed is rejected', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  expect(app.addSeed('   ')).toEqual({ ok: false, reason: 'invalid' })
})

test('rename changes the name only', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const r = added(app.addSeed('5'))
  app.renameSeed(r, '  Server  ')
  expect(app.seeds[0]).toMatchObject({ name: 'Server', input: '5' })
})

test('deleting the active seed activates the next one, then none', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const a = added(app.addSeed('1'))
  const b = added(app.addSeed('2'))
  app.setActiveSeed(a)
  app.deleteSeed(a)
  expect(app.activeSeed?.id).toBe(b)
  app.deleteSeed(b)
  expect(app.activeSeed).toBeNull()
  expect(app.activeSeedValue).toBeNull()
})

test('a seed added in another tab appears here and is not overwritten', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const mine = added(app.addSeed('1'))
  const other = {
    ...emptyState(),
    seeds: [...app.seeds, { id: 'x', name: 'other tab', input: '2', createdAt: '2026-12-27T00:00:00.000Z' }],
  }
  other.activeSeedId = mine
  localStorage.setItem(STATE_KEY, JSON.stringify(other))
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.seeds.map((s) => s.id)).toEqual([mine, 'x'])
  app.renameSeed(mine, 'mine')
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).seeds.map((s: { id: string }) => s.id)).toEqual([
    mine,
    'x',
  ])
})

test('without storage, adding a seed works in memory', () => {
  blockStorage()
  const app = createAppState()
  onTestFinished(() => app.dispose())
  expect(app.persistent).toBe(false)
  expect(app.addSeed('7').ok).toBe(true)
  expect(app.seeds).toHaveLength(1)
})

test('ui state is saved', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  app.setUi({ group: 'armor', metal: 'bronze' })
  expect(JSON.parse(localStorage.getItem(STATE_KEY)!).ui).toEqual({ group: 'armor', metal: 'bronze' })
})

test('when another tab writes a newer version, this tab stops saving', () => {
  // Regression: an old tab overwrote the newer document on its next save.
  const app = createAppState()
  onTestFinished(() => app.dispose())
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
  onTestFinished(() => app.dispose())
  const a = added(app.addSeed('1'))
  app.setUi({ selected: 'family:pickaxe', metal: 'copper' })
  const other = {
    version: 1,
    seeds: [...app.seeds, { id: 'x', name: 'other', input: '2', createdAt: '2026-12-27T00:00:00.000Z' }],
    activeSeedId: 'x',
    ui: { selected: 'recipe:afc:anvil/tree_tap', metal: 'bronze' },
  }
  localStorage.setItem(STATE_KEY, JSON.stringify(other))
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.seeds.map((s) => s.id)).toEqual([a, 'x'])
  expect(app.activeSeed?.id).toBe(a)
  expect(app.ui).toEqual({ selected: 'family:pickaxe', metal: 'copper' })
})

test('if another tab deletes this tab’s active seed, this tab moves to a remaining one', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const a = added(app.addSeed('1'))
  const b = added(app.addSeed('2'))
  localStorage.setItem(
    STATE_KEY,
    JSON.stringify({ version: 1, seeds: app.seeds.filter((s) => s.id !== a), activeSeedId: b }),
  )
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.activeSeed?.id).toBe(b)
})

test('favourites toggle newest first and persist unknown goal ids', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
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
  onTestFinished(() => app.dispose())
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
  onTestFinished(() => app.dispose())
  app.dispose()
  const other = {
    ...emptyState(),
    seeds: [{ id: 'x', name: 'other tab', input: '2', createdAt: '2026-12-27T00:00:00.000Z' }],
  }
  localStorage.setItem(STATE_KEY, JSON.stringify(other))
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  expect(app.seeds).toEqual([])
})

// Regression: a reload read another tab's shared pack choice and replaced this tab's active pack.
test('another tab’s pack choice does not change this tab’s pack', async () => {
  routeNetwork({})
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const data = createDatasetState(app)
  await data.reload()
  localStorage.setItem(STATE_KEY, JSON.stringify({ ...emptyState(), sourceId: 'bundled:tfg-0.13.19' }))
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  await data.reload()
  await expect.poll(() => data.source?.id).toBe('bundled:tfg-0.13.21')
  await data.selectSource('bundled:tfg-0.13.19')
  localStorage.setItem(STATE_KEY, JSON.stringify(emptyState()))
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
  await data.reload()
  await expect.poll(() => data.source?.id).toBe('bundled:tfg-0.13.19')
})

const extraSeed = { id: 'x', name: 'other tab', input: '2', createdAt: '2026-12-27T00:00:00.000Z' }
const storedSeedIds = () =>
  (JSON.parse(localStorage.getItem(STATE_KEY)!) as { seeds: { id: string }[] }).seeds.map((s) => s.id)

test('a save keeps a seed another tab stored without an event reaching this tab', () => {
  // Regression: a tab that missed another tab's change wrote back its old seed list.
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const mine = added(app.addSeed('1'))
  const stored = JSON.parse(localStorage.getItem(STATE_KEY)!) as ReturnType<typeof emptyState>
  localStorage.setItem(STATE_KEY, JSON.stringify({ ...stored, seeds: [...stored.seeds, extraSeed] }))
  app.toggleFavourite('tfc:anvil/copper_ingot')
  expect(storedSeedIds()).toEqual([mine, 'x'])
})

test('a removed state key keeps this tab’s seeds', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const mine = added(app.addSeed('1'))
  localStorage.removeItem(STATE_KEY)
  window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY, newValue: null }))
  expect(app.seeds.map((s) => s.id)).toEqual([mine])
  expect(storedSeedIds()).toEqual([mine])
})

test('a page restored from the back/forward cache re-reads the library', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const mine = added(app.addSeed('1'))
  const stored = JSON.parse(localStorage.getItem(STATE_KEY)!) as ReturnType<typeof emptyState>
  localStorage.setItem(STATE_KEY, JSON.stringify({ ...stored, seeds: [...stored.seeds, extraSeed] }))
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  expect(app.seeds.map((s) => s.id)).toEqual([mine, 'x'])
})

test('a tab whose saves fail keeps the seeds it holds only in memory', () => {
  // Regression: with the storage quota full, the next action re-read the stored library and dropped the seed added since.
  const app = createAppState()
  onTestFinished(() => app.dispose())
  const first = added(app.addSeed('1'))
  fillStorage()
  const second = added(app.addSeed('2'))
  expect(app.persistent).toBe(false)
  const third = added(app.addSeed('3'))
  expect(app.seeds.map((s) => s.id)).toEqual([first, second, third])
})

test('seed checks and value lookup share numeric and text identities without adding entries', () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  expect(app.checkSeed(' ')).toEqual({ kind: 'invalid' })
  expect(app.checkSeed('123')).toEqual({ kind: 'new', value: 123n, fromText: false })
  app.addSeed('123')
  expect(app.checkSeed('+123')).toEqual({ kind: 'duplicate', of: app.seeds[0], value: 123n, fromText: false })
  expect(app.seedByValue(123n)).toEqual(app.seeds[0])
  expect(app.seedByValue(124n)).toBeNull()
  app.addSeed('TFGM1')
  expect(app.checkSeed('79731801')).toEqual({
    kind: 'duplicate',
    of: app.seeds[1],
    value: 79731801n,
    fromText: false,
  })
  expect(app.seeds).toHaveLength(2)
})
