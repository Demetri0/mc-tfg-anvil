/** Rendering helpers for the browser suite: every render gets fresh app state, read from fresh storage. */
import type { Component } from 'svelte'
import { render, type RenderResult } from 'vitest-browser-svelte'
import App from '../../../src/App.svelte'
import type { Dataset } from '../../../src/lib/data/schema'
import { STATE_KEY, emptyState, type StoredState } from '../../../src/lib/state/storage'
import { STORES_KEY, createStores, type Stores } from '../../../src/lib/state/stores.svelte'
import { routeNetwork, type NetworkLog, type NetworkRoutes } from './network'

export interface SetupBase {
  /** keep existing storage to simulate a reload */
  keepStorage?: boolean
  /** seeds in the library; the first is active */
  seeds?: { input: string; name?: string }[]
  /** the address hash when the app starts */
  hash?: string
  locale?: 'en' | 'ru'
  /** stored state merged over emptyState() */
  stored?: Partial<StoredState>
}
export interface Setup extends SetupBase {
  /** the dataset every version's address answers with (default minimalDataset()); ignored when `network` is given */
  dataset?: Dataset
  /** every route of the network, for tests about loading, versions and the pack release */
  network?: NetworkRoutes
}
export type AppScreen = RenderResult<typeof App> & { stores: Stores; network: NetworkLog }
export type ComponentScreen = RenderResult<Component> & { stores: Stores; network: NetworkLog }

/** Storage, data and address as given, then fresh state read from them. */
export function prepare(opts: Setup = {}): { stores: Stores; network: NetworkLog } {
  if (!opts.keepStorage) localStorage.clear()
  if (!opts.keepStorage || opts.locale) localStorage.setItem('PARAGLIDE_LOCALE', opts.locale ?? 'en')
  if (opts.seeds?.length || opts.stored) {
    const s = { ...emptyState(), ...opts.stored }
    if (opts.seeds?.length) {
      s.seeds = opts.seeds.map((x, i) => ({
        id: `s${i}`,
        name: x.name ?? '',
        input: x.input,
        createdAt: '2026-01-01T00:00:00.000Z',
      }))
      s.activeSeedId = 's0'
    }
    localStorage.setItem(STATE_KEY, JSON.stringify(s))
  }
  const network = routeNetwork(opts.network ?? { dataset: opts.dataset })
  // set the hash without a stale App seeing it, then tell the router
  history.replaceState(null, '', location.pathname + location.search + (opts.hash ?? ''))
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  const stores = createStores()
  onTestFinished(() => {
    stores.appState.dispose()
    stores.view.dispose()
  })
  return { stores, network }
}

let last: AppScreen | undefined

/** The whole app, with its state handed in so the test can look at it. */
export async function renderApp(opts: Setup = {}): Promise<AppScreen> {
  const { stores, network } = prepare(opts)
  const screen = await render(App, { props: { stores } })
  last = { ...screen, stores, network }
  return last
}

/** A reload: unmounts the last App and renders it again from what it stored. */
export async function reopenApp(opts: Omit<Setup, 'keepStorage'> = {}): Promise<AppScreen> {
  await last?.unmount()
  return renderApp({ ...opts, keepStorage: true })
}

/** One component, with app state in its context as App would provide it. */
export async function renderWith<P extends Record<string, unknown>>(
  C: Component<P>,
  props: P,
  opts: Setup = {},
): Promise<ComponentScreen> {
  // Components with a dataset prop and Nav must read the same loaded fixture, as they do in App.
  const componentDataset = props.dataset as Dataset | undefined
  const { stores, network } = prepare({ ...opts, dataset: opts.dataset ?? componentDataset })
  if (componentDataset) await stores.datasetState.reload()
  const screen = await render(C, {
    props,
    context: new Map<unknown, unknown>([[STORES_KEY, stores]]),
  } as never)
  return { ...(screen as unknown as RenderResult<Component>), stores, network }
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
