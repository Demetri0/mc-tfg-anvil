/**
 * The app's persistent state: one versioned JSON document in localStorage (spec §6.5).
 * Never silently reset: an unreadable document is moved aside under a corrupt key.
 */

export const STATE_KEY = 'mc-tfg-anvil:v1:state'
export const CORRUPT_PREFIX = 'mc-tfg-anvil:v1:corrupt:'

export interface SeedEntry {
  id: string
  name: string
  /** The seed exactly as typed; the 64-bit value is derived from it with parseSeed. */
  input: string
  createdAt: string
}

export interface UiState {
  group?: string
  metal?: string
  /** "family:<key>" (an item, looked up in the open metal) | "recipe:<id>" | "custom" */
  selected?: string
  custom?: { id: string; rules: string[] }
}

export interface StoredState {
  version: 2
  favourites: string[]
  seeds: SeedEntry[]
  activeSeedId: string | null
  sourceId?: string
  ui?: UiState
}

export const emptyState = (): StoredState => ({ version: 2, favourites: [], seeds: [], activeSeedId: null })

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)
const isSeed = (x: unknown): x is SeedEntry =>
  isObj(x) &&
  typeof x.id === 'string' &&
  typeof x.name === 'string' &&
  typeof x.input === 'string' &&
  typeof x.createdAt === 'string'

const isStrings = (x: unknown): x is string[] => Array.isArray(x) && x.every((r) => typeof r === 'string')

/** Keep only well-formed ui fields, so a bad document can never break every load. */
function sanitizeUi(raw: Record<string, unknown>): UiState {
  const ui: UiState = {}
  for (const k of ['group', 'metal', 'selected'] as const) if (typeof raw[k] === 'string') ui[k] = raw[k]
  const c = raw.custom
  if (isObj(c) && typeof c.id === 'string' && isStrings(c.rules))
    ui.custom = { id: c.id, rules: [...c.rules] }
  return ui
}

/** Upgrade a stored document to the current version; null when it is not a supported document. */
export function migrate(raw: unknown): StoredState | null {
  if (!isObj(raw) || (raw.version !== 1 && raw.version !== 2) || !Array.isArray(raw.seeds)) return null
  const seeds = raw.seeds
    .filter(isSeed)
    .map(({ id, name, input, createdAt }) => ({ id, name, input, createdAt }))
  const active = typeof raw.activeSeedId === 'string' && seeds.some((s) => s.id === raw.activeSeedId)
  const s: StoredState = {
    version: 2,
    favourites:
      raw.version === 2 && Array.isArray(raw.favourites)
        ? [...new Set(raw.favourites.filter((id): id is string => typeof id === 'string'))]
        : [],
    seeds,
    activeSeedId: active ? (raw.activeSeedId as string) : (seeds[0]?.id ?? null),
  }
  if (typeof raw.sourceId === 'string') s.sourceId = raw.sourceId
  if (isObj(raw.ui)) s.ui = sanitizeUi(raw.ui)
  return s
}

/** A document written by a newer build of the app: never touch it. */
const isNewer = (raw: unknown): boolean => isObj(raw) && typeof raw.version === 'number' && raw.version > 2

/** JSON with sorted keys, to compare documents regardless of key order. */
const stable = (x: unknown): string =>
  JSON.stringify(x, (_k, v: unknown) =>
    isObj(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v,
  )

/** Did migrate drop anything the user had (seed entries or ui fields)? */
function lossy(raw: Record<string, unknown>, s: StoredState): boolean {
  if (Array.isArray(raw.seeds) && raw.seeds.length !== s.seeds.length) return true
  return isObj(raw.ui) && stable(raw.ui) !== stable(s.ui)
}

function storage(): Storage | null {
  try {
    const s = window.localStorage
    s.getItem(STATE_KEY)
    return s
  } catch {
    return null
  }
}

function backup(s: Storage, text: string): void {
  try {
    s.setItem(CORRUPT_PREFIX + new Date().toISOString(), text)
  } catch {
    // quota: nothing more we can do
  }
}

export interface Loaded {
  state: StoredState
  /** false: changes stay in memory (storage blocked, or a newer build owns the document) */
  persistent: boolean
  /** the stored document belongs to a newer build of the app */
  newer: boolean
}

export function loadState(): Loaded {
  const s = storage()
  if (!s) return { state: emptyState(), persistent: false, newer: false }
  const text = s.getItem(STATE_KEY)
  if (text === null) return { state: emptyState(), persistent: true, newer: false }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    raw = undefined
  }
  if (isNewer(raw)) return { state: emptyState(), persistent: false, newer: true }
  const state = migrate(raw)
  if (!state) {
    backup(s, text)
    try {
      s.removeItem(STATE_KEY)
    } catch {
      // keep the original in place if it can't be removed
    }
    return { state: emptyState(), persistent: true, newer: false }
  }
  if (lossy(raw as Record<string, unknown>, state)) backup(s, text)
  return { state, persistent: true, newer: false }
}

/** The stored document as it is now, for a running tab. Never writes: backups belong to the start (loadState). */
export interface Read {
  /** null: no document, or one this build cannot read */
  state: StoredState | null
  /** the stored document's own version (1 for a document written by an older build) */
  version: number
  /** the stored document belongs to a newer build of the app */
  newer: boolean
}
export function readState(): Read {
  const text = storage()?.getItem(STATE_KEY) ?? null
  if (text === null) return { state: null, version: 0, newer: false }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    raw = undefined
  }
  if (isNewer(raw)) return { state: null, version: 0, newer: true }
  const state = migrate(raw)
  return { state, version: state ? ((raw as { version: number }).version ?? 0) : 0, newer: false }
}

/**
 * This tab's document after another tab stored `incoming`: the shared library (seeds, favourites, the pack
 * default) comes from the store; this tab's own view (ui, active seed while it exists) stays. A document from a
 * build older than version 2 cannot carry favourites, so this tab's are kept.
 */
export function mergeIncoming(current: StoredState, incoming: StoredState, rawVersion: number): StoredState {
  const keepActive = incoming.seeds.some((s) => s.id === current.activeSeedId)
  const merged: StoredState = {
    version: 2,
    favourites: rawVersion < 2 ? [...current.favourites] : incoming.favourites,
    seeds: incoming.seeds,
    activeSeedId: keepActive ? current.activeSeedId : incoming.activeSeedId,
  }
  if (incoming.sourceId !== undefined) merged.sourceId = incoming.sourceId
  if (current.ui) merged.ui = current.ui
  return merged
}

export function saveState(state: StoredState): boolean {
  const s = storage()
  if (!s) return false
  try {
    s.setItem(STATE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
