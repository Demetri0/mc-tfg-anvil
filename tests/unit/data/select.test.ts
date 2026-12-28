import { graphOf, producerOfGoal } from '../../../src/lib/data/goals'
import type { Dataset } from '../../../src/lib/data/schema'
import { dataset } from '../../fixtures/dataset-builder'
import {
  favouriteGoals,
  mainMetals,
  siblingsOf,
  pageOf,
  parseSelection,
  selectionOf,
  selKey,
  homePage,
  placePatch,
  cardState,
  goalOfAddress,
  goalKey,
  type StoredPlace,
  type Selection,
} from '../../../src/lib/data/select'
import { chainBuilder, chainDataset, minimalDataset } from '../../fixtures/datasets'

/** The goal an address opens: decoded without a stored group, as links.ts does. */
function addressGoal(d: Dataset, selected: string, metal: string) {
  const stored = { selected, metal }
  return goalOfAddress(d, pageOf(d, stored), parseSelection(stored))
}

/** The goal the card shows for a stored place; a missing group is a metal page, as pageOf reads it. */
function cardGoal(d: Dataset, selected: string, metal: string, group?: string) {
  const stored = { selected, metal, group }
  const card = cardState(d, pageOf(d, stored), parseSelection(stored))
  return card.kind === 'goal' ? card.goal : null
}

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
  expect(addressGoal(twoMetals(), 'family:helmet', 'bronze')?.id).toBe('tfc:anvil/bronze_helmet')
})

test('a family the browsed metal does not make resolves to nothing, not to another metal', () => {
  expect(addressGoal(twoMetals(), 'family:helmet', 'copper')).toBeNull()
})

// Regression: a metal family's card stayed open when browsing Other.
test('a family with metals resolves to nothing on the Other page', () => {
  const d = minimalDataset()
  const selected = `family:${d.families[0]!.key}`
  expect(cardGoal(d, selected, 'copper', 'other')).toBeNull()
  // The address keeps the selected item even when its card is hidden.
  expect(addressGoal(d, selected, 'copper')).toBe(d.recipes[0])
})

test('address selections resolve to the chestplate weld by recipe or family', () => {
  const d = chainDataset()
  expect(addressGoal(d, 'recipe:tfc:welding/wrought_iron_chestplate', 'wrought_iron')).toBe(d.welds.at(-1))
  expect(addressGoal(d, 'family:chestplate', 'wrought_iron')).toBe(d.welds.at(-1))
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
  expect(cardGoal(d, 'recipe:tfc:anvil/copper_tap', 'copper', 'tool')?.id).toBe('tfc:anvil/copper_tap')
  expect(cardGoal(d, 'recipe:tfc:anvil/copper_tap', 'bronze', 'tool')).toBeNull()
  expect(cardGoal(d, 'recipe:tfc:anvil/copper_tap', 'copper', 'other')).toBeNull()
  expect(cardGoal(d, 'recipe:tfc:anvil/copper_tap', 'bronze', 'fav')?.id).toBe('tfc:anvil/copper_tap')
  expect(cardGoal(d, 'recipe:afc:anvil/tree_tap', 'bronze', 'other')?.id).toBe('afc:anvil/tree_tap')
  expect(cardGoal(d, 'recipe:afc:anvil/tree_tap', 'bronze', 'tool')).toBeNull()
  // without a page it is the recipe itself, wherever it is browsed (the address keeps it)
  expect(addressGoal(d, 'recipe:tfc:anvil/copper_tap', 'bronze')?.id).toBe('tfc:anvil/copper_tap')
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
  expect(selKey(selectionOf(d.recipes[0]!))).toBe('family:pickaxe_head')
  expect(selKey(selectionOf(d.recipes[1]!))).toBe('recipe:afc:anvil/tree_tap')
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
  expect(cardState(d, pageOf(d, { metal: goal.metal, group: 'other' }), selectionOf(goal))).toEqual({
    kind: 'made-from',
    metal: d.metals.find((x) => x.key === goal.metal),
    item: goal.output.name,
  })
})

test('a family the browsed metal does not make is not in that metal', () => {
  const d = twoMetals()
  expect(cardState(d, { kind: 'metal', metal: 'copper' }, { kind: 'family', key: 'helmet' })).toEqual({
    kind: 'not-in',
    metal: d.metals.find((x) => x.key === 'copper'),
    item: { en: 'Helmet' },
  })
})

test('an item with a card here has nothing elsewhere', () => {
  expect(
    cardState(twoMetals(), { kind: 'metal', metal: 'bronze' }, { kind: 'family', key: 'helmet' }).kind,
  ).toBe('goal')
})

test('a stored recipe of another metal with no group shows the alert, as a metal page does', () => {
  const d = twoMetals()
  expect(cardGoal(d, 'recipe:tfc:anvil/bronze_helmet', 'bronze')?.id).toBe('tfc:anvil/bronze_helmet')
  expect(cardGoal(d, 'recipe:tfc:anvil/bronze_helmet', 'copper')).toBeNull()
  expect(
    cardState(d, pageOf(d, { metal: 'copper' }), { kind: 'recipe', id: 'tfc:anvil/bronze_helmet' }).kind,
  ).not.toBe('goal')
})

test.each(['tool', 'armor', 'part', undefined])('pageOf decodes %s as a metal page', (group) => {
  expect(pageOf(twoMetals(), { group, metal: 'bronze' })).toEqual({ kind: 'metal', metal: 'bronze' })
})

test.each(['fav', 'other'] as const)('pageOf keeps the metal on %s', (group) => {
  expect(pageOf(twoMetals(), { group, metal: 'bronze' })).toEqual({ kind: group, metal: 'bronze' })
})

