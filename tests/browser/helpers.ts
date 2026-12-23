/** Rendering helpers for the browser suite: every render gets fresh app state, read from fresh storage. */
import type { Component } from 'svelte'
import { render } from 'vitest-browser-svelte'
import App from '../../src/App.svelte'
import type { Dataset } from '../../src/lib/data/schema'
import { STATE_KEY, emptyState } from '../../src/lib/state/storage'
import { STORES_KEY, createStores, type Stores } from '../../src/lib/state/stores.svelte'
import { minimalDataset } from '../fixtures/datasets'

export interface Setup {
  /** Keep existing storage to simulate a reload. */
  keepStorage?: boolean
  /** seeds in the library; the first is active */
  seeds?: { input: string; name?: string }[]
  /** the dataset the app loads (default: the minimal fixture) */
  dataset?: Dataset
  /** replaces fetch altogether (to fail or delay loading) */
  fetch?: typeof fetch
  /** the address hash when the app starts */
  hash?: string
  locale?: 'en' | 'ru'
  /** extra stored state, merged over the defaults */
  stored?: Record<string, unknown>
}

/** Storage, data and address as given, then fresh state read from them. */
export function prepare(opts: Setup = {}): Stores {
  if (!opts.keepStorage) localStorage.clear()
  if (!opts.keepStorage || opts.locale) localStorage.setItem('PARAGLIDE_LOCALE', opts.locale ?? 'en')
  if (opts.seeds?.length || opts.stored) {
    const s = { ...emptyState(), ...opts.stored }
    if (opts.seeds?.length) {
      s.seeds = opts.seeds.map((x, i) => ({
        id: `s${i}`,
        name: x.name ?? '',
        input: x.input,
        createdAt: 'x',
      }))
      s.activeSeedId = 's0'
    }
    localStorage.setItem(STATE_KEY, JSON.stringify(s))
  }
  const data = opts.dataset ?? minimalDataset()
  vi.stubGlobal('fetch', opts.fetch ?? vi.fn(async () => new Response(JSON.stringify(data))))
  // set the hash without a stale App seeing it, then tell the router
  history.replaceState(null, '', location.pathname + location.search + (opts.hash ?? ''))
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  return createStores()
}

/** The whole app, with its state handed in so the test can look at it. */
export async function renderApp(opts: Setup = {}) {
  const stores = prepare(opts)
  const screen = await render(App, { props: { stores } })
  return { ...screen, stores }
}

/** One component, with app state in its context as App would provide it. */
export async function renderWith<P extends Record<string, unknown>>(
  C: Component<P>,
  props: P,
  opts: Setup = {},
) {
  const stores = prepare(opts)
  const screen = await render(C, {
    props,
    context: new Map<unknown, unknown>([[STORES_KEY, stores]]),
  } as never)
  return { ...screen, stores }
}

/**
 * Counts new history entries from now on: pushState calls plus hash navigations (each fires hashchange; replaceState
 * fires nothing). history.length cannot be used: Chromium caps it at 50, and test files share one window.
 */
export function countHistoryEntries(): () => number {
  const push = vi.spyOn(history, 'pushState')
  let hashes = 0
  const onHash = () => hashes++
  window.addEventListener('hashchange', onHash)
  onTestFinished(() => window.removeEventListener('hashchange', onHash))
  return () => push.mock.calls.length + hashes
}
