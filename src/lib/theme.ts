/**
 * Colour theme: follows the system unless the user picks light or dark. Kept under its own key, outside the
 * versioned app state; index.html applies it before the first paint to avoid a flash.
 */

export type Theme = 'system' | 'light' | 'dark'
export const THEME_KEY = 'mc-tfg-anvil:theme'

function read(): string | null {
  try {
    return window.localStorage.getItem(THEME_KEY)
  } catch {
    return null
  }
}

export function getTheme(): Theme {
  const t = read()
  return t === 'light' || t === 'dark' ? t : 'system'
}

/** page background per theme, also used for the phone browser's bar (<meta name="theme-color">) */
const BAR_COLOR = { light: '#e9ebee', dark: '#14161a' } as const

const systemDark = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches

export function applyTheme(theme: Theme): void {
  const root = document.documentElement
  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = BAR_COLOR[theme === 'system' ? (systemDark() ? 'dark' : 'light') : theme]
}

export function setTheme(theme: Theme): void {
  applyTheme(theme)
  try {
    if (theme === 'system') window.localStorage.removeItem(THEME_KEY)
    else window.localStorage.setItem(THEME_KEY, theme)
  } catch {
    // storage blocked: the choice lasts for this page only
  }
}
