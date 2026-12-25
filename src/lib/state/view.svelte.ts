/** View settings the menu changes and components across the page follow, persisted through src/lib/prefs.ts. */
import type { HitOrder } from '../core/solver'
import { hitOrder, rulerLook, type ChoicePref, type RulerLook } from '../prefs'

export interface ViewState {
  /** how a forging's work bar is drawn */
  rulerLook: RulerLook
  /** the order of hits the solver prefers among the shortest plans */
  hitOrder: HitOrder
}

/** One setting: reactive here, persisted through its pref. */
function setting<T extends string>(pref: ChoicePref<T>) {
  let value = $state<T>(pref.get())
  return {
    get: () => value,
    set: (v: T) => {
      value = v
      pref.set(v)
    },
  }
}

export function createViewState(): ViewState {
  const look = setting(rulerLook)
  const order = setting(hitOrder)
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
  }
}
