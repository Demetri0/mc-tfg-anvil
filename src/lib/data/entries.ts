/** Goal list entries for the picker (one group + metal) and for search (every item once, in all its metals). Pure. */
import {
  isPrefixOfName,
  isNameOf,
  matchDoc,
  normalize,
  otherLayout,
  titleLength,
  tokens,
  words,
  type SearchDoc,
} from '../core/search'
import { selKey, selectionOf, groupMetals } from './select'
import { favouriteGoals, goalsOf } from './goals'
import {
  GROUPS,
  LOCALES,
  altName,
  nameIn,
  withAlt,
  type Dataset,
  type LocalizedName,
  type Group,
  type Locale,
  type Goal,
  type Metal,
  goalInputs,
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
      sel: selKey(selectionOf(r)),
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
    for (const input of goalInputs(g))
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
      sel: selKey({ kind: 'family', key: f.key }),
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
      sel: selKey(selectionOf(r)),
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

/**
 * Other names the game gives a metal, from its items' names without their kind: "Купроникель (Слиток)" →
 * "Купроникель" (the metal is "Мельхиор"), "Cast Iron Rod" → "Cast Iron", "Серый чугун (Стержень)" → "Серый чугун";
 * and the metal's synonyms from the dataset.
 */
const aliasCache = new WeakMap<Dataset, Map<string, string[]>>()
/** A name in every UI locale, in LOCALES order; '' where the locale has none. */
const allNames = (n: LocalizedName): string[] => LOCALES.map((l) => n[l] ?? '')

export function metalAliases(d: Dataset): Map<string, string[]> {
  const c = aliasCache.get(d)
  if (c) return c
  const r = metalAliasesRaw(d)
  aliasCache.set(d, r)
  return r
}
function metalAliasesRaw(d: Dataset): Map<string, string[]> {
  const seen = new Map<string, Map<string, number>>()
  const own = new Map(d.metals.map((x) => [x.key, allNames(x.name).map(normalize)]))
  for (const it of Object.values(d.items)) {
    if (!it.metal || !it.kind || !own.has(it.metal)) continue
    for (const loc of LOCALES) {
      const n = it.name[loc]
      const k = it.kind[loc]
      if (!n || !k) continue
      const kw = words(k)
      // the name without its kind, in brackets or as words: "Купроникель (Слиток)", "Cast Iron Rod"
      const rest = n
        .replace(/\s*\([^)]*\)\s*/g, (m) => (kw.join(' ') === words(m).join(' ') ? ' ' : m))
        .trim()
      const kept = tokens(rest).filter((t) => !kw.includes(t.word))
      // an alias is a proper name: it opens with a capital, and the name has no bracket left over
      const first = kept[0]?.raw[0]
      if (!first || /[()]/.test(rest) || first !== first.toUpperCase()) continue
      const alias = kept.map((t) => t.word).join(' ')
      if (own.get(it.metal)!.includes(alias)) continue
      const m = seen.get(it.metal) ?? new Map<string, number>()
      seen.set(it.metal, m.set(alias, (m.get(alias) ?? 0) + 1))
    }
  }
  // a name two items share is the metal's, one item's is that item's own ("Кусочек золота")
  const found = new Map([...seen].map(([k, m]) => [k, [...m].filter(([, c]) => c >= 2).map(([a]) => a)]))
  // a metal's synonyms are names the game no longer gives it ("Железо" for cast iron)
  for (const x of d.metals) {
    const more = (x.synonyms ?? []).map((s) => words(s).join(' '))
    if (more.length) found.set(x.key, [...new Set([...(found.get(x.key) ?? []), ...more])])
  }
  return found
}

