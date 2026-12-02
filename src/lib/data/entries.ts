/** Recipe list entries for the browser (one tab + metal) and for search (every recipe). Pure. */
import { groupMetals } from './select'
import {
  GROUPS,
  altName,
  nameIn,
  withAlt,
  type Dataset,
  type Group,
  type Locale,
  type Recipe,
} from './schema'

export interface Entry {
  /** "family:<key>" or "recipe:<id>" */
  sel: string
  recipe: Recipe
  title: string
  /** English name shown in brackets after a translated title */
  alt?: string
  /** metal name, for search results of family recipes */
  metalName?: string
  /** search words */
  fields: string[]
  group: Group
}

/** Standalone recipes: of one metal, without a metal (metal === undefined), or all of them (metal === null). */
const otherEntries = (d: Dataset, locale: Locale, metal: string | undefined | null): Entry[] => {
  const metals = new Map(d.metals.map((x) => [x.key, x]))
  return d.recipes
    .filter((r) => r.group === 'other' && (metal === null || r.metal === metal))
    .map((r) => {
      const mt = r.metal ? metals.get(r.metal) : undefined
      return {
        sel: `recipe:${r.id}`,
        recipe: r,
        title: nameIn(r.output.name, locale),
        alt: altName(r.output.name, locale),
        metalName: mt && withAlt(mt.name, locale),
        fields: [r.output.name.en, r.output.name.ru ?? '', mt?.name.en ?? '', mt?.name.ru ?? '', r.id],
        group: 'other' as Group,
      }
    })
}

/** One entry per family of a tab, in the given metal (or the family's first recipe when the tab has no metals). */
export function groupEntries(d: Dataset, locale: Locale, g: Group, metalKey: string | undefined): Entry[] {
  // "other" on a metal page = that metal's standalone recipes; without a metal = the Other page
  if (g === 'other') return otherEntries(d, locale, metalKey)
  const useMetal = groupMetals(d, g).some((x) => x.key === metalKey)
  const out: Entry[] = []
  for (const f of d.families) {
    if (f.group !== g) continue
    const r =
      d.recipes.find((x) => x.family === f.key && (!useMetal || x.metal === metalKey)) ??
      (useMetal ? undefined : d.recipes.find((x) => x.family === f.key))
    if (!r) continue
    out.push({
      sel: `family:${f.key}`,
      recipe: r,
      title: nameIn(f.name, locale),
      alt: altName(f.name, locale),
      fields: [f.name.en, f.name.ru ?? '', f.key],
      group: g,
    })
  }
  return out
}

/** Every recipe of every tab and metal; family recipes carry their metal's names as search words. */
export function allEntries(d: Dataset, locale: Locale): Entry[] {
  const metalByKey = new Map(d.metals.map((x, i) => [x.key, { metal: x, order: i }]))
  const out: Entry[] = []
  for (const g of GROUPS) {
    if (g === 'other') {
      out.push(...otherEntries(d, locale, null))
      continue
    }
    for (const f of d.families.filter((x) => x.group === g)) {
      const members = d.recipes
        .filter((r) => r.family === f.key)
        .sort((a, b) => (metalByKey.get(a.metal!)?.order ?? 0) - (metalByKey.get(b.metal!)?.order ?? 0))
      for (const r of members) {
        const mt = r.metal ? metalByKey.get(r.metal)?.metal : undefined
        out.push({
          sel: `family:${f.key}`,
          recipe: r,
          title: nameIn(f.name, locale),
          alt: altName(f.name, locale),
          metalName: mt && withAlt(mt.name, locale),
          fields: [
            f.name.en,
            f.name.ru ?? '',
            mt?.name.en ?? '',
            mt?.name.ru ?? '',
            r.output.name.en,
            r.output.name.ru ?? '',
          ],
          group: g,
        })
      }
    }
  }
  return out
}
