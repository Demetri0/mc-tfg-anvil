/** The app-wide state instances. Components import these; tests reset modules to get fresh ones. */
import { createAppState } from './app-state.svelte'
import { createDatasetState } from './dataset.svelte'

export const appState = createAppState()
export const datasetState = createDatasetState(appState)
