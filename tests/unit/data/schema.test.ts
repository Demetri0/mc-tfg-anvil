import { dataset } from '../../fixtures/dataset-builder'
import { DatasetSchema, isWeld, nameIn, type Dataset } from '../../../src/lib/data/schema'
import { DataLoadError, validateDataset } from '../../../src/lib/data/source'
import { chainBuilder, chainDataset, minimalDataset } from '../../fixtures/datasets'

test('the minimal dataset parses', () => {
  expect(DatasetSchema.safeParse(minimalDataset()).success).toBe(true)
})

test('icons and russian names are optional', () => {
  const d = dataset(minimalDataset()).json()
  delete d.icons
  delete d.anvils
  d.metals[0]!.name = { en: 'Copper' }
  delete d.metals[0]!.icon
  delete d.recipes[0]!.output.icon
  d.steps = {}
  expect(DatasetSchema.safeParse(d).success).toBe(true)
})

test('an unknown rule is rejected', () => {
  const d = dataset(minimalDataset()).json()
  d.recipes[0]!.rules = ['twist_last']
  expect(DatasetSchema.safeParse(d).success).toBe(false)
})

test.each([1, 3])('schema version %s is rejected', (schema) => {
  expect(DatasetSchema.safeParse({ ...minimalDataset(), schema }).success).toBe(false)
})

test('a recipe pointing at a missing family or metal is rejected', () => {
  const d = dataset(minimalDataset()).json()
  d.recipes[0]!.family = 'axe_head'
  expect(DatasetSchema.safeParse(d).success).toBe(false)
  const e = dataset(minimalDataset()).json()
  e.recipes[0]!.metal = 'unobtainium'
  expect(DatasetSchema.safeParse(e).success).toBe(false)
})

test('an icon index outside the atlas is rejected', () => {
  const d = dataset(minimalDataset()).json()
  d.recipes[0]!.output.icon = 8
  expect(DatasetSchema.safeParse(d).success).toBe(false)
})

test('nameIn falls back to english', () => {
  expect(nameIn({ en: 'Copper', ru: 'медь' }, 'ru')).toBe('медь')
  expect(nameIn({ en: 'Copper' }, 'ru')).toBe('Copper')
  expect(nameIn({ en: 'Copper', ru: 'медь' }, 'en')).toBe('Copper')
})

test('an input may carry its form and icon', () => {
  const d = dataset(minimalDataset()).json()
  d.recipes[0]!.input = { ...d.recipes[0]!.input, kind: { en: 'Ingot', ru: 'Слиток' }, icon: 3 }
  expect(DatasetSchema.safeParse(d).success).toBe(true)
  d.recipes[0]!.input.icon = 99
  expect(DatasetSchema.safeParse(d).success).toBe(false)
})

test('anvils by tier are optional and their icons are range-checked', () => {
  const d = dataset(minimalDataset()).json()
  d.anvils = { '1': { item: 'tfc:metal/anvil/copper', name: { en: 'Copper Anvil' }, icon: 0 } }
  expect(DatasetSchema.safeParse(d).success).toBe(true)
  d.anvils['1']!.icon = 99
  expect(DatasetSchema.safeParse(d).success).toBe(false)
})

test('the chain fixture parses as schema 2', () => {
  const d = chainBuilder(chainDataset()).json()
  expect(d.schema).toBe(2)
  expect(DatasetSchema.safeParse(d).success).toBe(true)
})

test('a weld pointing at an unknown family is rejected', () => {
  const d = chainBuilder(chainDataset()).json()
  d.welds[0]!.family = 'missing'
  const result = DatasetSchema.safeParse(d)
  expect(result.success).toBe(false)
  expect(result.error?.issues.some((i) => i.message.includes('unknown family'))).toBe(true)
})

test('recipe tags and localized weld and item metadata survive parsing', () => {
  const d = chainBuilder(chainDataset()).json()
  d.recipes[0]!.input.tag = 'forge:blooms'
  d.welds[0]!.inputs[0].kind = { en: 'Ingot' }
  d.items['gtceu:wrought_iron_ingot']!.kind = { en: 'Ingot' }
  const parsed = DatasetSchema.parse(d)
  expect(parsed.recipes[0]!.input.tag).toBe('forge:blooms')
  expect(parsed.welds[0]!.inputs[0].kind).toEqual({ en: 'Ingot' })
  expect(parsed.items['gtceu:wrought_iron_ingot']!.kind).toEqual({ en: 'Ingot' })
})

