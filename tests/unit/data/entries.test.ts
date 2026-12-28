import { dataset } from '../../fixtures/dataset-builder'
import {
  favouriteEntries,
  favouriteResults,
  groupEntries,
  makingGoals,
  searchEntries,
  searchResults,
} from '../../../src/lib/data/entries'
import { isWeld } from '../../../src/lib/data/schema'
import { minimalDataset, chainDataset, chainBuilder, pickerDataset } from '../../fixtures/datasets'

test('picker entries for wrought iron armor include Chestplate', () => {
  const d = chainBuilder(chainDataset()).family('chestplate', { en: 'Chestplate', group: 'armor' }).build()
  expect(groupEntries(d, 'en', 'armor', 'wrought_iron').find((e) => e.title === 'Chestplate')?.goal.id).toBe(
    'tfc:welding/wrought_iron_chestplate',
  )
})

test('search finds chestplate and its entry is a weld', () => {
  const results = searchResults(searchEntries(chainDataset(), 'en'), 'chestplate', 'wrought_iron')
  expect(isWeld(results[0]!.option.goal)).toBe(true)
})

test('weld-only metals and standalone welds are browsable and searchable by both inputs', () => {
  const base = chainDataset()
  const d = chainBuilder(base)
    .withoutGoals(...base.recipes.map((r) => r.id), 'tfc:welding/wrought_iron_chestplate')
    .weld('tfc:welding/wrought_iron_chestplate', {
      inputs: ['tfc:metal/unfinished_chestplate/wrought_iron', 'tfc:metal/double_sheet/wrought_iron'],
      output: base.welds.at(-1)!.output.item,
      metal: 'wrought_iron',
      group: 'armor',
    })
    .build()
  const weld = d.welds.at(-1)!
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
  const d = dataset(minimalDataset())
    .metal('bronze', { en: 'Bronze', tier: 2 })
    .item('test:bronze_pickaxe', { en: 'Bronze Pickaxe Head' })
    .recipe('test:bronze_pickaxe', {
      input: 'tfc:metal/ingot/copper',
      output: 'test:bronze_pickaxe',
      family: 'pickaxe_head',
      metal: 'bronze',
    })
    .withoutGoals('afc:anvil/tree_tap')
    .recipe('afc:anvil/tree_tap', {
      input: 'minecraft:copper_ingot',
      output: 'afc:tree_tap',
      outputName: { en: 'Pickaxe' },
    })
    .build()
  const starred = d.recipes.find((r) => r.id === 'test:bronze_pickaxe')!
  const exact = d.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!
  const entries = searchEntries(d, 'en')
  expect(favouriteResults(entries, ['missing', starred.id, exact.id]).map((r) => r.option.goal.id)).toEqual([
    starred.id,
    exact.id,
  ])
  expect(searchResults(entries, 'pickaxe', 'copper')[0]!.option.goal.id).toBe(exact.id)
  // owner's decision: a favourite rises among comparable matches, never above a better one
  const starredRun = searchResults(entries, 'pickaxe', undefined, [starred.id])
  expect(starredRun[0]!.option.goal.id).toBe(exact.id)
  expect(starredRun.find((r) => r.entry.options.some((o) => o.goal === starred))!.option.goal).toBe(starred)
  expect(searchResults(entries, 'unmatchablexyz', 'copper', [starred.id])).toEqual([])
})

test('a metal named in the query wins over a starred metal of the same item', () => {
  const d = dataset(minimalDataset())
    .metal('bronze', { en: 'Bronze', tier: 2, icon: 1 })
    .item('tfc:metal/ingot/bronze', { en: 'Bronze Ingot' })
    .item('test:bronze_thing', { en: 'Bronze Thing' })
    .recipe('test:bronze_variant', {
      input: 'tfc:metal/ingot/bronze',
      output: 'test:bronze_thing',
      family: 'pickaxe_head',
      metal: 'bronze',
    })
    .build()
  const copper = d.recipes[0]!
  const bronze = d.recipes.find((r) => r.id === 'test:bronze_variant')!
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
  const d = chainBuilder(chainDataset())
    .metal('black_steel', { en: 'Black Steel', tier: 5 })
    .item('tfc:metal/ingot/high_carbon_black_steel', { en: 'High Carbon Black Steel Ingot' })
    .item('tfc:metal/ingot/black_steel', { en: 'Black Steel Ingot', metal: 'black_steel', form: 'ingot' })
    .item('tfc:metal/ingot/weak_steel', { en: 'Weak Steel Ingot' })
    .item('tfc:metal/ingot/pig_iron', { en: 'Pig Iron Ingot' })
    .weld('tfg:welding/high_carbon_black_steel_ingot', {
      inputs: ['tfc:metal/ingot/weak_steel', 'tfc:metal/ingot/pig_iron'],
      output: 'tfc:metal/ingot/high_carbon_black_steel',
      tier: 4,
      metal: 'black_steel',
      group: 'part',
    })
    .recipe('tfc:anvil/black_steel_ingot', {
      input: 'tfc:metal/ingot/high_carbon_black_steel',
      output: 'tfc:metal/ingot/black_steel',
      tier: 4,
      metal: 'black_steel',
      group: 'part',
    })
    .build()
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
