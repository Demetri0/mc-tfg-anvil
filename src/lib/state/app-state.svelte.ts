/** Seed library and UI state as Svelte 5 runes over the persistent document of storage.ts. */
import { parseSeed } from '../core/seed'
import { STATE_KEY, loadState, saveState, type SeedEntry, type StoredState, type UiState } from './storage'

const nowIso = (): string => new Date(Date.now()).toISOString()

export type AddSeedResult = { ok: true; id: string; duplicateOf?: string } | { ok: false; reason: 'invalid' }

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export function createAppState() {
  const loaded = loadState()
  let doc = $state<StoredState>(loaded.state)
  let persistent = $state(loaded.persistent)
  let newerVersion = $state(loaded.newer)

  const save = () => {
    if (newerVersion) return // a newer build owns the stored document: never overwrite it
    if (!saveState($state.snapshot(doc) as StoredState)) persistent = false
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== STATE_KEY) return
      const next = loadState()
      if (next.newer) {
        newerVersion = true
        persistent = false
      } else if (next.persistent && !newerVersion) {
        // Take the other tab's seed library, but keep this tab's own recipe, metal and active seed, so
        // a pick or a shared link opened in another tab never swaps this card mid-hammering.
        const keepActive = next.state.seeds.some((s) => s.id === doc.activeSeedId)
        const { ui, ...rest } = next.state // eslint: rest sibling, `ui` deliberately dropped
        doc = {
          ...rest,
          activeSeedId: keepActive ? doc.activeSeedId : next.state.activeSeedId,
          ...(doc.ui ? { ui: doc.ui } : {}),
        }
      }
    })
  }

  const activeSeed = $derived(doc.seeds.find((s) => s.id === doc.activeSeedId) ?? null)
  const activeSeedValue = $derived(activeSeed ? (parseSeed(activeSeed.input)?.value ?? null) : null)

  return {
    get seeds(): readonly SeedEntry[] {
      return doc.seeds
    },
    get activeSeed(): SeedEntry | null {
      return activeSeed
    },
    get activeSeedValue(): bigint | null {
      return activeSeedValue
    },
    get persistent(): boolean {
      return persistent
    },
    get newerVersion(): boolean {
      return newerVersion
    },
    get ui(): UiState {
      return doc.ui ?? {}
    },
    get sourceId(): string | undefined {
      return doc.sourceId
    },

    addSeed(input: string, name = ''): AddSeedResult {
      const parsed = parseSeed(input)
      if (!parsed) return { ok: false, reason: 'invalid' }
      const dup = doc.seeds.find((s) => parseSeed(s.input)?.value === parsed.value)
      const entry: SeedEntry = {
        id: newId(),
        name: name.trim(),
        input: input.trim(),
        createdAt: nowIso(),
      }
      doc.seeds.push(entry)
      if (!doc.activeSeedId) doc.activeSeedId = entry.id
      save()
      return dup ? { ok: true, id: entry.id, duplicateOf: dup.id } : { ok: true, id: entry.id }
    },
    renameSeed(id: string, name: string) {
      const s = doc.seeds.find((x) => x.id === id)
      if (!s) return
      s.name = name.trim()
      save()
    },
    deleteSeed(id: string) {
      const i = doc.seeds.findIndex((x) => x.id === id)
      if (i < 0) return
      doc.seeds.splice(i, 1)
      if (doc.activeSeedId === id) doc.activeSeedId = doc.seeds[Math.min(i, doc.seeds.length - 1)]?.id ?? null
      save()
    },
    setActiveSeed(id: string) {
      if (!doc.seeds.some((s) => s.id === id)) return
      doc.activeSeedId = id
      save()
    },
    setUi(patch: Partial<UiState>) {
      doc.ui = { ...doc.ui, ...patch }
      save()
    },
    setSourceId(id: string) {
      doc.sourceId = id
      save()
    },
  }
}

export type AppState = ReturnType<typeof createAppState>
