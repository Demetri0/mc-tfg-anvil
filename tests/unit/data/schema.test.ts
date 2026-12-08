import { DatasetSchema, isWeld, nameIn } from '../../../src/lib/data/schema'
import { chainDataset, minimalDataset } from '../../fixtures/datasets'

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

test.each([1, 3])('schema version %s is rejected', (schema) => {
  expect(DatasetSchema.safeParse({ ...minimalDataset(), schema }).success).toBe(false)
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

test('the chain fixture parses as schema 2', () => {
  const d = chainDataset()
  expect(d.schema).toBe(2)
  expect(DatasetSchema.safeParse(d).success).toBe(true)
})

test('a weld pointing at an unknown family is rejected', () => {
  const d = chainDataset()
  d.welds[0]!.family = 'missing'
  const result = DatasetSchema.safeParse(d)
  expect(result.success).toBe(false)
  if (!result.success)
    expect(result.error.issues.some((i) => i.message.includes('unknown family'))).toBe(true)
})

test('recipe tags and localized weld and item metadata survive parsing', () => {
  const d = chainDataset()
  d.recipes[0]!.input.tag = 'forge:blooms'
  d.welds[0]!.inputs[0].kind = { en: 'Ingot' }
  d.items['gtceu:wrought_iron_ingot']!.kind = { en: 'Ingot' }
  const parsed = DatasetSchema.parse(d)
  expect(parsed.recipes[0]!.input.tag).toBe('forge:blooms')
  expect(parsed.welds[0]!.inputs[0].kind).toEqual({ en: 'Ingot' })
  expect(parsed.items['gtceu:wrought_iron_ingot']!.kind).toEqual({ en: 'Ingot' })
})

test('weld metals must be known', () => {
  const d = chainDataset()
  d.welds[0]!.metal = 'missing'
  const result = DatasetSchema.safeParse(d)
  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues.some((i) => i.message.includes('unknown metal'))).toBe(true)
})

test('item metadata may describe an intermediate metal without a metal page', () => {
  const d = chainDataset()
  d.items['tfc:metal/ingot/weak_steel'] = {
    name: { en: 'Weak Steel Ingot' },
    metal: 'weak_steel',
    form: 'ingot',
  }
  expect(DatasetSchema.safeParse(d).success).toBe(true)
})

test.each(['first input', 'second input', 'output', 'item', 'step'])(
  '%s icons must be inside the atlas',
  (location) => {
    const d = chainDataset()
    if (location === 'first input') d.welds[0]!.inputs[0].icon = 8
    if (location === 'second input') d.welds[0]!.inputs[1].icon = 8
    if (location === 'output') d.welds[0]!.output.icon = 8
    if (location === 'item') d.items['gtceu:wrought_iron_ingot']!.icon = 8
    if (location === 'step') d.steps.hit_light!.icon = 8
    const result = DatasetSchema.safeParse(d)
    expect(result.success).toBe(false)
    if (!result.success)
      expect(result.error.issues.some((i) => i.message.includes('outside the atlas'))).toBe(true)
  },
)

test('welds require exactly two localized item inputs', () => {
  const weld = chainDataset().welds[0]!
  for (const inputs of [[], [weld.inputs[0]], [...weld.inputs, weld.inputs[0]], ['a', 'b']]) {
    expect(DatasetSchema.safeParse({ ...chainDataset(), welds: [{ ...weld, inputs }] }).success).toBe(false)
  }
})

test('isWeld distinguishes weld goals from forging recipes', () => {
  const d = chainDataset()
  expect(isWeld(d.welds[0]!)).toBe(true)
  expect(isWeld(d.recipes[0]!)).toBe(false)
})
