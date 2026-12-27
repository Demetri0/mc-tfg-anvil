/** Ranks of the frozen audit judgments (tests/fixtures/search-eval.json) and their recorded baseline. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { metalMatches, relaxedSearch, searchEntries, searchResults } from '../../../src/lib/data/entries'
import type { Dataset, Locale } from '../../../src/lib/data/schema'
import judgments from '../../fixtures/search-eval.json'

function accepts(row: string, expected: string): boolean {
  if (expected.startsWith('metal:')) return row === expected
  const [sel, metal] = expected.split('@')
  const [actual, actualMetal] = row.split('@')
  return actual === (sel!.startsWith('recipe:') ? sel : `family:${sel}`) && (!metal || actualMetal === metal)
}

/** The 1-based rank of each judgment's first accepted row, in search-eval.json order; 0 = not found. */
export function rankAll(d: Dataset): number[] {
  const indexes = { en: searchEntries(d, 'en'), ru: searchEntries(d, 'ru') }
  return judgments.map((e) => {
    const entries = indexes[e.loc as Locale]
    let results = searchResults(entries, e.q, e.browsed, e.favs ?? [])
    if (!results.length) results = relaxedSearch(entries, e.q, e.browsed, e.favs ?? [])?.results ?? []
    const rows = [
      ...metalMatches(d, e.q).map((m) => `metal:${m.key}`),
      ...results.map((r) => `${r.entry.sel}@${r.option.goal.metal ?? '-'}`),
    ]
    return rows.findIndex((r) => e.expect.some((expected) => accepts(r, expected))) + 1
  })
}

const file = (version: string) => `tests/fixtures/search-eval.ranks.${version}.json`

/**
 * The committed ranks for a version. With UPDATE_SEARCH_EVAL=1 (npm run search-eval:update) it first writes `now`
 * as the new baseline.
 */
export function recordedRanks(version: string, now: number[]): number[] {
  if (process.env.UPDATE_SEARCH_EVAL === '1') writeFileSync(file(version), JSON.stringify(now) + '\n')
  if (!existsSync(file(version)))
    throw new Error(`${file(version)} is missing: run npm run search-eval:update`)
  return JSON.parse(readFileSync(file(version), 'utf8')) as number[]
}
