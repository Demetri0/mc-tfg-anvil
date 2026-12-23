/** UI language: browser language by default (ru* → ru, else en), the user's choice kept by Paraglide in localStorage. */
import { getLocale, setLocale } from '../paraglide/runtime.js'
import type { Locale } from '../data/schema'

export const currentLocale = (): Locale => getLocale() as Locale

/** Switching reloads the page (Paraglide's default); the address and storage bring the screen back, hit marks
 * (tab memory only) are cleared. */
export function switchLocale(locale: Locale): void {
  if (locale !== currentLocale()) setLocale(locale)
}
