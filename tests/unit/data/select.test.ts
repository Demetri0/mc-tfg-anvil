import { dataset } from '../../fixtures/dataset-builder'
import {
  favouriteGoals,
  mainMetals,
  selOf,
  graphOf,
  producerOfGoal,
  siblingsOf,
  resolveSelection,
  elsewhere,
} from '../../../src/lib/data/select'
import { chainBuilder, chainDataset, minimalDataset } from '../../fixtures/datasets'

function twoMetals() {
  return dataset(minimalDataset())
    .metal('bronze', { en: 'Bronze', tier: 2 })
    .family('helmet', { en: 'Helmet', group: 'armor' })
    .item('test:bronze_helmet', { en: 'Bronze Helmet' })
    .recipe('tfc:anvil/bronze_helmet', {
      input: 'tfc:metal/ingot/copper',
      output: 'test:bronze_helmet',
      family: 'helmet',
      metal: 'bronze',
    })
    .build()
}

test('a family resolves to its recipe in the browsed metal', () => {
  expect(resolveSelection(twoMetals(), 'family:helmet', 'bronze')?.id).toBe('tfc:anvil/bronze_helmet')
})

test('a family the browsed metal does not make resolves to nothing, not to another metal', () => {
  expect(resolveSelection(twoMetals(), 'family:helmet', 'copper')).toBeNull()
})

// Regression: a metal family's card stayed open when browsing Other.
test('a family with metals resolves to nothing on the Other page', () => {
  const d = minimalDataset()
  const selected = `family:${d.families[0]!.key}`
  expect(resolveSelection(d, selected, 'copper', 'other')).toBeNull()
  // The address keeps the selected item even when its card is hidden.
  expect(resolveSelection(d, selected, 'copper')).toBe(d.recipes[0])
})

test('resolveSelection returns the chestplate weld for recipe:tfc:welding/wrought_iron_chestplate', () => {
  const d = chainDataset()
  expect(resolveSelection(d, 'recipe:tfc:welding/wrought_iron_chestplate', 'wrought_iron')).toBe(
    d.welds.at(-1),
  )
  expect(resolveSelection(d, 'family:chestplate', 'wrought_iron')).toBe(d.welds.at(-1))
})

test('a recipe without a family shows only on its own page and in Favourites', () => {
  // Regression: a standalone recipe (the red steel bucket, the paper) stayed open on every metal page
  const d = dataset(twoMetals())
    .item('test:copper_tap', { en: 'Copper Tap' })
    .recipe('tfc:anvil/copper_tap', {
      input: 'minecraft:copper_ingot',
      output: 'test:copper_tap',
      metal: 'copper',
    })
    .build()
  expect(resolveSelection(d, 'recipe:tfc:anvil/copper_tap', 'copper', 'tool')?.id).toBe(
    'tfc:anvil/copper_tap',
  )
  expect(resolveSelection(d, 'recipe:tfc:anvil/copper_tap', 'bronze', 'tool')).toBeNull()
  expect(resolveSelection(d, 'recipe:tfc:anvil/copper_tap', 'copper', 'other')).toBeNull()
  expect(resolveSelection(d, 'recipe:tfc:anvil/copper_tap', 'bronze', 'fav')?.id).toBe('tfc:anvil/copper_tap')
  expect(resolveSelection(d, 'recipe:afc:anvil/tree_tap', 'bronze', 'other')?.id).toBe('afc:anvil/tree_tap')
  expect(resolveSelection(d, 'recipe:afc:anvil/tree_tap', 'bronze', 'tool')).toBeNull()
  // without a page it is the recipe itself, wherever it is browsed (the address keeps it)
  expect(resolveSelection(d, 'recipe:tfc:anvil/copper_tap', 'bronze')?.id).toBe('tfc:anvil/copper_tap')
})

