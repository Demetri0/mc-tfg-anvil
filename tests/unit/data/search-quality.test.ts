/**
 * Search relevance on the real data of the newest bundled pack version: queries the way players type them, in the
 * game's own names. A result is "<sel> @ <metal>", the item and the metal it would open.
 */
import { readFileSync } from 'node:fs'
import { metalMatches, relaxedSearch, searchEntries, searchResults } from '../../../src/lib/data/entries'
import { BUNDLED_PACK_VERSIONS } from '../../../src/lib/data/registry'
import { titleLength } from '../../../src/lib/core/search'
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
    // below the knives, or hidden as far weaker matches
    for (const other of ['family:tfc_welding_m_greaves', 'family:tfc_welding_m_shears'])
      expect(rs.indexOf(other) === -1 || rs.indexOf(other) > knife).toBe(true)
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
    const greaves = rs.indexOf('family:tfc_welding_m_greaves')
    expect(rs.indexOf('family:tfc_anvil_m_knife_blade')).toBeGreaterThanOrEqual(0)
    expect(greaves === -1 || greaves > rs.indexOf('family:tfc_anvil_m_knife_blade')).toBe(true)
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
    // Regression: the menu called cast iron "Железо (Iron)"; renamed as in the game, it keeps its old names
    ['железо', ['iron']],
    ['iron', ['iron']],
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

  test('a punctuated query relaxes like a spaced one', () => {
    const spaced = relaxedSearch(index.ru, 'кирка для шахты', 'copper')
    const punctuated = relaxedSearch(index.ru, 'кирка,для,шахты', 'copper')
    expect(punctuated?.without).toBe(spaced?.without)
    expect(punctuated?.results.map((r) => r.entry.sel)).toEqual(spaced?.results.map((r) => r.entry.sel))
    expect(punctuated?.results[0]?.entry.sel).toBe('family:tfc_anvil_m_pickaxe_head')
  })

  test('the dropped words are shown as typed: case and ё kept', () => {
    expect(relaxedSearch(index.en, 'copper axe Huge', undefined)?.without).toBe('Huge')
    expect(relaxedSearch(index.ru, 'кирка для Шахтёры', 'copper')?.without).toBe('для Шахтёры')
  })

  // Regression: a single letter or digit typed after a comma was hidden from the note, which then read "without «»".
  test('a single letter or digit after punctuation is a typed word, shown when dropped', () => {
    const spaced = relaxedSearch(index.ru, 'пластина медь 1 qqq', 'copper')
    expect(relaxedSearch(index.ru, 'пластина,медь,1,qqq', 'copper')?.without).toBe(spaced?.without)
    expect(relaxedSearch(index.ru, 'медный топор,ф', 'copper')?.without).toBe('ф')
  })

  test('a letter split off by an apostrophe is not shown as a dropped word', () => {
    const r = relaxedSearch(index.en, "copper axe Zzqx's", undefined)
    expect(r?.without).toBe('Zzqx')
  })

  test('equal rows tie on the whitespace word count of the title', () => {
    expect(titleLength("Prospector's Pick Head")).toBe(3)
    expect(titleLength('Мокрая бумага-сырец')).toBe(2)
    const ties = search('copper', 'en').filter((r) => r.includes('@ copper'))
    const pick = ties.indexOf('family:tfc_anvil_m_propick_head @ copper')
    const scraping = ties.findIndex((r) => r.startsWith('family:tfc_anvil_m_scraping_knife_blade'))
    expect(pick).toBeGreaterThan(-1)
    expect(scraping).toBeGreaterThan(-1)
    expect(pick).toBeLessThan(scraping)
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

describe('accepted relevance audit proposals', () => {
  test.each([
    ['прут', 'family:tfc_welding_m_longrod'],
    ['плас', 'family:tfc_anvil_m_sheet'],
    ['пластнина', 'family:tfc_anvil_m_sheet'],
    ['стальных пластин', 'family:tfc_anvil_m_sheet'],
    ['бронзовых топоров', 'family:tfc_anvil_m_axe_head'],
    ['кирка из висмутовой бронзы', 'family:tfc_anvil_m_pickaxe_head'],
  ])('kind coverage, typos and inflections: %s', (q, expected) => {
    expect(sel(top(q, 'ru', 'copper'))).toBe(expected)
  })

  test('a starred prefix stays below an unstarred whole word', () => {
    const rs = search('нож', 'ru', undefined, ['tfc:welding/copper_shears']).map(sel)
    expect(rs.indexOf('family:tfc_welding_m_shears')).toBeGreaterThan(
      rs.indexOf('family:tfc_anvil_m_knife_blade'),
    )
  })

  test('a plate stays above a starred double plate that matches less well', () => {
    expect(sel(top('пластина', 'ru', 'copper', ['tfc:welding/copper_doubleplate']))).toBe(
      'family:tfc_anvil_m_sheet',
    )
  })

  test('input-only plate matches far below the best are removed as noise', () => {
    expect(search('пластина').map(sel)).not.toContain('family:tfc_welding_m_helmet')
  })

  test('browsed copper bars lead standalone steel bars', () => {
    expect(top('прутья', 'ru', 'copper')).toMatch(/ @ copper$/)
  })

  test('relaxation removes several dead or joining words and preserves the item', () => {
    const r = relaxedSearch(index.ru, 'кирка для шахты', 'copper')
    expect(r?.without).toBe('для шахты')
    expect(r?.results[0]?.entry.sel).toBe('family:tfc_anvil_m_pickaxe_head')
  })

  test.each([
    ['купроникель', 'cupronickel'],
    ['чугун', 'iron'],
    ['cast iron', 'iron'],
    ['vtlm', 'copper'],
    ['cop', 'copper'],
    ['ста', 'steel'],
  ])('metal aliases, layouts and unique prefixes: %s', (q, expected) => {
    expect(metalMatches(d, q).map((m) => m.key)).toEqual([expected])
  })

  test('an ambiguous metal prefix does not offer an arbitrary metal', () => {
    expect(metalMatches(d, 'ste')).toEqual([])
  })

  test('equal matches prefer more metal options before their original data order', () => {
    const base = index.en.find((e) => e.options.length >= 2)!
    const rare = {
      ...base,
      sel: 'family:rare',
      title: 'Widget',
      options: [base.options[0]!],
      doc: { names: ['Widget'], metals: [[]], extra: [] },
    }
    const common = {
      ...rare,
      sel: 'family:common',
      options: [base.options[0]!, base.options[1]!],
      doc: { names: ['Widget'], metals: [[], []], extra: [] },
    }
    expect(searchResults([rare, common], 'widget', undefined)[0]!.entry.sel).toBe('family:common')
  })
})

describe('synonyms: words a family is known by besides its game name', () => {
  test.each([
    ['лампа', 'family:tfc_anvil_m_lamp'],
    ['лист', 'family:tfc_anvil_m_sheet'],
    ['бур', 'family:tfc_anvil_m_drill'],
    ['скребок', 'family:tfc_anvil_m_scraping_knife_blade'],
    ['кирка', 'family:tfc_anvil_m_pickaxe_head'],
    ['молот', 'family:tfc_anvil_m_hammer_head'],
    ['stick', 'family:tfc_anvil_m_rod'],
  ])('%s finds %s first', (q, sel) => {
    expect(top(q, /[a-z]/.test(q) ? 'en' : 'ru', 'copper')?.split(' @ ')[0]).toBe(sel)
  })
})

test('"iron shovel" is the wrought iron shovel head', () => {
  expect(top('iron shovel', 'en')).toBe('family:tfc_anvil_m_shovel_head @ wrought_iron')
})

test('"tree tap" is the tree tap', () => {
  expect(top('tree tap', 'en')).toBe('recipe:afc:anvil/tree_tap @ copper')
})
