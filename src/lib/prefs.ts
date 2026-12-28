/** Small view preferences, each under its own localStorage key, outside the versioned app document (StoredState). */
import { HIT_ORDERS, type HitOrder } from './core/solver'

export interface BoolPref {
  readonly key: string
  get(): boolean
  /** Storage blocked: ViewState keeps the choice in tab memory until reload. */
  set(on: boolean): void
}

function boolPref(key: string, fallback: boolean): BoolPref {
  return {
    key,
    get() {
      try {
        const v = localStorage.getItem(key)
        return v === null ? fallback : v !== 'false'
      } catch {
        return fallback
      }
    },
    set(on) {
      try {
        localStorage.setItem(key, String(on))
      } catch {
        // storage blocked
      }
    },
  }
}

/** The Favourites page groups its items by metal */
export const favGrouped = boolPref('mc-tfg-anvil:fav-grouped', true)
/** The metal menu lists the main metals only (Main), not All */
export const metalsMain = boolPref('mc-tfg-anvil:metals-main', true)

const RECENT_KEY = 'mc-tfg-anvil:recent'
const RECENT_MAX = 8

/** Goal ids opened most recently, newest first: search shows them on an empty field */
export const recentGoals = {
  key: RECENT_KEY,
  get(): string[] {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX) : []
    } catch {
      return []
    }
  },
  /** Storage blocked: ViewState keeps Recent in tab memory until reload. */
  add(id: string): void {
    try {
      const ids = [id, ...this.get().filter((x) => x !== id)].slice(0, RECENT_MAX)
      localStorage.setItem(RECENT_KEY, JSON.stringify(ids))
    } catch {
      // storage blocked
    }
  },
}

export interface ChoicePref<T extends string> {
  readonly key: string
  get(): T
  /** Storage blocked: the choice lasts until the page reloads. */
  set(value: T): void
}

function choicePref<T extends string>(key: string, values: readonly T[], fallback: T): ChoicePref<T> {
  return {
    key,
    get() {
      try {
        const v = localStorage.getItem(key)
        return values.find((x) => x === v) ?? fallback
      } catch {
        return fallback
      }
    },
    set(value) {
      try {
        localStorage.setItem(key, value)
      } catch {
        // storage blocked
      }
    },
  }
}

export const RULER_LOOKS = ['standard', 'simple'] as const
export type RulerLook = (typeof RULER_LOOKS)[number]

/** How a forging's work bar is drawn (the menu's setting) */
export const rulerLook = choicePref<RulerLook>('mc-tfg-anvil:ruler', RULER_LOOKS, 'standard')
/** The order of hits in a plan (the menu's setting): long runs of equal hits, or pairs */
export const hitOrder = choicePref<HitOrder>('mc-tfg-anvil:order', HIT_ORDERS, 'runs')
