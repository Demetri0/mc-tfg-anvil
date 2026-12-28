/** Search results and their display names, without changing the ranking rules. */
import {
  favouriteResults,
  metalMatches,
  relaxedSearch,
  searchEntries,
  searchResults,
  type SearchEntry,
  type SearchResult,
} from '../entries'
import { metalByKey } from '../goals'
import type { Page } from '../select'
import { altName, isWeld, nameIn, type Dataset, type Goal, type Locale, type Metal } from '../schema'
import { metalNote } from './names'

const indexes = new WeakMap<Dataset, Map<Locale, readonly SearchEntry[]>>()
export function searchIndex(d: Dataset, locale: Locale): readonly SearchEntry[] {
  let locales = indexes.get(d)
  if (!locales) indexes.set(d, (locales = new Map()))
  let index = locales.get(locale)
  if (!index) {
    index = searchEntries(d, locale)
    locales.set(locale, index)
  }
  return index
}
export interface SearchRow {
  result: SearchResult
  goal: Goal
  title: string
  alt?: string
  from: { kind: 'weld'; a: string; b: string } | { kind: 'input'; input: string }
  metals: number
  metalNote?: string
  favourite: boolean
}
export interface SearchView {
  metals: Metal[]
  rows: SearchRow[]
  without?: string
  recentFrom: number | null
}
export function searchView(
  index: readonly SearchEntry[],
  d: Dataset,
  query: string,
  ctx: { page: Page; favourites: readonly string[]; recent: readonly string[]; locale: Locale },
): SearchView {
  const typing = query.trim().length > 0
  const here = ctx.page.kind === 'metal' ? ctx.page.metal : undefined
  const exact = typing ? searchResults(index, query, here, ctx.favourites) : []
  const relaxed = typing && !exact.length ? relaxedSearch(index, query, here, ctx.favourites) : null
  const favourites = typing ? [] : favouriteResults(index, ctx.favourites)
  const recent = typing
    ? []
    : favouriteResults(
        index,
        ctx.recent.filter((id) => !ctx.favourites.includes(id)),
      )
  const results = typing ? (relaxed?.results ?? exact) : [...favourites, ...recent]
  const metals = metalByKey(d)
  return {
    metals: typing ? metalMatches(d, query) : [],
    rows: results.map((result) => {
      const goal = result.option.goal
      const metal = goal.metal ? metals.get(goal.metal) : undefined
      return {
        result,
        goal,
        title: nameIn(goal.output.name, ctx.locale),
        alt: altName(goal.output.name, ctx.locale),
        from: isWeld(goal)
          ? {
              kind: 'weld',
              a: nameIn(goal.inputs[0].name, ctx.locale),
              b: nameIn(goal.inputs[1].name, ctx.locale),
            }
          : { kind: 'input', input: nameIn(goal.input.name, ctx.locale) },
        metals: result.entry.options.length,
        metalNote:
          metal && result.option.metalName && metalNote(goal.output.name, metal.name, ctx.locale)
            ? result.option.metalName
            : undefined,
        favourite: ctx.favourites.includes(goal.id),
      }
    }),
    without: relaxed?.without,
    recentFrom: !typing && recent.length ? favourites.length : null,
  }
}
