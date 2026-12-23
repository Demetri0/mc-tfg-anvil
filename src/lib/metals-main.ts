/** Metal menu preference (Main or All metals), separate from the versioned app document. */
export const METALS_MAIN_KEY = 'mc-tfg-anvil:metals-main'

export function getMetalsMain(): boolean {
  try {
    return localStorage.getItem(METALS_MAIN_KEY) !== 'false'
  } catch {
    return true
  }
}

export function setMetalsMain(main: boolean): void {
  try {
    localStorage.setItem(METALS_MAIN_KEY, String(main))
  } catch {
    // Storage blocked: keep the choice for the current menu.
  }
}
