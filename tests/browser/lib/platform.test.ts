import { isMacLike } from '../../../src/lib/platform'

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'userAgentData')
})

test('uses User-Agent Client Hints when the browser has them', () => {
  Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: { platform: 'macOS' } })
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux x86_64')
  expect(isMacLike()).toBe(true)
})

test('falls back to navigator.platform', () => {
  // Chromium has Client Hints: hide them, as Safari and Firefox do
  Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: undefined })
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone')
  expect(isMacLike()).toBe(true)
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux x86_64')
  expect(isMacLike()).toBe(false)
})
