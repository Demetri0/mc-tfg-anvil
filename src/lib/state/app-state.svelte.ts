/** Seed library and UI state as Svelte 5 runes over the persistent document of storage.ts. */
import { parseSeed } from '../core/seed'
import {
  STATE_KEY,
  loadState,
  mergeIncoming,
  readState,
  saveState,
  type SeedEntry,
  type StoredState,
  type UiState,
} from './storage'

const nowIso = (): string => new Date(Date.now()).toISOString()

export interface CurrentSeed {
  /** the seed as typed (library) or as given in the link */
  input: string
  value: bigint
  /** the library entry with the same value, if any */
  entry: SeedEntry | null
  fromLink: boolean
}

export interface ChainState {
  quantity: number
  via: string[]
}

export type AddSeedResult = { ok: true; id: string; duplicateOf?: string } | { ok: false; reason: 'invalid' }

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export function createAppState() {
  let unavailable = $state<string | null>(null)
  let chain = $state<ChainState>({ quantity: 1, via: [] })
  const loaded = loadState()
  let doc = $state<StoredState>(loaded.state)
  let persistent = $state(loaded.persistent)
  let newerVersion = $state(loaded.newer)

  const save = () => {
    if (newerVersion) return // a newer build owns the stored document: never overwrite it
    if (!saveState($state.snapshot(doc) as StoredState)) persistent = false
  }

  /**
   * Take what other tabs stored: their seed library, favourites and pack default, while this tab keeps its own
   * recipe, metal and active seed, so a pick or a shared link opened in another tab never swaps this card
   * mid-hammering. Every change re-reads first, because a storage event can be missed (a tab frozen in the
   * back/forward cache) or arrive after this tab's own write; writing the whole in-memory copy back would then
   * drop another tab's seeds. Returns false when no readable document is stored.
   */
  const sync = (): boolean => {
    // a tab that cannot save holds changes only in memory: taking the stored library would drop them
    if (newerVersion || !persistent) return true
    const read = readState()
    if (read.newer) {
      newerVersion = true
      persistent = false
      return true
    }
    if (!read.state) return false
    doc = mergeIncoming($state.snapshot(doc) as StoredState, read.state, read.version)
    return true
  }
  /** Another tab changed the stored document. A removed or unreadable one is replaced by this tab's copy. */
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STATE_KEY && e.key !== null) return
    if (!sync() && persistent) save()
  }
  const onPageShow = (e: PageTransitionEvent) => {
    if (e.persisted) sync()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onPageShow)
  }

  const activeSeed = $derived(doc.seeds.find((s) => s.id === doc.activeSeedId) ?? null)
  const activeSeedValue = $derived(activeSeed ? (parseSeed(activeSeed.input)?.value ?? null) : null)

  /** A seed from the address that the library does not have: used for viewing only, never saved (until the user saves it). */
  let linkSeed = $state<string | null>(null)
  /** The seed in effect: the link's seed when there is one, otherwise the library's active seed. */
  const seed = $derived.by((): CurrentSeed | null => {
    if (linkSeed !== null) {
      const value = parseSeed(linkSeed)?.value
      if (value === undefined) return null
      const entry = doc.seeds.find((s) => parseSeed(s.input)?.value === value) ?? null
      return { input: linkSeed, value, entry, fromLink: true }
    }
    return activeSeed && activeSeedValue !== null
      ? { input: activeSeed.input, value: activeSeedValue, entry: activeSeed, fromLink: false }
      : null
  })

  function addSeed(input: string, name = ''): AddSeedResult {
    const parsed = parseSeed(input)
    if (!parsed) return { ok: false, reason: 'invalid' }
    sync()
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
  }

  function setActiveSeed(id: string) {
    sync()
    if (!doc.seeds.some((s) => s.id === id)) return
    linkSeed = null // choosing from the library replaces a link's seed
    if (doc.activeSeedId === id) return
    doc.activeSeedId = id
    save()
  }

  return {
    /** Stop following other tabs; the App calls it when it is destroyed, so an old state never keeps changing. */
    dispose() {
      if (typeof window === 'undefined') return
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', onPageShow)
    },
    get unavailable(): string | null {
      return unavailable
    },
    set unavailable(id: string | null) {
      unavailable = id
    },
    get chain(): ChainState {
      return chain
    },
    setChain(patch: Partial<ChainState>) {
      const quantity = patch.quantity ?? chain.quantity
      chain = {
        quantity: Number.isInteger(quantity) && quantity >= 1 && quantity <= 999 ? quantity : 1,
        via: [...(patch.via ?? chain.via)],
      }
    },
    get favourites(): readonly string[] {
      return doc.favourites
    },
    isFavourite(id: string): boolean {
      return doc.favourites.includes(id)
    },
    toggleFavourite(id: string): void {
      sync()
      doc.favourites = doc.favourites.includes(id)
        ? doc.favourites.filter((goal) => goal !== id)
        : [id, ...doc.favourites]
      save()
    },
    get seeds(): readonly SeedEntry[] {
      return doc.seeds
    },
    get activeSeed(): SeedEntry | null {
      return activeSeed
    },
    get activeSeedValue(): bigint | null {
      return activeSeedValue
    },
    get seed(): CurrentSeed | null {
      return seed
    },
    /**
     * The seed from the address. One the library has (by value) becomes the active library seed; any other valid
     * seed is shown as temporary, never saved until the user saves it. An invalid one changes nothing.
     */
    openSeed(input: string) {
      const value = parseSeed(input)?.value
      if (value === undefined) return
      const same = (s: SeedEntry) => parseSeed(s.input)?.value === value
      const entry = activeSeed && same(activeSeed) ? activeSeed : doc.seeds.find(same)
      if (entry) setActiveSeed(entry.id)
      else linkSeed = input.trim()
    },
    /** Keep the link's seed: add it to the library (or reuse an equal one) and make it active. */
    saveLinkSeed() {
      if (linkSeed === null) return
      sync()
      const existing = seed?.entry
      if (existing) doc.activeSeedId = existing.id
      else {
        const r = addSeed(linkSeed)
        if (r.ok) doc.activeSeedId = r.id
      }
      linkSeed = null
      save()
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

    addSeed,
    renameSeed(id: string, name: string) {
      sync()
      const s = doc.seeds.find((x) => x.id === id)
      if (!s) return
      s.name = name.trim()
      save()
    },
    deleteSeed(id: string) {
      sync()
      const i = doc.seeds.findIndex((x) => x.id === id)
      if (i < 0) return
      doc.seeds.splice(i, 1)
      if (doc.activeSeedId === id) doc.activeSeedId = doc.seeds[Math.min(i, doc.seeds.length - 1)]?.id ?? null
      save()
    },
    setActiveSeed,
    setUi(patch: Partial<UiState>) {
      sync()
      unavailable = null
      if (
        ('selected' in patch && patch.selected !== doc.ui?.selected) ||
        ('custom' in patch && patch.custom?.id !== doc.ui?.custom?.id)
      ) {
        chain = { quantity: 1, via: [] }
      }
      doc.ui = { ...doc.ui, ...patch }
      save()
    },
    /** The data source to load; undefined follows the newest one, so a new pack version is picked up by itself. */
    setSourceId(id: string | undefined) {
      sync()
      if (id === undefined) delete doc.sourceId
      else doc.sourceId = id
      save()
    },
  }
}

export type AppState = ReturnType<typeof createAppState>
