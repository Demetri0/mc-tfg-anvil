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
  /** "recipe:<id>" | "custom" */
  selected?: string
  custom?: { id: string; rules: string[] }
}

export interface StoredState {
  version: 1
  seeds: SeedEntry[]
  activeSeedId: string | null
  sourceId?: string
  ui?: UiState
}

export const emptyState = (): StoredState => ({ version: 1, seeds: [], activeSeedId: null })

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)
const isSeed = (x: unknown): x is SeedEntry =>
  isObj(x) &&
  typeof x.id === 'string' &&
  typeof x.name === 'string' &&
  typeof x.input === 'string' &&
  typeof x.createdAt === 'string'

/** Upgrade a stored document to the current version; null when it is not a document we understand. */
export function migrate(raw: unknown): StoredState | null {
  if (!isObj(raw) || raw.version !== 1 || !Array.isArray(raw.seeds)) return null
  const seeds = raw.seeds
    .filter(isSeed)
    .map(({ id, name, input, createdAt }) => ({ id, name, input, createdAt }))
  const active = typeof raw.activeSeedId === 'string' && seeds.some((s) => s.id === raw.activeSeedId)
  const s: StoredState = {
    version: 1,
    seeds,
    activeSeedId: active ? (raw.activeSeedId as string) : (seeds[0]?.id ?? null),
  }
  if (typeof raw.sourceId === 'string') s.sourceId = raw.sourceId
  if (isObj(raw.ui)) s.ui = raw.ui as UiState
  return s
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

export function loadState(): { state: StoredState; persistent: boolean } {
  const s = storage()
  if (!s) return { state: emptyState(), persistent: false }
  const text = s.getItem(STATE_KEY)
  if (text === null) return { state: emptyState(), persistent: true }
  let state: StoredState | null = null
  try {
    state = migrate(JSON.parse(text))
  } catch {
    state = null
  }
  if (!state) {
    try {
      s.setItem(CORRUPT_PREFIX + new Date().toISOString(), text)
      s.removeItem(STATE_KEY)
    } catch {
      // keep the original in place if it can't be moved
    }
    return { state: emptyState(), persistent: true }
  }
  return { state, persistent: true }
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
