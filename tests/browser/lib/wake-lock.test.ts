import { holdWakeLock } from '../../../src/lib/wake-lock'

afterEach(() => {
  Reflect.deleteProperty(navigator, 'wakeLock')
})

function fakeWakeLock() {
  const release = vi.fn(async () => {})
  const request = vi.fn(async () => ({ release, released: false }))
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
  return { request, release }
}

test('does nothing where the API is missing', () => {
  // Chromium has the API: hide it, as older Safari and Firefox do
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined })
  expect(() => holdWakeLock(true)).not.toThrow()
})

test('requests a screen lock while active and releases it after', async () => {
  const { request, release } = fakeWakeLock()
  holdWakeLock(true)
  await vi.waitFor(() => expect(request).toHaveBeenCalledWith('screen'))
  holdWakeLock(false)
  await vi.waitFor(() => expect(release).toHaveBeenCalled())
})

test('asking twice keeps a single lock', async () => {
  const { request } = fakeWakeLock()
  holdWakeLock(true)
  holdWakeLock(true)
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  holdWakeLock(false)
})
