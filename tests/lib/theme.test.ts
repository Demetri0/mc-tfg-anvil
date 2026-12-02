import { THEME_KEY, getTheme, setTheme } from '../../src/lib/theme'
import { MemoryStorage, setLocalStorage } from '../state/helpers'

let store: MemoryStorage
beforeEach(() => {
  store = new MemoryStorage()
  setLocalStorage(store)
  delete document.documentElement.dataset.theme
})

test('follows the system by default', () => {
  expect(getTheme()).toBe('system')
  expect(document.documentElement.dataset.theme).toBeUndefined()
})

test('a manual theme is applied and remembered', () => {
  setTheme('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(store.getItem(THEME_KEY)).toBe('dark')
  expect(getTheme()).toBe('dark')
})

test('back to system removes the override', () => {
  setTheme('light')
  setTheme('system')
  expect(document.documentElement.dataset.theme).toBeUndefined()
  expect(store.getItem(THEME_KEY)).toBeNull()
})

test('an unknown stored value means system', () => {
  store.setItem(THEME_KEY, 'neon')
  expect(getTheme()).toBe('system')
})

test('works without storage', () => {
  setLocalStorage(() => {
    throw new DOMException('denied')
  })
  expect(() => setTheme('dark')).not.toThrow()
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('the browser bar colour follows the chosen theme', () => {
  // Regression (review M-10): <meta name="theme-color"> stayed dark in the light theme.
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  document.head.append(meta)
  setTheme('light')
  expect(meta.content).toBe('#e9ebee')
  setTheme('dark')
  expect(meta.content).toBe('#14161a')
  meta.remove()
})
