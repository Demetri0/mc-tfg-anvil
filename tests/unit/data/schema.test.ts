import { DatasetSchema, nameIn } from '../../../src/lib/data/schema'
import { minimalDataset } from '../../fixtures/datasets'

test('the minimal dataset parses', () => {
  expect(DatasetSchema.safeParse(minimalDataset()).success).toBe(true)
})

test('icons and russian names are optional', () => {
  const d = minimalDataset()
  delete d.icons
  delete d.anvils
  d.metals[0]!.name = { en: 'Copper' }
  delete d.metals[0]!.icon
  delete d.recipes[0]!.output.icon
  d.steps = {}
  expect(DatasetSchema.safeParse(d).success).toBe(true)
})

test('an unknown rule is rejected', () => {
  const d = minimalDataset()
  d.recipes[0]!.rules = ['twist_last']
  expect(DatasetSchema.safeParse(d).success).toBe(false)
})

test('an unknown schema version is rejected', () => {
  expect(DatasetSchema.safeParse({ ...minimalDataset(), schema: 2 }).success).toBe(false)
})

test('a recipe pointing at a missing family or metal is rejected', () => {
  const d = minimalDataset()
  d.recipes[0]!.family = 'axe_head'
  expect(DatasetSchema.safeParse(d).success).toBe(false)
  const e = minimalDataset()
  e.recipes[0]!.metal = 'unobtainium'
  expect(DatasetSchema.safeParse(e).success).toBe(false)
})

test('an icon index outside the atlas is rejected', () => {
  const d = minimalDataset()
  d.recipes[0]!.output.icon = 8
  expect(DatasetSchema.safeParse(d).success).toBe(false)
})

test('nameIn falls back to english', () => {
  expect(nameIn({ en: 'Copper', ru: 'медь' }, 'ru')).toBe('медь')
  expect(nameIn({ en: 'Copper' }, 'ru')).toBe('Copper')
  expect(nameIn({ en: 'Copper', ru: 'медь' }, 'en')).toBe('Copper')
})

test('an input may carry its form and icon', () => {
  const d = minimalDataset()
  d.recipes[0]!.input = { ...d.recipes[0]!.input, kind: { en: 'Ingot', ru: 'Слиток' }, icon: 3 }
  expect(DatasetSchema.safeParse(d).success).toBe(true)
  d.recipes[0]!.input.icon = 99
  expect(DatasetSchema.safeParse(d).success).toBe(false)
})

test('anvils by tier are optional and their icons are range-checked', () => {
  const d = minimalDataset()
  d.anvils = { '1': { item: 'tfc:metal/anvil/copper', name: { en: 'Copper Anvil' }, icon: 0 } }
  expect(DatasetSchema.safeParse(d).success).toBe(true)
  d.anvils['1']!.icon = 99
  expect(DatasetSchema.safeParse(d).success).toBe(false)
})
