/** Ways into the built app for e2e tests. */
import { readFileSync } from 'node:fs'
import type { Browser, Page, TestInfo } from '@playwright/test'
import { STATE_KEY, emptyState, type StoredState } from '../../src/lib/state/storage.ts'
import { msg } from './messages.ts'
import { expect, routeE2e, setLocale } from './test.ts'

/** A library with one seed ("1") stored before the app starts, written once per tab. */
export async function asReturningUser(page: Page, state: Partial<StoredState> = {}): Promise<void> {
  const doc: StoredState = {
    ...emptyState(),
    seeds: [{ id: 'a', name: '', input: '1', createdAt: '2026-01-01T00:00:00.000Z' }],
    activeSeedId: 'a',
    ...state,
  }
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('e2e:state')) return
      sessionStorage.setItem('e2e:state', '1')
      localStorage.setItem(key!, value!)
    },
    [STATE_KEY, JSON.stringify(doc)],
  )
}

/** A second browser with nothing stored, with the test project's device and base URL and routed like the test's
 *  own; close() fails on a stray request. */
export async function openFresh(browser: Browser, info: TestInfo, locale: 'en' | 'ru' = 'en') {
  const { baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use
  const context = await browser.newContext({
    baseURL,
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  })
  const stray = await routeE2e(context, null)
  await setLocale(context, locale)
  const page = await context.newPage()
  return {
    page,
    async close() {
      await context.close()
      expect(stray, 'requests to other sites from the fresh browser').toEqual([])
    },
  }
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0)
}

/** The target the game gives `recipeId` for `seed` (tests/fixtures/targets, from the Java oracle). */
export function gameTarget(seed: string, recipeId: string): number {
  const text = readFileSync(`tests/fixtures/targets/seed_${seed}.txt`, 'utf8')
  const line = text.split('\n').find((l) => l.split(' ')[0] === recipeId)
  if (!line) throw new Error(`no target for ${recipeId} in seed_${seed}.txt`)
  return Number(line.split(' ')[1])
}

/**
 * The metal list: on a phone the picker's metal button opens it as a dialog (after "Change recipe" on a recipe
 * page), on a desktop it is the left column. `current` is the name of the metal or page open now.
 */
export async function openMetals(page: Page, project: string, current: string, locale: 'en' | 'ru' = 'en') {
  if (project !== 'phone') return page.getByRole('navigation', { name: msg('nav_metals', {}, locale) })
  const change = page.getByRole('button', { name: msg('picker_change', {}, locale) })
  const metal = page.getByRole('button', { name: new RegExp(`^${current}`) })
  // wait until the page is drawn, so the check below sees the page as it is
  await expect(change.or(metal).first()).toBeVisible()
  if (await change.isVisible()) await change.click()
  await metal.click()
  return page.getByRole('dialog', { name: msg('nav_metals', {}, locale) })
}
