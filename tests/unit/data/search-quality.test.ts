/**
 * Search relevance on the real data of the newest bundled pack version: queries the way players type them, in the
 * game's own names. A result is "<sel> @ <metal>", the item and the metal it would open.
 */
import { readFileSync } from 'node:fs'
import { metalMatches, relaxedSearch, searchEntries, searchResults } from '../../../src/lib/data/entries'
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

const sel = (r: string | undefined) => r?.split(' @ ')[0]

describe('Russian word forms', () => {
  test.each([
    ['стержни', 'family:tfc_anvil_m_rod'],
    ['двойные слитки', 'family:tfc_welding_m_doubleingot'],
    ['клещи', 'family:tfchotornot_anvil_tong_part_m'],
    ['шестерни', 'family:tfc_welding_m_gear'],
    ['пластины', 'family:tfc_anvil_m_sheet'],
  ])('"%s"', (query, family) => {
    expect(sel(top(query))).toBe(family)
  })

  test('"латунный болт" is a brass bolt', () => {
    expect(top('латунный болт')).toMatch(/^family:tfc_anvil_m_bolt_from_(rod|ingot) @ brass$/)
  })

  test('"нож" puts the knives above greaves (поножи) and shears (ножницы)', () => {
    const rs = search('нож').map(sel)
    const knife = Math.max(
      rs.indexOf('family:tfc_anvil_m_knife_blade'),
      rs.indexOf('family:tfc_anvil_m_knife_butchery_head'),
    )
    expect(rs.indexOf('family:tfc_anvil_m_knife_blade')).toBeGreaterThanOrEqual(0)
    expect(rs.indexOf('family:tfc_welding_m_greaves')).toBeGreaterThan(knife)
    expect(rs.indexOf('family:tfc_welding_m_shears')).toBeGreaterThan(knife)
  })
})

describe('typos', () => {
  test('swapped letters: "мендый топор"', () => {
    expect(top('мендый топор')).toBe('family:tfc_anvil_m_axe_head @ copper')
  })

  test('a whole-word typo beats a typo of a longer word\'s start: "stel plate" is steel', () => {
    expect(top('stel plate', 'en')).toMatch(/ @ steel$/)
  })
})

describe('favourites rise among real matches, never above better ones', () => {
  test('starred greaves stay below the knife for "нож"', () => {
    const rs = search('нож', 'ru', undefined, ['tfc:welding/copper_greaves']).map(sel)
    expect(rs.indexOf('family:tfc_welding_m_greaves')).toBeGreaterThan(
      rs.indexOf('family:tfc_anvil_m_knife_blade'),
    )
  })

  test('a starred helmet matched only through its plate input stays below the plate', () => {
    expect(sel(top('пластина', 'ru', undefined, ['tfc:welding/copper_helmet']))).toBe(
      'family:tfc_anvil_m_sheet',
    )
  })

  test('a starred item comes first among matches as good as it: the bolt from a rod over the one from an ingot', () => {
    expect(top('болт', 'ru', 'copper')).toBe('family:tfc_anvil_m_bolt_from_ingot @ copper')
    expect(top('болт', 'ru', 'copper', ['tfc:anvil/copper_bolt_from_rod'])).toBe(
      'family:tfc_anvil_m_bolt_from_rod @ copper',
    )
  })
})

describe('the wrong keyboard layout', () => {
  test('"njgjh" is топор typed on the English layout', () => {
    expect(sel(top('njgjh'))).toBe('family:tfc_anvil_m_axe_head')
  })

  test('"сщззук фчу" is copper axe typed on the Russian layout', () => {
    expect(top('сщззук фчу', 'en')).toBe('family:tfc_anvil_m_axe_head @ copper')
  })

  test('a query that finds something as typed is not converted', () => {
    expect(sel(top('rod', 'en'))).toBe('family:tfc_anvil_m_rod')
  })
})

describe('a query that names a metal', () => {
  test.each([
    ['медь', ['copper']],
    ['железо', ['iron']],
    ['кованое железо', ['wrought_iron']],
    ['wrought iron', ['wrought_iron']],
    ['медный топор', []],
  ] as const)('"%s" offers the metal page of %j', (query, keys) => {
    expect(metalMatches(d, query).map((x) => x.key)).toEqual(keys)
  })

  test('"железо" opens the iron option of an item that has one, not wrought iron', () => {
    const rs = searchResults(index.ru, 'железо', undefined).filter((r) =>
      r.entry.options.some((o) => o.goal.metal === 'iron'),
    )
    expect(rs.length).toBeGreaterThan(3)
    for (const r of rs) expect(`${r.entry.sel} @ ${r.option.goal.metal}`).toMatch(/ @ iron$/)
  })
})

describe('one word too many', () => {
  test('"медный топор большой" shows the copper axe, without "большой"', () => {
    const r = relaxedSearch(index.ru, 'медный топор большой', undefined)
    expect(r?.without).toBe('большой')
    expect(`${r?.results[0]?.entry.sel} @ ${r?.results[0]?.option.goal.metal}`).toBe(
      'family:tfc_anvil_m_axe_head @ copper',
    )
  })

  test('a one-word query is never relaxed to nothing', () => {
    expect(relaxedSearch(index.ru, 'zzqqxx', undefined)).toBeNull()
  })
})

describe('the browsed metal comes before a starred one', () => {
  test('on the copper page "plate" is the copper plate, though the steel one is starred', () => {
    expect(top('plate', 'en', 'copper', ['tfc:anvil/steel_sheet'])).toBe('family:tfc_anvil_m_sheet @ copper')
  })

  test('without a browsed metal the starred one opens', () => {
    expect(top('plate', 'en', undefined, ['tfc:anvil/steel_sheet'])).toBe('family:tfc_anvil_m_sheet @ steel')
  })
})
