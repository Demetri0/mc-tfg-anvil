import { UPSTREAM_KEY, UPSTREAM_URL, latestPackVersion } from '../../../src/lib/github'
import { routeNetwork } from '../support/network'

test('the latest release is asked once and kept for six hours', async () => {
  const log = routeNetwork({ upstream: '0.13.21' })
  expect(await latestPackVersion(1000)).toBe('0.13.21')
  expect(await latestPackVersion(1000 + 5 * 3600_000)).toBe('0.13.21')
  expect(log.requests.filter((u) => u === UPSTREAM_URL)).toHaveLength(1)
  routeNetwork({ upstream: '0.13.22' })
  expect(await latestPackVersion(1000 + 7 * 3600_000)).toBe('0.13.22')
})

test('a failed or odd answer keeps the last known version, or claims nothing', async () => {
  routeNetwork({ upstream: null })
  expect(await latestPackVersion(0)).toBeNull()
  routeNetwork({ upstream: 'nightly-build' })
  expect(await latestPackVersion(0)).toBeNull()
  localStorage.setItem(UPSTREAM_KEY, JSON.stringify({ value: '0.13.21', checkedAt: 0 }))
  routeNetwork({ upstream: () => Promise.reject(new TypeError('offline')) })
  expect(await latestPackVersion(10 * 3600_000)).toBe('0.13.21')
})
