/** Goal list entries for the picker (one group + metal) and for search (every item once, in all its metals). Pure. */
import { isNameOf, matchDoc, otherLayout, type SearchDoc } from '../core/search'
import { favouriteGoals, selOf, goalsOf, groupMetals } from './select'
import {
  GROUPS,
  altName,
  nameIn,
  withAlt,
  type Dataset,
  type Group,
  type Locale,
  type Goal,
  type Metal,
  isWeld,
} from './schema'

export interface Entry {
  /** "family:<key>" or "recipe:<id>" */
  sel: string
  goal: Goal
  title: string
  /** English name shown in brackets after a translated title */
  alt?: string
  group: Group
}

/** Standalone recipes of one metal, or without a metal (metal === undefined). */
const otherEntries = (d: Dataset, locale: Locale, metal: string | undefined): Entry[] =>
  goalsOf(d)
    .filter((r) => r.group === 'other' && r.metal === metal)
    .map((r) => ({
      sel: `recipe:${r.id}`,
      goal: r,
      title: nameIn(r.output.name, locale),
      alt: altName(r.output.name, locale),
      group: 'other' as Group,
    }))

/**
 * The steps that make a metal itself: the recipes of that metal that make its ingot (bloom → wrought iron ingot,
 * high carbon steel → steel ingot), plus the recipes of that metal that make their inputs, producers first.
 */
export function makingGoals(d: Dataset, metal: string | undefined): Goal[] {
  if (!metal) return []
  const own = goalsOf(d).filter((g) => g.metal === metal)
  const chosen: Goal[] = own.filter((g) => {
    const out = d.items[g.output.item]
    return out?.form === 'ingot' && out.metal === metal
  })
  for (let i = 0; i < chosen.length; i++) {
    const g = chosen[i]!
    for (const input of isWeld(g) ? g.inputs : [g.input])
      for (const p of own) if (p.output.item === input.item && !chosen.includes(p)) chosen.push(p)
  }
  return chosen.reverse()
}

/** One entry per family of a group, in the given metal (or the family's first recipe when the group has no metals). */
export function groupEntries(d: Dataset, locale: Locale, g: Group, metalKey: string | undefined): Entry[] {
  // "other" on a metal page = that metal's standalone recipes; without a metal = the Other page
  if (g === 'other') return otherEntries(d, locale, metalKey)
  const useMetal = groupMetals(d, g).some((x) => x.key === metalKey)
  const out: Entry[] = []
  for (const f of d.families) {
    if (f.group !== g) continue
    const r =
      goalsOf(d).find((x) => x.family === f.key && (!useMetal || x.metal === metalKey)) ??
      (useMetal ? undefined : goalsOf(d).find((x) => x.family === f.key))
    if (!r) continue
    out.push({
      sel: `family:${f.key}`,
      goal: r,
      title: nameIn(f.name, locale),
      alt: altName(f.name, locale),
      group: g,
    })
  }
  for (const r of goalsOf(d).filter(
    (r) => !r.family && r.group === g && (!useMetal || r.metal === metalKey),
  )) {
    out.push({
      sel: `recipe:${r.id}`,
      goal: r,
      title: nameIn(r.output.name, locale),
      alt: altName(r.output.name, locale),
      group: g,
    })
  }
  return out
}

/** One metal of a search result: the recipe it opens. */
export interface SearchOption {
  goal: Goal
  /** the metal's name in the UI language (with the English one in brackets), for display */
  metalName?: string
}

/** A search result: one item, in every metal it is made of. */
export interface SearchEntry {
  /** "family:<key>" or "recipe:<id>" */
  sel: string
  title: string
  alt?: string
  /** one per metal, cheapest anvil first; a single one for a standalone recipe */
  options: SearchOption[]
  doc: SearchDoc
}

/** Every item once, for search: a family lists its metals as options; a standalone recipe is its own item. */
export function searchEntries(d: Dataset, locale: Locale): SearchEntry[] {
  const metals = new Map(d.metals.map((x, i) => [x.key, { metal: x, order: i }]))
  const byCost = (a: Goal, b: Goal) =>
    a.tier - b.tier || (metals.get(a.metal!)?.order ?? 0) - (metals.get(b.metal!)?.order ?? 0)
  const metalOf = (r: Goal) => (r.metal ? metals.get(r.metal)?.metal : undefined)
  const option = (r: Goal): SearchOption => {
    const mt = metalOf(r)
    return mt ? { goal: r, metalName: withAlt(mt.name, locale) } : { goal: r }
  }
  /** aligned with the options: one list of names per recipe, empty for a recipe without a metal */
  const metalNames = (rs: Goal[]) =>
    rs.map((r) => {
      const mt = metalOf(r)
      return mt ? [mt.name.en, mt.name.ru ?? ''] : []
    })
  /** aligned with the options: each recipe's in-game output names and its input names */
  const itemNames = (rs: Goal[]) => rs.map((r) => [r.output.name.en, r.output.name.ru ?? ''])
  const inputNames = (rs: Goal[]) =>
    rs.map((r) => (isWeld(r) ? r.inputs : [r.input]).flatMap((i) => [i.name.en, i.name.ru ?? '']))

  const out: SearchEntry[] = []
  // groups in their usual order, so equal matches keep the order the picker shows
  const families = [...d.families].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group))
  for (const f of families) {
    const rs = goalsOf(d)
      .filter((r) => r.family === f.key)
      .sort(byCost)
    if (!rs.length) continue
    out.push({
      sel: `family:${f.key}`,
      title: nameIn(f.name, locale),
      alt: altName(f.name, locale),
      options: rs.map(option),
      doc: {
        names: [f.name.en, f.name.ru ?? ''],
        metals: metalNames(rs),
        items: itemNames(rs),
        inputs: inputNames(rs),
        extra: [f.key],
      },
    })
  }
  for (const r of goalsOf(d).filter((x) => !x.family)) {
    out.push({
      sel: `recipe:${r.id}`,
      title: nameIn(r.output.name, locale),
      alt: altName(r.output.name, locale),
      options: [option(r)],
      doc: {
        names: [r.output.name.en, r.output.name.ru ?? ''],
        metals: metalNames([r]),
        inputs: inputNames([r]),
        extra: [r.id],
      },
    })
  }
  return out
}

