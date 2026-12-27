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

/**
 * The 1-based rank of each judgment's first accepted row, in search-eval.json order; 0 = not found. With `only`,
 * judgments in the other locale are left out as `undefined` (one locale is half the work).
 */
export function rankAll(d: Dataset, only?: Locale): (number | undefined)[] {
  const index = (loc: Locale) => (loc === only || !only ? searchEntries(d, loc) : [])
  const indexes = { en: index('en'), ru: index('ru') }
  return judgments.map((e) => {
    if (only && e.loc !== only) return undefined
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

/** Writes `now` as the version's new baseline (npm run search-eval:update, after an intended change). */
export function recordRanks(version: string, now: (number | undefined)[]): void {
  writeFileSync(file(version), JSON.stringify(now) + '\n')
}

/** The committed ranks for a version. */
export function recordedRanks(version: string): number[] {
  if (!existsSync(file(version)))
    throw new Error(`${file(version)} is missing: run npm run search-eval:update`)
  return JSON.parse(readFileSync(file(version), 'utf8')) as number[]
}
