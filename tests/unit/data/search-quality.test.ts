/**
 * Search relevance on the real data of the newest bundled pack version: queries the way players type them, in the
 * game's own names. A result is "<sel> @ <metal>", the item and the metal it would open.
 */
import { readFileSync } from 'node:fs'
import { searchEntries, searchResults } from '../../../src/lib/data/entries'
import { BUNDLED_PACK_VERSIONS } from '../../../src/lib/data/registry'
import { DatasetSchema, type Locale } from '../../../src/lib/data/schema'

const d = DatasetSchema.parse(
  JSON.parse(readFileSync(`public/data/${BUNDLED_PACK_VERSIONS[0]}/dataset.json`, 'utf8')),
)
const index = { en: searchEntries(d, 'en'), ru: searchEntries(d, 'ru') }

function search(query: string, locale: Locale = 'ru', browsed?: string, favourites: string[] = []): string[] {
  return searchResults(index[locale], query, browsed, favourites).map(
    (r) => `${r.entry.sel} @ ${r.option.goal.metal ?? '-'}`,
  )
}
const top = (query: string, locale: Locale = 'ru', browsed?: string, favourites: string[] = []) =>
  search(query, locale, browsed, favourites)[0]

describe('in-game item names are searchable', () => {
  test.each([
    ['оголовье топора', 'family:tfc_anvil_m_axe_head'],
    ['оголовье кирки', 'family:tfc_anvil_m_pickaxe_head'],
    ['недоделанный шлем', 'family:tfc_anvil_m_unfinished_helmet'],
    ['головка геологического молотка', 'family:tfc_anvil_m_propick_head'],
  ])('"%s"', (query, sel) => {
    expect(top(query)?.split(' @ ')[0]).toBe(sel)
  })

  test('"медь прут" is the long copper rod', () => {
    expect(top('медь прут')).toBe('family:tfc_welding_m_longrod @ copper')
  })

  test('"медные прутья" is copper bars', () => {
    expect(top('медные прутья')).toMatch(/_bars(_double)? @ copper$/)
  })
})

describe('a word from the items of one metal opens that metal', () => {
  test.each([
    ['купроникель', 'cupronickel'],
    ['чугун', 'iron'],
    ['серый чугун', 'iron'],
  ])('"%s" opens %s', (query, metal) => {
    const rs = search(query).slice(0, 8)
    expect(rs.length).toBeGreaterThan(0)
    for (const r of rs) expect(r).toMatch(new RegExp(` @ ${metal}$`))
  })

  test('a name shared by every metal still opens the browsed one', () => {
    expect(top('оголовье топора', 'ru', 'bronze')).toBe('family:tfc_anvil_m_axe_head @ bronze')
  })
})
