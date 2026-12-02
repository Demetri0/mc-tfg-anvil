/** Tiny hash router: #/ = calculator, #/welcome = welcome/about. GitHub Pages needs no server fallback. */

export type RouteName = 'welcome' | 'calculator'

const fromHash = (): RouteName =>
  typeof location !== 'undefined' && location.hash === '#/welcome' ? 'welcome' : 'calculator'

let current = $state<RouteName>(fromHash())
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => (current = fromHash()))

export const route = {
  get name(): RouteName {
    return current
  },
}

export function navigate(name: RouteName): void {
  if (name === 'welcome') {
    if (location.hash !== '#/welcome') location.hash = '#/welcome'
  } else if (location.hash === '#/welcome' || !location.hash.startsWith('#/r/')) {
    location.hash = '#/' // a shared-recipe hash (#/r/...) already means the calculator: keep it
  }
  current = name
}
