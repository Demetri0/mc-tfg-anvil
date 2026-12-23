import { UPSTREAM_KEY, latestPackVersion } from '../../../src/lib/github'

const answer = (tag: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ tag_name: tag }), { status }))

test('the latest release is asked once and kept for six hours', async () => {
  const fetch = answer('0.13.21')
  vi.stubGlobal('fetch', fetch)
  expect(await latestPackVersion(1000)).toBe('0.13.21')
  expect(await latestPackVersion(1000 + 5 * 3600_000)).toBe('0.13.21')
  expect(fetch).toHaveBeenCalledTimes(1)
  vi.stubGlobal('fetch', answer('0.13.22'))
  expect(await latestPackVersion(1000 + 7 * 3600_000)).toBe('0.13.22')
})

test('a failed or odd answer keeps the last known version, or claims nothing', async () => {
  vi.stubGlobal('fetch', answer(null, 403))
  expect(await latestPackVersion(0)).toBeNull()
  vi.stubGlobal('fetch', answer('nightly-build'))
  expect(await latestPackVersion(0)).toBeNull()
  localStorage.setItem(UPSTREAM_KEY, JSON.stringify({ value: '0.13.21', checkedAt: 0 }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Promise.reject(new TypeError('offline'))),
  )
  expect(await latestPackVersion(10 * 3600_000)).toBe('0.13.21')
})
