import { createViewState } from '../../../src/lib/state/view.svelte'
import { favGrouped, hitOrder, metalsMain, recentGoals, rulerLook } from '../../../src/lib/prefs'
import { THEME_KEY } from '../../../src/lib/theme'
import { blockStorage } from '../support/block-storage'

const fresh = () => {
  const view = createViewState()
  onTestFinished(() => view.dispose())
  return view
}

test('recent follows another tab storage event', async () => {
  const view = fresh()
  localStorage.setItem(recentGoals.key, JSON.stringify(['test:other']))
  window.dispatchEvent(new StorageEvent('storage', { key: recentGoals.key, storageArea: localStorage }))
  await expect.poll(() => view.recent).toEqual(['test:other'])
})

test('opening a recent goal moves it to the front of the eight newest', async () => {
  const view = fresh()
  for (let i = 0; i < 10; i++) view.addRecent(`test:${i}`)
  view.addRecent('test:3')
  await expect
    .poll(() => view.recent)
    .toEqual(['test:3', 'test:9', 'test:8', 'test:7', 'test:6', 'test:5', 'test:4', 'test:2'])
  const reopened = fresh()
  await expect.poll(() => reopened.recent).toEqual(view.recent)
})

test('theme writes its storage key and the page theme', async () => {
  const view = fresh()
  view.theme = 'dark'
  await expect.poll(() => localStorage.getItem(THEME_KEY)).toBe('dark')
  await expect.poll(() => document.documentElement.dataset.theme).toBe('dark')
  view.theme = 'system'
  await expect.poll(() => localStorage.getItem(THEME_KEY)).toBeNull()
  await expect.poll(() => document.documentElement.dataset.theme).toBeUndefined()
})

test('shown preferences follow storage changes', async () => {
  const view = fresh()
  metalsMain.set(false)
  favGrouped.set(false)
  localStorage.setItem(THEME_KEY, 'light')
  window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))
  await expect.poll(() => [view.metalsMain, view.favGrouped, view.theme]).toEqual([false, false, 'light'])
  await expect.poll(() => document.documentElement.dataset.theme).toBe('light')
})

test('preferences remain usable with storage blocked', async () => {
  blockStorage()
  const view = fresh()
  view.metalsMain = false
  view.favGrouped = false
  view.addRecent('test:goal')
  await expect
    .poll(() => [view.metalsMain, view.favGrouped, view.recent])
    .toEqual([false, false, ['test:goal']])
})

test('disposing stops following other tabs', async () => {
  const view = fresh()
  view.dispose()
  metalsMain.set(false)
  window.dispatchEvent(new StorageEvent('storage', { key: metalsMain.key, storageArea: localStorage }))
  await expect.poll(() => view.metalsMain).toBe(true)
})

// Regression: the work bar's look stayed stale after another tab changed it.
test('the work bar look follows another tab storage event', async () => {
  const view = fresh()
  rulerLook.set('simple')
  window.dispatchEvent(new StorageEvent('storage', { key: rulerLook.key, storageArea: localStorage }))
  await expect.poll(() => view.rulerLook).toBe('simple')
})

test('hit order stays local when another tab changes it', async () => {
  const view = fresh()
  hitOrder.set('pairs')
  window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))
  await expect.poll(() => view.hitOrder).toBe('runs')
  const reopened = fresh()
  await expect.poll(() => reopened.hitOrder).toBe('pairs')
})