test('weld metals must be known', () => {
  const d = chainBuilder(chainDataset()).json()
  d.welds[0]!.metal = 'missing'
  const result = DatasetSchema.safeParse(d)
  expect(result.success).toBe(false)
  expect(result.error?.issues.some((i) => i.message.includes('unknown metal'))).toBe(true)
})

test('item metadata may describe an intermediate metal without a metal page', () => {
  const d = chainBuilder(chainDataset()).json()
  d.items['tfc:metal/ingot/weak_steel'] = {
    name: { en: 'Weak Steel Ingot' },
    metal: 'weak_steel',
    form: 'ingot',
  }
  expect(DatasetSchema.safeParse(d).success).toBe(true)
})

test.each([
  ['first input', (d: Dataset): void => void (d.welds[0]!.inputs[0].icon = 8)],
  ['second input', (d: Dataset): void => void (d.welds[0]!.inputs[1].icon = 8)],
  ['output', (d: Dataset): void => void (d.welds[0]!.output.icon = 8)],
  ['item', (d: Dataset): void => void (d.items['gtceu:wrought_iron_ingot']!.icon = 8)],
  ['step', (d: Dataset): void => void (d.steps.hit_light!.icon = 8)],
] as const)('%s icons must be inside the atlas', (_where, breakIt) => {
  const d = chainBuilder(chainDataset()).json()
  breakIt(d)
  const result = DatasetSchema.safeParse(d)
  expect(result.success).toBe(false)
  expect(result.error?.issues.some((i) => i.message.includes('outside the atlas'))).toBe(true)
})

test('welds require exactly two localized item inputs', () => {
  const weld = chainDataset().welds[0]!
  for (const inputs of [[], [weld.inputs[0]], [...weld.inputs, weld.inputs[0]], ['a', 'b']]) {
    expect(DatasetSchema.safeParse({ ...chainDataset(), welds: [{ ...weld, inputs }] }).success).toBe(false)
  }
})

test('isWeld distinguishes weld goals from forging recipes', () => {
  const d = chainBuilder(chainDataset()).json()
  expect(isWeld(d.welds[0]!)).toBe(true)
  expect(isWeld(d.recipes[0]!)).toBe(false)
})

// Regression: malformed source data loaded despite ambiguous goals and missing item references.
test.each([
  [
    'duplicate goal ids across recipes and welds are refused',
    (d: Dataset) => {
      d.welds[0]!.id = d.recipes[0]!.id
    },
    'welds.0.id',
  ],
  [
    'an input item missing from items is refused',
    (d: Dataset) => {
      d.recipes[0]!.input.item = 'test:missing'
    },
    'recipes.0.input.item',
  ],
  [
    'an output item missing from items is refused',
    (d: Dataset) => {
      d.welds[0]!.output.item = 'test:missing'
    },
    'welds.0.output.item',
  ],
  [
    'two goals of one family and metal are refused',
    (d: Dataset) => {
      d.recipes[0]!.family = d.welds[0]!.family
    },
    'welds.0.family',
  ],
  [
    'duplicate metal keys are refused',
    (d: Dataset) => {
      d.metals.push({ ...d.metals[0]! })
    },
    'metals.1.key',
  ],
  [
    'duplicate family keys are refused',
    (d: Dataset) => {
      d.families.push({ ...d.families[0]! })
    },
    'families.3.key',
  ],
] as const)('%s', (_name, defect, path) => {
  const d = chainBuilder(chainDataset()).json()
  defect(d)
  expect(() => validateDataset(d)).toThrow(DataLoadError)
  expect(() => validateDataset(d)).toThrow(
    expect.objectContaining({ kind: 'schema', message: expect.stringContaining(path) }),
  )
})

test('a counted input is accepted', () => {
  const d = chainBuilder(chainDataset()).json()
  d.recipes[0]!.input.count = 2
  expect(validateDataset(d).recipes[0]!.input.count).toBe(2)
})

// Regression: loaded data could change after a cached lookup, leaving stale results.
test('a loaded dataset is frozen', () => {
  const d = validateDataset(minimalDataset())
  const assertFrozen = (value: unknown, path = 'dataset'): void => {
    if (value === null || typeof value !== 'object') return
    expect(Object.isFrozen(value), path).toBe(true)
    for (const [key, child] of Object.entries(value)) assertFrozen(child, `${path}.${key}`)
  }
  assertFrozen(d)
  expect(() => {
    d.recipes[0]!.output.name.en = 'Changed'
  }).toThrow(TypeError)
  expect(() => {
    d.recipes[0] = d.recipes[1]!
  }).toThrow(TypeError)
  expect(() => {
    d.metals.push(d.metals[0]!)
  }).toThrow(TypeError)
})
