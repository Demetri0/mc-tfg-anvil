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
  // The shared saved default is read once; later reloads belong to this tab.
  let activeSourceId = app.sourceId
  let switching = $state(false)
  let switchingVersion = $state<string | null>(null)
  let switchError = $state.raw<{ packVersion: string } | null>(null)

  async function selectSource(id: string): Promise<void> {
    // a pick never cancels a load in progress; it waits for its result
    if (status === 'loading') return
    const s = sources.find((candidate) => candidate.id === id)
    if (!s) return
    if (status === 'error') {
      // nothing is on screen to keep: load the picked version, and remember it once it works
      activeSourceId = s.id
      await reload()
      if (error === null && source?.id === s.id) app.setSourceId(s.id === sources[0]?.id ? undefined : s.id)
      return
    }
    const gen = ++generation
    switching = true
    switchingVersion = s.packVersion
    switchError = null
    try {
      const d = await s.load()
      if (gen !== generation) return
      dataset = d
      source = s
      activeSourceId = s.id
      status = 'ready'
      app.setSourceId(s.id === sources[0]?.id ? undefined : s.id)
    } catch {
      if (gen !== generation) return
      switchError = { packVersion: s.packVersion }
    } finally {
      if (gen === generation) {
        switching = false
        switchingVersion = null
      }
    }
  }

  async function reload(): Promise<void> {
    const gen = ++generation
    status = 'loading'
    switching = false
    switchingVersion = null
    switchError = null
    error = null
    try {
      const available = await listSources()
      if (gen !== generation) return
      sources = available
      const s = sources.find((x) => x.id === activeSourceId) ?? sources[0]
      if (!s) throw new DataLoadError('http', 'no data sources')
      const d = await s.load()
      if (gen !== generation) return
      source = s
      activeSourceId = s.id
      dataset = d
      status = 'ready'
    } catch (e) {
      if (gen !== generation) return
      error = e instanceof DataLoadError ? e : new DataLoadError('parse', String(e))
      status = 'error'
    }
  }

  const atlas = $derived.by(() => {
    const icons = dataset?.icons
    const url = icons && source?.assetUrl?.(icons.atlas)
    return icons && url ? { url, cols: icons.cols, rows: icons.rows } : null
  })
  return {
    get atlas() {
      return atlas
    },
    get packVersion() {
      return dataset?.packVersion
    },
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
    get switching() {
      return switching
    },
    get switchingVersion() {
      return switchingVersion
    },
    get switchError() {
      return switchError
    },
    selectSource,
    reload,
  }
}

export type DatasetState = ReturnType<typeof createDatasetState>
