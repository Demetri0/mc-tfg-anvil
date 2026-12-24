/** Frozen audit judgments: count metal rows first, then exact or relaxed item rows, as SearchBox does. */
import { readFileSync } from 'node:fs'
import { metalMatches, relaxedSearch, searchEntries, searchResults } from '../../../src/lib/data/entries'
import { DatasetSchema, type Locale } from '../../../src/lib/data/schema'
import judgments from '../../fixtures/search-eval.json'

function accepts(row: string, expected: string): boolean {
  if (expected.startsWith('metal:')) return row === expected
  const [sel, metal] = expected.split('@')
  const [actual, actualMetal] = row.split('@')
  return actual === (sel!.startsWith('recipe:') ? sel : `family:${sel}`) && (!metal || actualMetal === metal)
}

test.each([
  ['0.13.21', 95.64032697547684, 97.00272479564033],
  ['0.13.19', 94.00544959128065, 95.36784741144415],
] as const)('search judgments on %s stay within one point of the measured relevance', (version, s1, s3) => {
  const d = DatasetSchema.parse(JSON.parse(readFileSync(`public/data/${version}/dataset.json`, 'utf8')))
  const indexes = { en: searchEntries(d, 'en'), ru: searchEntries(d, 'ru') }
  const ranks = judgments.map((e) => {
    const entries = indexes[e.loc as Locale]
    let results = searchResults(entries, e.q, e.browsed, e.favs ?? [])
    if (!results.length) results = relaxedSearch(entries, e.q, e.browsed, e.favs ?? [])?.results ?? []
    const rows = [
      ...metalMatches(d, e.q).map((m) => `metal:${m.key}`),
      ...results.map((r) => `${r.entry.sel}@${r.option.goal.metal ?? '-'}`),
    ]
    return rows.findIndex((r) => e.expect.some((expected) => accepts(r, expected))) + 1
  })
  expect((ranks.filter((r) => r === 1).length / ranks.length) * 100).toBeGreaterThanOrEqual(s1 - 1)
  expect((ranks.filter((r) => r > 0 && r <= 3).length / ranks.length) * 100).toBeGreaterThanOrEqual(s3 - 1)
})
