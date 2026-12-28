/** What components and i18n may take from the dataset schema: the names of game things and the locale list. */
export { nameIn, altName, withAlt, isWeld, GROUPS, LOCALES } from '../schema'

import { nameIn, type LocalizedName, type Locale } from '../schema'

/** The metal below a title, unless the localized title already names it. */
export function metalNote(
  title: LocalizedName,
  metal: LocalizedName | undefined,
  locale: Locale,
): string | undefined {
  if (!metal) return undefined
  const name = nameIn(metal, locale)
  return nameIn(title, locale).toLowerCase().includes(name.toLowerCase()) ? undefined : name
}
