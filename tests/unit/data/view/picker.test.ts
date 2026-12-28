import { pickerView } from '../../../../src/lib/data/view/picker'
import { dataset } from '../../../fixtures/dataset-builder'
import { chainBuilder, chainDataset, pickerDataset } from '../../../fixtures/datasets'

const copper = 'tfc:anvil/copper_pickaxe_head'
const bronze = 'tfc:anvil/bronze_pickaxe_head'
const other = 'afc:anvil/tree_tap'

test('favourites follow the page and group by metal before metal-less goals', () => {
  const d = pickerDataset()
  const ids = [other, bronze, copper, 'missing']
  const fav = pickerView(d, { kind: 'fav', metal: undefined }, null, ids, 'en')
  expect(fav.favourites.map((e) => e.goal.id)).toEqual([other, bronze, copper])
  expect(fav.favouriteGroups.map((g) => [g.key, g.items.map((e) => e.goal.id)])).toEqual([
    ['copper', [copper]],
    ['bronze', [bronze]],
    ['other', [other]],
  ])
  expect(
    pickerView(d, { kind: 'metal', metal: 'copper' }, null, ids, 'en').favourites.map((e) => e.goal.id),
  ).toEqual([copper])
  expect(
    pickerView(d, { kind: 'other', metal: undefined }, null, ids, 'en').favourites.map((e) => e.goal.id),
  ).toEqual([other])
})

test('selection is pressed only for the selected family in the page metal', () => {
  const d = pickerDataset()
  const view = pickerView(
    d,
    { kind: 'metal', metal: 'copper' },
    { kind: 'family', key: 'pickaxe_head' },
    [],
    'en',
  )
  expect(
    view.inputGroups.flatMap((g) => g.cats.flatMap((c) => c.items)).map((e) => [e.goal.id, e.pressed]),
  ).toEqual([
    [copper, true],
    ['tfc:anvil/copper_sword_blade', false],
  ])
})

test('making goals keep working order and are excluded from input categories', () => {
  const d = chainDataset()
  const view = pickerView(d, { kind: 'metal', metal: 'wrought_iron' }, null, [], 'en')
  expect(view.making.map((e) => e.goal.id)).toEqual([
    'tfc:anvil/refined_iron_bloom',
    'tfc:anvil/wrought_iron_from_bloom',
  ])
  expect(view.making.map((e) => e.title)).toEqual(['Refined Iron Bloom', 'Wrought Iron Ingot'])
  expect(
    view.inputGroups
      .flatMap((g) => g.cats.flatMap((c) => c.items))
      .some((e) => view.making.some((m) => m.goal.id === e.goal.id)),
  ).toBe(false)
  expect(view.inputGroups.every((g) => g.cats.every((c) => c.items.length > 0))).toBe(true)
  const weld = view.inputGroups
    .flatMap((g) => g.cats.flatMap((c) => c.items))
    .find((e) => e.goal.id === 'tfc:welding/wrought_iron_double_ingot')!
  expect(weld.anvil?.name.en).toBe('Wrought Iron Anvil')
})

test('Other groups use input names and one unlabelled category', () => {
  const view = pickerView(pickerDataset(), { kind: 'other', metal: undefined }, null, [], 'en')
  expect(view.heading).toEqual({ kind: 'other', metal: undefined })
  expect(view.inputGroups.map((g) => [g.label, g.cats.map((c) => c.group)])).toEqual([
    ['Copper Ingot', [null]],
  ])
})

test('one input group orders categories as Tools, Armor, Parts and Other', () => {
  const b = dataset(pickerDataset())
  for (const group of ['armor', 'part', 'other'] as const) {
    b.item(`test:${group}`, { en: group }).recipe(`test:${group}`, {
      input: 'tfc:metal/ingot/copper',
      output: `test:${group}`,
      metal: 'copper',
      group,
    })
  }
  const view = pickerView(b.build(), { kind: 'metal', metal: 'copper' }, null, [], 'en')
  expect(view.inputGroups.map((g) => g.label)).toEqual(['Copper Ingot'])
  expect(view.inputGroups[0]!.cats.map((c) => [c.group, c.items.length])).toEqual([
    ['tool', 2],
    ['armor', 1],
    ['part', 1],
    ['other', 1],
  ])
})

test('a weld chooses its first input with a kind and leaves kindless welds unheaded', () => {
  const base = chainDataset()
  const goal = base.welds.find((g) => g.family === 'chestplate')!
  const d = chainBuilder(base)
    .withoutGoals(goal.id)
    .weld(goal.id, {
      inputs: [goal.inputs[0].item, goal.inputs[1].item],
      inputKinds: [undefined, { en: 'Double Plate' }],
      output: goal.output.item,
      family: goal.family,
      metal: goal.metal,
    })
    .build()
  const view = pickerView(d, { kind: 'metal', metal: 'wrought_iron' }, null, [], 'en')
  expect(
    view.inputGroups.find((g) => g.label === 'Double Plate')!.cats[0]!.items.map((e) => e.goal.id),
  ).toEqual([goal.id])
  expect(
    view.inputGroups
      .find((g) => g.label === '')!
      .cats.flatMap((c) => c.items)
      .every((e) => 'inputs' in e.goal),
  ).toBe(true)
})
