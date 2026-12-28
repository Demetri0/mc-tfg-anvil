/** UI language: browser language by default (ru* → ru, else en), the user's choice kept by Paraglide in localStorage. */
import { getLocale, setLocale } from '../paraglide/runtime.js'
import { LOCALES } from '../data/view/names'
import type { Locale } from '../data/schema'

/** The runtime's locale when the app has it, else English (the base locale). */
export function currentLocale(): Locale {
  const l = getLocale()
  return LOCALES.find((x) => x === l) ?? 'en'
}

/** Switching reloads the page (Paraglide's default); the address and storage bring the screen back, hit marks
 * (tab memory only) are cleared. */
export function switchLocale(locale: Locale): void {
  if (locale !== currentLocale()) setLocale(locale)
}