export interface SearchResult {
  entry: SearchEntry
  /** the metal a pick opens */
  option: SearchOption
}

/**
 * Search results, best first. The metal a result opens: the one the query names, else the browsed one, else the
 * cheapest. Ties: items made of the browsed metal first, then the cheaper anvil, then data order.
 */
/** how much a starred item may trail a better match and still come first */
const FAVOURITE_BONUS = 30

export function searchResults(
  entries: readonly SearchEntry[],
  query: string,
  browsedMetal: string | undefined,
  favourites: readonly string[] = [],
): SearchResult[] {
  const found = rankResults(entries, query, browsedMetal, favourites)
  // nothing as typed: maybe it was typed on the other keyboard layout ("njgjh" is "топор")
  const other = found.length ? null : otherLayout(query)
  return other ? rankResults(entries, other, browsedMetal, favourites) : found
}

function rankResults(
  entries: readonly SearchEntry[],
  query: string,
  browsedMetal: string | undefined,
  favourites: readonly string[],
): SearchResult[] {
  const favouriteIds = new Set(favourites)
  const browsed = (o: SearchOption) => !!browsedMetal && o.goal.metal === browsedMetal
  return entries
    .map((entry, i) => {
      const m = matchDoc(query, entry.doc)
      const named = entry.options[m.metal]
      // the metal named in the query, else the one being browsed, else a starred one, else the cheapest:
      // a starred copper pickaxe never answers "bronze pickaxe", a starred steel plate never "plate" on copper
      const option =
        named ??
        entry.options.find(browsed) ??
        entry.options.find((o) => favouriteIds.has(o.goal.id)) ??
        entry.options[0]!
      const favourite = favouriteIds.has(option.goal.id) ? option : undefined
      return {
        favourite: !!favourite,
        entry,
        option,
        // a favourite rises among real matches; a weak one (an input, a part of a word) it never lifts
        score: m.score + (favourite && m.strong ? FAVOURITE_BONUS : 0),
        here: browsed(option),
        tier: entry.options[0]!.goal.tier,
        i,
      }
    })
    .filter((x) => x.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.favourite) - Number(a.favourite) ||
        Number(b.here) - Number(a.here) ||
        a.tier - b.tier ||
        a.i - b.i,
    )
    .map(({ entry, option }) => ({ entry, option }))
}

/** One entry per known favourite, named by its output including its metal. */
export function favouriteEntries(d: Dataset, locale: Locale, ids: readonly string[]): Entry[] {
  return favouriteGoals(d, ids).map((goal) => ({
    sel: selOf(goal),
    goal,
    title: nameIn(goal.output.name, locale),
    alt: altName(goal.output.name, locale),
    group: goal.group,
  }))
}

/** Resolve favourites to their search entries and exact goal options. */
export function favouriteResults(entries: readonly SearchEntry[], ids: readonly string[]): SearchResult[] {
  return ids.flatMap((id) => {
    for (const entry of entries) {
      const option = entry.options.find((option) => option.goal.id === id)
      if (option) return [{ entry, option }]
    }
    return []
  })
}

/**
 * When every word together finds nothing: the results without the one word whose removal finds the best match
 * ("медный топор большой" → the copper axe, without "большой"). Null for a single word or when nothing helps.
 */
export function relaxedSearch(
  entries: readonly SearchEntry[],
  query: string,
  browsedMetal: string | undefined,
  favourites: readonly string[] = [],
): { results: SearchResult[]; without: string } | null {
  const ws = query.trim().split(/\s+/)
  if (ws.length < 2) return null
  let best: { results: SearchResult[]; without: string; score: number } | null = null
  for (const [k, without] of ws.entries()) {
    const rest = ws.filter((_, j) => j !== k).join(' ')
    const results = searchResults(entries, rest, browsedMetal, favourites)
    const score = results[0] ? matchDoc(rest, results[0].entry.doc).score : 0
    if (results.length && (!best || score > best.score)) best = { results, without, score }
  }
  return best && { results: best.results, without: best.without }
}

/** Metals the query names whole, in any locale and any form ("медь", "кованое железо"): search offers their pages. */
export function metalMatches(d: Dataset, query: string): Metal[] {
  return d.metals.filter((x) => [x.name.en, x.name.ru].some((n) => !!n && isNameOf(query, n)))
}
