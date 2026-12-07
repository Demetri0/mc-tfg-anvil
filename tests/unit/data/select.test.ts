import { chainOf, resolveSelection } from '../../../src/lib/data/select'
import { bloomDataset, minimalDataset } from '../../fixtures/datasets'

function twoMetals() {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze' }, tier: 2 })
  d.families.push({ key: 'helmet', name: { en: 'Helmet' }, group: 'armor' })
  d.recipes.push({
    ...d.recipes[0]!,
    id: 'tfc:anvil/bronze_helmet',
    family: 'helmet',
    metal: 'bronze',
    group: 'armor',
  })
  return d
}

test('a family resolves to its recipe in the browsed metal', () => {
  expect(resolveSelection(twoMetals(), 'family:helmet', 'bronze')?.id).toBe('tfc:anvil/bronze_helmet')
})

test('a family the browsed metal does not make resolves to nothing, not to another metal', () => {
  expect(resolveSelection(twoMetals(), 'family:helmet', 'copper')).toBeNull()
})

describe('chainOf: the anvil stages before a recipe', () => {
  const byId = (d: ReturnType<typeof bloomDataset>, id: string) => d.recipes.find((r) => r.id === id)!
  const ids = (rs: { id: string }[]) => rs.map((r) => r.id)

  test('walks back while the input is made on the anvil, earliest stage first', () => {
    const d = bloomDataset()
    expect(ids(chainOf(d, byId(d, 'tfc:anvil/wrought_iron_rod')))).toEqual([
      'tfc:anvil/refined_iron_bloom',
      'tfc:anvil/wrought_iron_from_bloom',
    ])
    expect(ids(chainOf(d, byId(d, 'tfc:anvil/wrought_iron_from_bloom')))).toEqual([
      'tfc:anvil/refined_iron_bloom',
    ])
  })

  test('a recipe whose input is not made on the anvil has no earlier stages', () => {
    const d = bloomDataset()
    expect(chainOf(d, byId(d, 'tfc:anvil/refined_iron_bloom'))).toEqual([])
    expect(chainOf(d, byId(d, 'tfc:anvil/copper_pickaxe_head'))).toEqual([])
  })

  test('a loop in the data ends the chain instead of hanging', () => {
    const d = bloomDataset()
    // a made-up recipe that turns the ingot back into a raw bloom
    d.recipes.push({
      ...byId(d, 'tfc:anvil/refined_iron_bloom'),
      id: 'x:anvil/loop',
      input: { item: 'gtceu:wrought_iron_ingot', name: { en: 'Ingot' } },
      output: { item: 'tfc:raw_iron_bloom', name: { en: 'Raw' }, count: 1 },
    })
    expect(ids(chainOf(d, byId(d, 'tfc:anvil/wrought_iron_rod')))).toEqual([
      'x:anvil/loop',
      'tfc:anvil/refined_iron_bloom',
      'tfc:anvil/wrought_iron_from_bloom',
    ])
  })

  test('when several recipes make the input, the one with the fewest stages is used', () => {
    const d = bloomDataset()
    // a second way to the ingot, straight from scrap (not made on the anvil): one stage instead of two
    d.recipes.push({
      ...byId(d, 'tfc:anvil/wrought_iron_from_bloom'),
      id: 'x:anvil/ingot_from_scrap',
      input: { item: 'x:scrap', name: { en: 'Scrap' } },
    })
    expect(ids(chainOf(d, byId(d, 'tfc:anvil/wrought_iron_rod')))).toEqual(['x:anvil/ingot_from_scrap'])
  })
})
