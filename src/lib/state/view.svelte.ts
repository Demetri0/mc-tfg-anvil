/** Shared shown preferences, persisted through prefs.ts and theme.ts. */
import type { HitOrder } from '../core/solver'
import { favGrouped, hitOrder, metalsMain, recentGoals, rulerLook, type RulerLook } from '../prefs'
import { applyTheme, getTheme, setTheme, THEME_KEY, type Theme } from '../theme'

export interface ViewState {
  rulerLook: RulerLook
  hitOrder: HitOrder
  metalsMain: boolean
  favGrouped: boolean
  theme: Theme
  readonly recent: readonly string[]
  addRecent(id: string): void
  dispose(): void
}

/** One reactive value, whose setter persists even if storage is unavailable. */
function setting<T extends string | boolean>(pref: { get(): T; set(value: T): void }) {
  let value = $state<T>(pref.get())
  return {
    get: () => value,
    set: (v: T) => {
      value = v
      pref.set(v)
    },
    refresh: () => {
      value = pref.get()
    },
  }
}

export function createViewState(): ViewState {
  const look = setting(rulerLook)
  const order = setting(hitOrder)
  const main = setting(metalsMain)
  const grouped = setting(favGrouped)
  const theme = setting({ get: getTheme, set: setTheme })
  let recent = $state<readonly string[]>(recentGoals.get())
  const settings: [{ readonly key: string }, { refresh(): void }][] = [
    [rulerLook, look],
    [metalsMain, main],
    [favGrouped, grouped],
  ]
  function sync(event: StorageEvent) {
    if (event.storageArea && event.storageArea !== localStorage) return
    for (const [pref, state] of settings) {
      if (event.key === null || event.key === pref.key) state.refresh()
    }
    if (event.key === null || event.key === THEME_KEY) {
      theme.refresh()
      applyTheme(theme.get())
    }
    if (event.key === null || event.key === recentGoals.key) recent = recentGoals.get()
  }
  window.addEventListener('storage', sync)
  return {
    get rulerLook() {
      return look.get()
    },
    set rulerLook(v) {
      look.set(v)
    },
    get hitOrder() {
      return order.get()
    },
    set hitOrder(v) {
      order.set(v)
    },
    get metalsMain() {
      return main.get()
    },
    set metalsMain(v) {
      main.set(v)
    },
    get favGrouped() {
      return grouped.get()
    },
    set favGrouped(v) {
      grouped.set(v)
    },
    get theme() {
      return theme.get()
    },
    set theme(v) {
      theme.set(v)
    },
    get recent() {
      return recent
    },
    addRecent(id) {
      recent = [id, ...recent.filter((x) => x !== id)].slice(0, 8)
      recentGoals.add(id)
    },
    dispose() {
      window.removeEventListener('storage', sync)
    },
  }
}