test('siblingsOf(bolt from ingot) = [bolt from rod]', () => {
  const d = chainDataset()
  const bolt = d.recipes.find((r) => r.id.endsWith('bolt_from_ingot'))!
  expect(siblingsOf(d, bolt)).toEqual([d.recipes.find((r) => r.id.endsWith('bolt_from_rod'))])
  expect(producerOfGoal(bolt)).toMatchObject({ kind: 'forge', metal: 'wrought_iron' })
})

test('graphOf is memoised per dataset object and adapts weld inputs', () => {
  const d = chainDataset()
  expect(graphOf(d)).toBe(graphOf(d))
  expect(graphOf(d)).not.toBe(graphOf(chainDataset()))
  expect(producerOfGoal(d.welds[0]!)).toMatchObject({
    kind: 'weld',
    inputs: ['gtceu:wrought_iron_ingot', 'gtceu:wrought_iron_ingot'],
  })
})

test('siblings exclude another metal even when its canonical output is shared', () => {
  const d = chainBuilder(chainDataset())
    .metal('copper', { en: 'Copper', tier: 1 })
    .recipe('test:copper_bolt', {
      input: 'gtceu:wrought_iron_ingot',
      output: 'tfc:metal/bolt/wrought_iron',
      metal: 'copper',
      sameOutputAs: 'tfc:anvil/wrought_iron_bolt_from_ingot',
    })
    .build()
  const bolt = d.recipes.find((r) => r.id.endsWith('bolt_from_ingot'))!
  expect(siblingsOf(d, bolt).map((g) => g.id)).toEqual(['tfc:anvil/wrought_iron_bolt_from_rod'])
})

test('favourites preserve id order, skip unknown ids and select families or standalone goals', () => {
  const d = minimalDataset()
  expect(favouriteGoals(d, [d.recipes[1]!.id, 'missing', d.recipes[0]!.id])).toEqual([
    d.recipes[1],
    d.recipes[0],
  ])
  expect(selOf(d.recipes[0]!)).toBe('family:pickaxe_head')
  expect(selOf(d.recipes[1]!)).toBe('recipe:afc:anvil/tree_tap')
})

test('main metals are the browsable ones marked main, in dataset order', () => {
  const d = dataset(twoMetals())
    .metal('copper', { en: 'Copper', tier: 1, main: true })
    .metal('bronze', { en: 'Bronze', tier: 2, main: true })
    .metal('tin', { en: 'Tin', tier: 1, main: true }) // no recipes: not browsable
    .build()
  expect(mainMetals(d).map((x) => x.key)).toEqual(['copper', 'bronze'])
  expect(mainMetals(twoMetals())).toEqual([])
})

// Regression: counted forging inputs were priced as a single unit.
test('a counted input is one producer input per unit', () => {
  const d = chainBuilder(chainDataset())
    .item('x', { en: 'Input' })
    .item('test:counted', { en: 'Counted' })
    .recipe('test:counted', { input: 'x', inputCount: 2, output: 'test:counted' })
    .build()
  expect(producerOfGoal(d.recipes.find((r) => r.id === 'test:counted')!).inputs).toEqual(['x', 'x'])
})

test('a family item on the Other page is made from its metal', () => {
  const d = minimalDataset()
  const goal = d.recipes[0]!
  expect(elsewhere(d, `family:${goal.family}`, goal.metal, 'other')).toEqual({
    madeFrom: d.metals.find((x) => x.key === goal.metal),
    item: goal.output.name,
  })
})

test('a family the browsed metal does not make is not in that metal', () => {
  const d = twoMetals()
  expect(elsewhere(d, 'family:helmet', 'copper', 'tool')).toEqual({
    notIn: d.metals.find((x) => x.key === 'copper'),
    item: { en: 'Helmet' },
  })
})

test('an item with a card here has nothing elsewhere', () => {
  expect(elsewhere(twoMetals(), 'family:helmet', 'bronze', 'armor')).toBeNull()
})
