/**
 * The app's state: App creates it and hands it down through Svelte context, so every App (and every test) gets
 * its own. Components read it with `useStores()`; a test can pass its own to App (`stores` prop) or put it in a
 * component's context under STORES_KEY.
 */
import { createRouter, type Router } from './router.svelte'
import { createNav, type Nav } from './nav.svelte'
import { getContext, setContext } from 'svelte'
import { createAppState, type AppState } from './app-state.svelte'
import { createDatasetState, type DatasetState } from './dataset.svelte'
import { createViewState, type ViewState } from './view.svelte'

export interface Stores {
  appState: AppState
  datasetState: DatasetState
  nav: Nav
  view: ViewState
  router: Router
}

export const STORES_KEY = Symbol('stores')

/** Fresh state, read from localStorage. */
export function createStores(): Stores {
  const appState = createAppState()
  const datasetState = createDatasetState(appState)
  // P7 (spec 5.9/B9) wires ViewState.addRecent and removes Calculator's recent effect.
  const deferredRecentWriter = { addRecent(_id: string) {} }
  return {
    appState,
    datasetState,
    router: createRouter(),
    view: createViewState(),
    nav: createNav(appState, datasetState, deferredRecentWriter),
  }
}

/** Make the state available to the calling component's children. Call during component init. */
export function provideStores(stores: Stores): Stores {
  setContext(STORES_KEY, stores)
  return stores
}

/** The state of the App this component is in. Call during component init. */
export function useStores(): Stores {
  const stores = getContext<Stores | undefined>(STORES_KEY)
  if (!stores) throw new Error('useStores() outside an App: no stores in context')
  return stores
}