/** Every item once, for search: a family lists its metals as options; a standalone recipe is its own item. */
export function searchEntries(d: Dataset, locale: Locale): SearchEntry[] {
  const metals = new Map(d.metals.map((x, i) => [x.key, { metal: x, order: i }]))
  const aliases = metalAliases(d)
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
      return mt ? [...allNames(mt.name), ...(aliases.get(mt.key) ?? [])] : []
    })
  /** aligned with the options: each recipe's in-game output names and its input names */
  const itemNames = (rs: Goal[]) => rs.map((r) => allNames(r.output.name))
  const inputNames = (rs: Goal[]) => rs.map((r) => goalInputs(r).flatMap((i) => allNames(i.name)))

  const out: SearchEntry[] = []
  // groups in their usual order, so equal matches keep the order the picker shows
  const families = [...d.families].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group))
  for (const f of families) {
    const rs = goalsOf(d)
      .filter((r) => r.family === f.key)
      .sort(byCost)
    if (!rs.length) continue
    out.push({
      sel: selKey({ kind: 'family', key: f.key }),
      title: nameIn(f.name, locale),
      alt: altName(f.name, locale),
      options: rs.map(option),
      doc: {
        // its synonyms count as its names: "лампа" finds the lamp as its own name would
        names: [...allNames(f.name), ...(f.synonyms ?? [])],
        metals: metalNames(rs),
        items: itemNames(rs),
        inputs: inputNames(rs),
        extra: [f.key],
      },
    })
  }
  for (const r of goalsOf(d).filter((x) => !x.family)) {
    out.push({
      sel: selKey(selectionOf(r)),
      title: nameIn(r.output.name, locale),
      alt: altName(r.output.name, locale),
      options: [option(r)],
      doc: {
        // its in-game name weighs like a family's item names, so it never outranks them by that alone
        names: [],
        metals: metalNames([r]),
        items: itemNames([r]),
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
/** a weak match (an input, a part of a word, a typo) far below the best is noise */
const CUT = 0.5
/** an item of the browsed metal leads among near-equal matches: on the copper page "прутья" is copper bars */
const HERE_BONUS = 10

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
  const matches = entries.map((entry) => matchDoc(query, entry.doc))
  const bestScore = Math.max(0, ...matches.map((m) => m.score))
  const bestWhole = matches.some((m) => m.whole && m.score === bestScore)
  const ranked = entries
    .map((entry, i) => {
      const m = matches[i]!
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
        score:
          m.score +
          (favourite && m.strong && (m.whole || !bestWhole) ? FAVOURITE_BONUS : 0) +
          (m.score > 0 && browsed(option) ? HERE_BONUS : 0),
        here: browsed(option),
        strong: m.strong,
        tier: option.goal.tier,
        len: titleLength(entry.title),
        i,
      }
    })
    .filter((x) => x.score > 0)
  const best = Math.max(0, ...ranked.map((x) => x.score))
  return ranked
    .filter((x) => x.strong || x.score >= CUT * best)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.favourite) - Number(a.favourite) ||
        Number(b.here) - Number(a.here) ||
        b.entry.options.length - a.entry.options.length ||
        a.len - b.len ||
        a.tier - b.tier ||
        a.i - b.i,
    )
    .map(({ entry, option }) => ({ entry, option }))
}

/** One entry per known favourite, named by its output including its metal. */
export function favouriteEntries(d: Dataset, locale: Locale, ids: readonly string[]): Entry[] {
  return favouriteGoals(d, ids).map((goal) => ({
    sel: selKey(selectionOf(goal)),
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
/** The dropped words as typed; an apostrophe's split-off letter is left out unless nothing else would show. */
function shownDropped(typed: ReturnType<typeof tokens>, dropped: readonly string[]): string {
  const all = typed.filter((t) => dropped.includes(t.word))
  const words = all.filter((t) => !t.fragment)
  return (words.length ? words : all).map((t) => t.raw).join(' ')
}

export function relaxedSearch(
  entries: readonly SearchEntry[],
  query: string,
  browsedMetal: string | undefined,
  favourites: readonly string[] = [],
): { results: SearchResult[]; without: string } | null {
  const typed = tokens(query)
  const ws = typed.map((t) => t.word)
  if (ws.length < 2) return null
  // drop words one by one until something is found: "кирка для шахты" → "кирка" (without "шахты", then "для")
  const strongHits = new Map(ws.map((w) => [w, entries.filter((e) => matchDoc(w, e.doc).strong).length]))
  let rest = [...ws]
  const dropped: string[] = []
  while (rest.length > 1) {
    // a word that finds nothing goes first, then a short one ("для", "как"), then the commonest
    const junk = (w: string) => [strongHits.get(w) === 0 ? 2 : w.length <= 3 ? 1 : 0, strongHits.get(w)!]
    const w = rest.reduce((a, b) => {
      const [ja, ha] = junk(a)
      const [jb, hb] = junk(b)
      return jb! > ja! || (jb === ja && hb! >= ha!) ? b : a
    })
    rest = rest.filter((x) => x !== w)
    dropped.push(w)
    const results = searchResults(entries, rest.join(' '), browsedMetal, favourites)
    if (results.length)
      return {
        results,
        without: shownDropped(typed, dropped),
      }
  }
  return null
}

/** Metals the query names whole, in any locale and any form ("медь", "кованое железо"): search offers their pages. */
export function metalMatches(d: Dataset, query: string): Metal[] {
  const aliases = metalAliases(d)
  const named = (q: string) =>
    d.metals.filter((x) =>
      [...allNames(x.name), ...(aliases.get(x.key) ?? [])].some((n) => !!n && isNameOf(q, n)),
    )
  const prefix = (q: string) => {
    const found = d.metals.filter((x) =>
      [...allNames(x.name), ...(aliases.get(x.key) ?? [])].some((n) => !!n && isPrefixOfName(q, n)),
    )
    return found.length === 1 ? found : []
  }
  // A shared suffix can name a metal by itself when only that metal uses it (for example cast iron).
  const suffix = (q: string) => {
    const length = words(q).length
    const found = d.metals.filter((x) =>
      [...allNames(x.name), ...(aliases.get(x.key) ?? [])].some(
        (n) => !!n && isNameOf(q, words(n).slice(-length).join(' ')),
      ),
    )
    return found.length === 1 ? found : []
  }
  const found = named(query)
  if (found.length) return found
  const short = suffix(query)
  if (short.length) return short
  const typed = prefix(query)
  if (typed.length) return typed
  const other = otherLayout(query)
  if (!other) return found
  const asNamed = named(other)
  if (asNamed.length) return asNamed
  const asSuffix = suffix(other)
  return asSuffix.length ? asSuffix : prefix(other)
}
