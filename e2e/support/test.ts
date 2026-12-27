/** The e2e test object: every test routes GitHub and fails on a request to any other site. */
import { test as base, expect, type BrowserContext } from '@playwright/test'
import { UPSTREAM_URL } from '../../src/lib/github.ts'

export const STAR_API = 'https://api.github.com/repos/Demetri0/mc-tfg-anvil'

/**
 * Routes a context. Playwright tries the route registered last first, so the catch-all goes in first and the two
 * GitHub answers after it. Returns the requests the catch-all aborted.
 */
export async function routeE2e(context: BrowserContext, upstream: string | null): Promise<string[]> {
  const stray: string[] = []
  await context.route(
    (url) => url.hostname !== 'localhost',
    (route) => {
      stray.push(route.request().url())
      return route.abort()
    },
  )
  await context.route(STAR_API, (route) =>
    route.fulfill({ json: { stargazers_count: 7, html_url: 'https://github.com/Demetri0/mc-tfg-anvil' } }),
  )
  await context.route(UPSTREAM_URL, (route) =>
    upstream ? route.fulfill({ json: { tag_name: upstream } }) : route.fulfill({ status: 403, json: {} }),
  )
  return stray
}

/** The UI language, written once per tab so a reload keeps what the app saved. */
export async function setLocale(context: BrowserContext, locale: 'en' | 'ru'): Promise<void> {
  await context.addInitScript((l) => {
    if (sessionStorage.getItem('e2e:locale')) return
    sessionStorage.setItem('e2e:locale', '1')
    localStorage.setItem('PARAGLIDE_LOCALE', l)
  }, locale)
}

export const test = base.extend<{ appLocale: 'en' | 'ru'; upstream: string | null; network: string[] }>({
  appLocale: ['en', { option: true }],
  upstream: [null, { option: true }],
  network: [
    async ({ context, appLocale, upstream }, use) => {
      const stray = await routeE2e(context, upstream)
      await setLocale(context, appLocale)
      await use(stray)
      expect(stray, 'requests to other sites').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }
