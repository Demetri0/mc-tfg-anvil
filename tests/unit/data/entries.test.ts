import {
  favouriteEntries,
  favouriteResults,
  groupEntries,
  searchEntries,
  searchResults,
} from '../../../src/lib/data/entries'
import { isWeld } from '../../../src/lib/data/schema'
import { minimalDataset, chainDataset } from '../../fixtures/datasets'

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
  expect(favouriteEntries(d, 'en', ['missing', d.recipes[0]!.id, d.recipes[1]!.id])).toEqual(
    d.recipes.map((goal) => ({
      goal,
      sel: goal.family ? `family:${goal.family}` : `recipe:${goal.id}`,
      title: goal.output.name.en,
      alt: undefined,
      group: goal.group,
    })),
  )
})

test('favourite results select the starred option and outrank stronger matches', () => {
  const d = minimalDataset()
  const starred = { ...d.recipes[0]!, id: 'test:bronze_pickaxe', metal: 'bronze' }
  d.recipes.push(starred)
  d.recipes[1]!.output.name = { en: 'Pickaxe' }
  const entries = searchEntries(d, 'en')
  expect(
    favouriteResults(entries, ['missing', starred.id, d.recipes[1]!.id]).map((r) => r.option.goal.id),
  ).toEqual([starred.id, d.recipes[1]!.id])
  expect(searchResults(entries, 'pickaxe', 'copper')[0]!.option.goal.id).toBe(d.recipes[1]!.id)
  expect(searchResults(entries, 'pickaxe', 'copper', [starred.id])[0]!.option.goal).toBe(starred)
  expect(searchResults(entries, 'unmatchablexyz', 'copper', [starred.id])).toEqual([])
})

test('a metal named in the query wins over a starred metal of the same item', () => {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze' }, tier: 2, icon: 1 })
  const copper = d.recipes[0]!
  const bronze = { ...copper, id: 'test:bronze_variant', metal: 'bronze' }
  d.recipes.push(bronze)
  const entries = searchEntries(d, 'en')
  const named = searchResults(entries, 'copper', undefined, [bronze.id]).find((r) =>
    r.entry.options.some((o) => o.goal === bronze),
  )!
  expect(named.option.goal).toBe(copper)
  const plain = searchResults(entries, 'bronze', undefined, [bronze.id])[0]!
  expect(plain.option.goal).toBe(bronze)
})
