/** Small view preferences, each under its own localStorage key, outside the versioned app document (StoredState). */

export interface BoolPref {
  readonly key: string
  get(): boolean
  /** Storage blocked: the choice is kept only by the component that made it. */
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
