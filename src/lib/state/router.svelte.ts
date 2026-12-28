/** Tiny hash router: #/welcome is the welcome screen, every other address is the calculator. */

export type RouteName = 'welcome' | 'calculator'

const fromHash = (): RouteName =>
  typeof location !== 'undefined' && location.hash === '#/welcome' ? 'welcome' : 'calculator'

export interface Router {
  readonly name: RouteName
  navigate(name: RouteName): void
  sync(): void
}

/** history.state of the welcome entry opened from inside the app: leaving it goes back to where it was opened */
const FROM_APP = 'welcome-from-app'

/**
 * Welcome opened from the app is a step of its own, so Back closes it. Leaving welcome never adds a step: it
 * goes back to the entry it was opened from, or else becomes the calculator in place (App fills in the address).
 */
export function createRouter(): Router {
  let current = $state<RouteName>(fromHash())
  return {
    get name() {
      return current
    },
    sync() {
      current = fromHash()
    },
    navigate(name: RouteName): void {
      if (name === current && name === fromHash()) return
      if (name === 'welcome') {
        history.pushState(FROM_APP, '', '#/welcome')
        current = 'welcome'
      } else if (history.state === FROM_APP) {
        history.back()
      } else {
        if (location.hash === '#/welcome' || !location.hash) history.replaceState(history.state, '', '#/')
        current = 'calculator'
      }
    },
  }
}
