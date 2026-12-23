/**
 * The pack's latest release from the GitHub API, read in the browser: is our newest data the pack's latest? Cached
 * for six hours under its own localStorage key, outside StoredState: the unauthenticated API allows 60 requests an
 * hour per address. No answer means null, never a guess. (The star button counts stars itself: github-buttons.)
 */
export const REPO_URL = 'https://github.com/Demetri0/mc-tfg-anvil'
export const UPSTREAM_KEY = 'mc-tfg-anvil:upstream-latest'
export const UPSTREAM_URL = 'https://api.github.com/repos/TerraFirmaGreg-Team/Modpack-Modern/releases/latest'
const TTL_MS = 6 * 60 * 60 * 1000

interface Cached<T> {
  value: T
  checkedAt: number
}

function readCache<T>(key: string, valid: (v: unknown) => v is T): Cached<T> | null {
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Cached<unknown>> | null
    return c && typeof c.checkedAt === 'number' && valid(c.value) ? (c as Cached<T>) : null
  } catch {
    return null
  }
}

/** `pick` takes the value out of the API's JSON, or returns null for an answer it does not understand. */
async function cachedFromApi<T>(
  key: string,
  url: string,
  pick: (json: unknown) => T | null,
  valid: (v: unknown) => v is T,
  now: number,
): Promise<T | null> {
  const cached = readCache(key, valid)
  if (cached && now - cached.checkedAt < TTL_MS) return cached.value
  try {
    const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } })
    const value = res.ok ? pick(await res.json()) : null
    if (value === null) return cached?.value ?? null
    try {
      localStorage.setItem(key, JSON.stringify({ value, checkedAt: now } satisfies Cached<T>))
    } catch {
      // storage blocked: ask again next time
    }
    return value
  } catch {
    return cached?.value ?? null
  }
}

const isVersion = (v: unknown): v is string => typeof v === 'string' && /^\d+(\.\d+)*$/.test(v)
/** The pack's latest release version (pre-releases excluded by GitHub), or null when it cannot be known. */
export const latestPackVersion = (now = Date.now()): Promise<string | null> =>
  cachedFromApi(
    UPSTREAM_KEY,
    UPSTREAM_URL,
    (j) => {
      const tag = (j as { tag_name?: unknown } | null)?.tag_name
      return isVersion(tag) ? tag : null
    },
    isVersion,
    now,
  )
