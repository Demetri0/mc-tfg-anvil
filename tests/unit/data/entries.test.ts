import {
  favouriteEntries,
  favouriteResults,
  groupEntries,
  makingGoals,
  searchEntries,
  searchResults,
} from '../../../src/lib/data/entries'
import { isWeld } from '../../../src/lib/data/schema'
import { minimalDataset, chainDataset, pickerDataset } from '../../fixtures/datasets'

test('picker entries for wrought iron armor include Chestplate', () => {
  const d = chainDataset()
  d.families.find((f) => f.key === 'chestplate')!.name = { en: 'Chestplate' }
  expect(groupEntries(d, 'en', 'armor', 'wrought_iron').find((e) => e.title === 'Chestplate')?.goal.id).toBe(
    'tfc:welding/wrought_iron_chestplate',
  )
})

test('search finds chestplate and its entry is a weld', () => {
  const results = searchResults(searchEntries(chainDataset(), 'en'), 'chestplate', 'wrought_iron')
  expect(isWeld(results[0]!.option.goal)).toBe(true)
})

test('weld-only metals and standalone welds are browsable and searchable by both inputs', () => {
  const d = chainDataset()
  d.recipes = []
  const weld = d.welds.at(-1)!
  delete weld.family
  const entry = groupEntries(d, 'en', 'armor', 'wrought_iron').find((e) => e.goal === weld)
  expect(entry?.sel).toBe(`recipe:${weld.id}`)
  const results = searchResults(searchEntries(d, 'en'), 'unfinished chestplate', 'wrought_iron')
  expect(results.some((r) => r.option.goal === weld)).toBe(true)
})

test('favourite entries use output names and preserve favourites order', () => {
  const d = minimalDataset()
  expect(favouriteEntries(d, 'en', ['missing', d.recipes[0]!.id, d.recipes[1]!.id])).toEqual([
    {
      goal: d.recipes[0],
      sel: 'family:pickaxe_head',
      title: 'Copper Pickaxe Head',
      alt: undefined,
      group: 'tool',
    },
    {
      goal: d.recipes[1],
      sel: 'recipe:afc:anvil/tree_tap',
      title: 'Tree Tap',
      alt: undefined,
      group: 'other',
    },
  ])
})

test('favourite results select the starred option, and an exact name still beats it', () => {
  const d = minimalDataset()
  const starred = { ...d.recipes[0]!, id: 'test:bronze_pickaxe', metal: 'bronze' }
  d.recipes.push(starred)
  d.recipes[1]!.output.name = { en: 'Pickaxe' }
  const entries = searchEntries(d, 'en')
  expect(
    favouriteResults(entries, ['missing', starred.id, d.recipes[1]!.id]).map((r) => r.option.goal.id),
  ).toEqual([starred.id, d.recipes[1]!.id])
  expect(searchResults(entries, 'pickaxe', 'copper')[0]!.option.goal.id).toBe(d.recipes[1]!.id)
  // owner's decision: a favourite rises among comparable matches, never above a better one
  const starredRun = searchResults(entries, 'pickaxe', undefined, [starred.id])
  expect(starredRun[0]!.option.goal.id).toBe(d.recipes[1]!.id)
  expect(starredRun.find((r) => r.entry.options.some((o) => o.goal === starred))!.option.goal).toBe(starred)
  expect(searchResults(entries, 'unmatchablexyz', 'copper', [starred.id])).toEqual([])
})

test('a metal named in the query wins over a starred metal of the same item', () => {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze' }, tier: 2, icon: 1 })
  const copper = d.recipes[0]!
  const bronze = {
    ...copper,
    id: 'test:bronze_variant',
    metal: 'bronze',
    input: { item: 'tfc:metal/ingot/bronze', name: { en: 'Bronze Ingot' } },
    output: { ...copper.output, name: { en: 'Bronze Thing' } },
  }
  d.recipes.push(bronze)
  const entries = searchEntries(d, 'en')
  const named = searchResults(entries, 'copper', undefined, [bronze.id]).find((r) =>
    r.entry.options.some((o) => o.goal === bronze),
  )!
  expect(named.option.goal).toBe(copper)
  const plain = searchResults(entries, 'bronze', undefined, [bronze.id])[0]!
  expect(plain.option.goal).toBe(bronze)
})

test('making the metal lists the bloom steps of wrought iron, producers first', () => {
  const d = chainDataset()
  expect(makingGoals(d, 'wrought_iron').map((g) => g.id)).toEqual([
    'tfc:anvil/refined_iron_bloom',
    'tfc:anvil/wrought_iron_from_bloom',
  ])
  expect(makingGoals(minimalDataset(), 'copper')).toEqual([])
  expect(makingGoals(d, undefined)).toEqual([])
})

test('making the metal follows a weld that makes the ingot material', () => {
  const d = chainDataset()
  d.metals.push({ key: 'black_steel', name: { en: 'Black Steel' }, tier: 5 })
  const hc = {
    item: 'tfc:metal/ingot/high_carbon_black_steel',
    name: { en: 'High Carbon Black Steel Ingot' },
  }
  d.items[hc.item] = { name: hc.name }
  d.items['tfc:metal/ingot/black_steel'] = {
    name: { en: 'Black Steel Ingot' },
    metal: 'black_steel',
    form: 'ingot',
  }
  d.welds.push({
    id: 'tfg:welding/high_carbon_black_steel_ingot',
    inputs: [
      { item: 'tfc:metal/ingot/weak_steel', name: { en: 'Weak Steel Ingot' } },
      { item: 'tfc:metal/ingot/pig_iron', name: { en: 'Pig Iron Ingot' } },
    ],
    output: { ...hc, count: 1 },
    tier: 4,
    metal: 'black_steel',
    group: 'part',
  })
  d.recipes.push({
    id: 'tfc:anvil/black_steel_ingot',
    rules: ['hit_last'],
    tier: 4,
    input: hc,
    output: { item: 'tfc:metal/ingot/black_steel', name: { en: 'Black Steel Ingot' }, count: 1 },
    metal: 'black_steel',
    group: 'part',
  })
  expect(makingGoals(d, 'black_steel').map((g) => g.id)).toEqual([
    'tfg:welding/high_carbon_black_steel_ingot',
    'tfc:anvil/black_steel_ingot',
  ])
})

test.each(['медь кирка', 'медный кирка'])('«%s» finds only the copper pickaxe head', (q) => {
  const d = pickerDataset()
  expect(searchResults(searchEntries(d, 'ru'), q, undefined, []).map((r) => r.option.goal.id)).toEqual([
    'tfc:anvil/copper_pickaxe_head',
  ])
})