test('pageOf falls back from an unknown metal and handles a dataset without metals', () => {
  expect(pageOf(twoMetals(), { metal: 'missing' })).toEqual({ kind: 'metal', metal: 'copper' })
  expect(pageOf(dataset().build(), {})).toEqual({ kind: 'metal', metal: undefined })
})

test.each<{ stored: StoredPlace; selection: Selection }>([
  { stored: { selected: 'family:helmet' }, selection: { kind: 'family', key: 'helmet' } },
  { stored: { selected: 'recipe:test:tap' }, selection: { kind: 'recipe', id: 'test:tap' } },
  {
    stored: { selected: 'custom', custom: { id: 'test:custom', rules: ['hit_last'] } },
    selection: { kind: 'custom', id: 'test:custom', rules: ['hit_last'] },
  },
])('selection strings round trip $selection.kind', ({ stored, selection }) => {
  expect(selKey(selection)).toBe(stored.selected)
  expect(parseSelection({ ...stored, selected: selKey(selection) })).toEqual(selection)
})

test.each([{}, { selected: 'custom' }, { selected: 'nonsense' }])(
  'invalid selections decode to null: %j',
  (stored) => {
    expect(parseSelection(stored)).toBeNull()
  },
)

test('placePatch writes canonical pages and keeps an unrelated custom draft', () => {
  const draft = { id: 'test:custom', rules: ['hit_last'] }
  const patch = placePatch({ kind: 'metal', metal: 'bronze' }, { kind: 'family', key: 'helmet' })
  expect(patch).toEqual({ group: 'tool', metal: 'bronze', selected: 'family:helmet' })
  expect({ custom: draft, ...patch }.custom).toBe(draft)
  expect(placePatch('keep', 'keep')).toEqual({})
  expect(placePatch({ kind: 'other' }, null)).toEqual({ group: 'other', selected: undefined })
  expect(placePatch('keep', { kind: 'custom', ...draft })).toEqual({ selected: 'custom', custom: draft })
})

test('a favourite of another metal opens its own metal and stays on Favourites', () => {
  const d = twoMetals()
  const goal = d.recipes.find((g) => g.metal === 'bronze')!
  const patch = placePatch({ kind: 'fav' }, selectionOf(goal), goal)
  expect(patch).toEqual({ group: 'fav', metal: 'bronze', selected: 'family:helmet' })
  expect(homePage(goal)).toEqual({ kind: 'metal', metal: 'bronze' })
  expect(cardState(d, pageOf(d, patch), parseSelection(patch))).toEqual({ kind: 'goal', goal })
  const other = d.recipes.find((g) => !g.metal)!
  expect(homePage(other)).toEqual({ kind: 'other' })
  expect(selectionOf(other)).toEqual({ kind: 'recipe', id: other.id })
})

test.each([
  ['family:helmet', 'bronze', 'tool', 'goal'],
  ['family:helmet', 'copper', 'tool', 'not-in'],
  ['family:helmet', 'bronze', 'other', 'made-from'],
  ['family:helmet', 'bronze', 'fav', 'goal'],
  ['recipe:test:bronze_tap', 'bronze', 'tool', 'goal'],
  ['recipe:test:bronze_tap', 'copper', 'tool', 'made-from'],
  ['recipe:test:bronze_tap', 'bronze', 'other', 'made-from'],
  ['recipe:test:bronze_tap', 'copper', 'fav', 'goal'],
  ['recipe:afc:anvil/tree_tap', 'copper', 'tool', 'not-in'],
  ['recipe:afc:anvil/tree_tap', 'copper', 'other', 'goal'],
  ['recipe:afc:anvil/tree_tap', 'copper', 'fav', 'goal'],
  ['recipe:missing', 'copper', 'tool', 'none'],
  ['family:missing', 'copper', 'tool', 'none'],
])('cardState %s on %s / %s is %s', (selected, metal, group, kind) => {
  const d = dataset(twoMetals())
    .item('test:tap', { en: 'Bronze Tap' })
    .recipe('test:bronze_tap', { input: 'minecraft:copper_ingot', output: 'test:tap', metal: 'bronze' })
    .build()
  const stored = { selected, metal, group }
  const card = cardState(d, pageOf(d, stored), parseSelection(stored))
  expect(card.kind).toBe(kind)
  expect(goalKey(card)).toBe(card.kind === 'goal' ? card.goal.id : null)
})

test('goalOfAddress preserves a goal while its card is hidden and ignores custom selections', () => {
  const d = twoMetals()
  const page = pageOf(d, { group: 'other', metal: 'bronze' })
  expect(goalOfAddress(d, page, { kind: 'family', key: 'helmet' })?.id).toBe('tfc:anvil/bronze_helmet')
  expect(goalOfAddress(d, page, { kind: 'recipe', id: d.recipes[0]!.id })).toBe(d.recipes[0])
  const custom: Selection = { kind: 'custom', id: 'test:custom', rules: ['hit_last', 'draw_any'] }
  expect(goalOfAddress(d, page, custom)).toBeNull()
  const card = cardState(d, page, custom)
  expect(card).toEqual(custom)
  expect(goalKey(card)).toBe('custom:test:custom|hit_last,draw_any')
  expect(cardState(d, page, null)).toEqual({ kind: 'none' })
})

// Regression: an explicit metal page was replaced by the selected goal's metal.
test('placePatch on a metal page keeps the page metal', () => {
  const goal = minimalDataset().recipes[0]!
  expect(placePatch({ kind: 'metal', metal: 'bronze' }, selectionOf(goal), goal)).toEqual({
    group: 'tool',
    metal: 'bronze',
    selected: 'family:pickaxe_head',
  })
})
