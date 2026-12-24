/** View settings the menu changes and components across the page follow, persisted through src/lib/prefs.ts. */
import { rulerLook, type RulerLook } from '../prefs'

export interface ViewState {
  rulerLook: RulerLook
}

export function createViewState(): ViewState {
  let look = $state<RulerLook>(rulerLook.get())
  return {
    get rulerLook() {
      return look
    },
    set rulerLook(v: RulerLook) {
      look = v
      rulerLook.set(v)
    },
  }
}
