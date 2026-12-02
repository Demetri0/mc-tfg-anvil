/** Loads the selected DataSource asynchronously and exposes loading / ready / error states. */
import { listSources } from '../data/registry'
import type { Dataset } from '../data/schema'
import { DataLoadError, type DataSource } from '../data/source'
import type { AppState } from './app-state.svelte'

export type DatasetStatus = 'loading' | 'ready' | 'error'

export function createDatasetState(app: AppState) {
  let status = $state<DatasetStatus>('loading')
  let dataset = $state.raw<Dataset | null>(null)
  let error = $state.raw<DataLoadError | null>(null)
  let source = $state.raw<DataSource | null>(null)
  let sources = $state.raw<DataSource[]>([])
  let generation = 0

  async function reload(): Promise<void> {
    const gen = ++generation
    status = 'loading'
    error = null
    try {
      sources = await listSources()
      const s = sources.find((x) => x.id === app.sourceId) ?? sources[0]
      if (!s) throw new DataLoadError('http', 'no data sources')
      source = s
      const d = await s.load()
      if (gen !== generation) return
      dataset = d
      status = 'ready'
    } catch (e) {
      if (gen !== generation) return
      error = e instanceof DataLoadError ? e : new DataLoadError('parse', String(e))
      status = 'error'
    }
  }

  return {
    get status() {
      return status
    },
    get dataset() {
      return dataset
    },
    get error() {
      return error
    },
    get source() {
      return source
    },
    get sources() {
      return sources
    },
    reload,
  }
}

export type DatasetState = ReturnType<typeof createDatasetState>
