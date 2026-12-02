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
  const hash = name === 'welcome' ? '#/welcome' : '#/'
  if (location.hash !== hash) location.hash = hash
  current = name
}
