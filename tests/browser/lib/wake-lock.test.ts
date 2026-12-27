import { holdWakeLock } from '../../../src/lib/wake-lock'
import { settleWakeLock, wakeLock } from '../support/wake-lock'

test('does nothing where the API is missing', async () => {
  // Chromium has the API: hide it, as older Safari and Firefox do (setup.ts installs the fake again next test)
  const fake = wakeLock()
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined })
  expect(() => holdWakeLock(true)).not.toThrow()
  // a reference kept from before the API went away would still reach the fake
  await settleWakeLock()
  expect(fake.requests).toBe(0)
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
