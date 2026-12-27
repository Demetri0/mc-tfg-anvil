import { holdWakeLock } from '../../../src/lib/wake-lock'
import { wakeLock } from '../support/wake-lock'

test('does nothing where the API is missing', () => {
  // Chromium has the API: hide it, as older Safari and Firefox do (setup.ts installs the fake again next test)
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined })
  expect(() => holdWakeLock(true)).not.toThrow()
})

test('requests a screen lock while active and releases it after', async () => {
  holdWakeLock(true)
  await expect.poll(() => wakeLock().held).toBe(true)
  holdWakeLock(false)
  await expect.poll(() => wakeLock()).toMatchObject({ held: false, requests: 1, releases: 1 })
})

test('asking twice keeps a single lock', async () => {
  holdWakeLock(true)
  holdWakeLock(true)
  await expect.poll(() => wakeLock().held).toBe(true)
  await expect.poll(() => wakeLock().requests).toBe(1)
})

test('takes the lock again when the page becomes visible again', async () => {
  holdWakeLock(true)
  await expect.poll(() => wakeLock().requests).toBe(1)
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  onTestFinished(() => {
    Reflect.deleteProperty(document, 'visibilityState')
  })
  document.dispatchEvent(new Event('visibilitychange'))
  await expect.poll(() => wakeLock().requests).toBe(2)
})
