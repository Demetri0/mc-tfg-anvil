import { groupEntries, searchEntries, searchResults } from '../../../src/lib/data/entries'
import { isWeld } from '../../../src/lib/data/schema'
import { chainDataset } from '../../fixtures/datasets'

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
