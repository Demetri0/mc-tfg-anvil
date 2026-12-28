import { cardView, chainView } from '../../../src/lib/data/chain-view'
import { chainBuilder, chainDataset } from '../../fixtures/datasets'

test('three shields need four steps and six plates', () => {
  const d = chainBuilder(chainDataset())
    .item('tfc:metal/sheet/wrought_iron', {
      en: 'Wrought Iron sheet',
      metal: 'wrought_iron',
      form: 'sheet',
      kind: { en: 'Plate' },
    })
    .build()
  const view = chainView(
    d,
    d.recipes.find((r) => r.id.endsWith('_shield'))!,
    { quantity: 3 },
  )
  expect(view.steps).toHaveLength(4)
  expect(view.steps.find((s) => s.id.endsWith('_plate') && s.kind === 'forge')).toMatchObject({
    name: { en: 'Plate' },
    times: 6,
  })
  expect(view).toMatchObject({ welds: 9, flux: 9, forgings: 9 })
  expect(view.materials[0]?.count).toBe(12)
  expect(view.steps.at(-1)?.isGoal).toBe(true)
  expect(
    view.steps.filter((s) => s.kind === 'weld').every((s) => s.rules.length === 0 && s.inputs.length === 2),
  ).toBe(true)
})

test("options of the bolt-from-rod chain's rod step carry costs", () => {
  const d = chainBuilder(chainDataset())
    .recipe('test:alternate_rod', {
      input: 'gtceu:wrought_iron_ingot',
      output: 'gtceu:wrought_iron_rod',
      count: 1,
      metal: 'wrought_iron',
      sameOutputAs: 'tfc:anvil/wrought_iron_rod',
    })
    .build()
  const rod = d.recipes.find((r) => r.id.endsWith('_rod'))!
  const view = chainView(
    d,
    d.recipes.find((r) => r.id.endsWith('bolt_from_rod'))!,
    { quantity: 20 },
  )
  // via is localized, so the Russian UI names the inputs in Russian
  const via = [rod.input.kind ?? rod.input.name]
  expect(via[0]?.en).toBe('Wrought Iron Ingot')
  expect(view.steps[0]?.options).toEqual([
    { id: rod.id, via, forgings: 3, perRun: 2 },
    { id: 'test:alternate_rod', via, forgings: 5, perRun: 1 },
  ])
  expect(view.steps.at(-1)?.options).toEqual([])
})

test('weld goals have no rules, keep both inputs and use the output name without a kind', () => {
  const d = chainDataset()
  const goal = d.welds.at(-1)!
  const view = chainView(d, goal, {})
  expect(view.steps.at(-1)).toMatchObject({
    kind: 'weld',
    name: goal.output.name,
    inputs: goal.inputs.map((i) => ({ name: i.name })),
    rules: [],
    isGoal: true,
  })
  expect(view.flux).toBe(view.welds)
  expect(view.steps.filter((s) => s.isGoal)).toHaveLength(1)
})

test('materials carry item ids and the first producer goal in graph order', () => {
  const ingot = 'gtceu:wrought_iron_ingot'
  const d = chainBuilder(chainDataset())
    .withoutGoals('tfc:anvil/wrought_iron_from_bloom')
    .recipe('test:first', {
      input: 'tfc:raw_iron_bloom',
      output: ingot,
      outputName: { en: 'Ingot' },
      metal: 'wrought_iron',
    })
    .recipe('test:second', {
      input: 'tfc:raw_iron_bloom',
      output: ingot,
      outputName: { en: 'Ingot' },
      metal: 'wrought_iron',
      sameOutputAs: 'test:first',
    })
    .build()
  const goal = d.welds.find((g) => g.id.endsWith('double_ingot'))!
  expect(chainView(d, goal, { quantity: 3 }).materials[0]).toMatchObject({
    item: ingot,
    count: 6,
    producerGoalId: 'test:first',
  })
})

test('materials without a producer retain their item id without a navigation goal', () => {
  const d = chainBuilder(chainDataset()).withoutGoals('tfc:anvil/wrought_iron_from_bloom').build()
  const goal = d.welds.find((g) => g.id.endsWith('double_ingot'))!
  expect(chainView(d, goal, {}).materials[0]).toMatchObject({
    item: goal.inputs[0]!.item,
    producerGoalId: undefined,
  })
})

test('a plate forged from a double ingot carries the cheaper-machines hint, other forgings do not', () => {
  const d = chainDataset()
  const goal = d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_plate')!
  const steps = chainView(d, goal, { quantity: 1 }).steps
  expect(steps.find((s) => s.id === 'tfc:anvil/wrought_iron_plate')?.plateHint).toBe(true)
  expect(steps.filter((s) => s.id !== 'tfc:anvil/wrought_iron_plate').every((s) => !s.plateHint)).toBe(true)
})

test('a step names its form only for the chain metal; other materials keep their full name', () => {
  // The refined bloom has no chain metal, like high carbon steel in another material's chain.
  const d = chainBuilder(chainDataset())
    .item('tfc:refined_iron_bloom', { en: 'Refined Iron Bloom', form: 'ingot', kind: { en: 'Ingot' } })
    .item('gtceu:wrought_iron_ingot', {
      en: 'Wrought Iron Ingot',
      metal: 'wrought_iron',
      form: 'ingot',
      kind: { en: 'Ingot' },
    })
    .build()
  const bloom = d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_from_bloom')!
  const steps = chainView(d, bloom, {}).steps
  expect(steps.map((s) => s.name?.en)).toEqual(['Refined Iron Bloom', 'Ingot'])
})

// Regression: counted forging inputs understated upstream runs and materials.
test('a counted input doubles its runs and materials', () => {
  const d = chainBuilder(chainDataset())
    .item('test:counted', { en: 'Counted' })
    .recipe('test:counted', {
      input: 'gtceu:wrought_iron_ingot',
      inputCount: 2,
      output: 'test:counted',
      metal: 'wrought_iron',
    })
    .build()
  const view = chainView(
    d,
    d.recipes.find((r) => r.id === 'test:counted')!,
    { quantity: 3 },
  )
  expect(view.materials[0]?.count).toBe(6)
  expect(view.steps.at(-1)?.times).toBe(3)
  expect(view.steps.at(-1)?.inputs[0]?.count).toBe(2)
})

// Regression: a counted forging feeding a weld understated the weld chain's materials.
test('a counted input inside a weld chain is counted once per weld', () => {
  const d = chainBuilder(chainDataset())
    .item('test:counted', { en: 'Counted' })
    .item('test:welded', { en: 'Welded' })
    .recipe('test:counted', {
      input: 'gtceu:wrought_iron_ingot',
      inputCount: 2,
      output: 'test:counted',
      metal: 'wrought_iron',
    })
    .weld('test:welded', {
      inputs: ['test:counted', 'test:counted'],
      output: 'test:welded',
      metal: 'wrought_iron',
    })
    .build()
  const view = chainView(
    d,
    d.welds.find((w) => w.id === 'test:welded')!,
    { quantity: 3 },
  )
  expect(view.materials[0]?.count).toBe(12)
  expect(view.steps.find((s) => s.id === 'test:counted')?.times).toBe(6)
  expect(view.steps.at(-1)?.inputs.map((i) => i.count)).toEqual([1, 1])
})

test('a custom chain carries no game name and keeps the requested quantity', () => {
  const card = cardView(
    chainDataset(),
    { kind: 'custom', id: 'test:custom', rules: ['hit_last'] },
    { quantity: 3, via: [] },
  )
  expect(card).toMatchObject({ custom: true, title: null, variants: [], variantsByInput: false })
  const view = card.chain
  expect(view.steps[0]).toMatchObject({
    name: null,
    id: 'test:custom',
    rules: ['hit_last'],
    times: 3,
    made: 3,
  })
  expect(view).toMatchObject({ materials: [], forgings: 3, welds: 0, flux: 0 })
})

test('card variants are priced at the output quantity without intermediate choices', () => {
  const d = chainDataset()
  const goal = d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_bolt_from_ingot')!
  const card = cardView(d, { kind: 'goal', goal }, { quantity: 9, via: ['test:alternate_rod'] })
  expect(card.custom).toBe(false)
  expect(card.title).toEqual(goal.output.name)
  expect(card.variantsByInput).toBe(true)
  expect(card.variants.length).toBeGreaterThan(1)
  for (const v of card.variants) {
    const g = d.recipes.find((r) => r.id === v.id)!
    expect(v.forgings).toBe(chainView(d, g, { quantity: 9 }).forgings)
    expect(v.perRun).toBe(g.output.count)
    expect(v.current).toBe(g.id === goal.id)
    expect(v.inputs).toEqual([g.input.kind ?? g.input.name])
  }
  expect(card.chain.materials).toEqual(
    chainView(d, goal, { quantity: 9, via: ['test:alternate_rod'] }).materials,
  )
})

test('each step carries its required anvil and cards without siblings have no variants', () => {
  const d = chainBuilder(chainDataset()).anvil('2', { en: 'Anvil', item: 'test:anvil', icon: 4 }).build()
  const goal = d.recipes.find((r) => r.id.endsWith('_shield'))!
  const card = cardView(d, { kind: 'goal', goal }, { quantity: 1, via: [] })
  expect(card.variants).toEqual([])
  for (const step of card.chain.steps) expect(step.anvil).toEqual(d.anvils?.[String(step.tier)])
  expect(card.chain.steps.some((s) => s.anvil?.icon === 4)).toBe(true)
})

test('variants with different output names use output labels', () => {
  const d = chainBuilder(chainDataset())
    .recipe('test:other_bolt', {
      input: 'gtceu:wrought_iron_ingot',
      output: 'tfc:metal/bolt/wrought_iron',
      outputName: { en: 'Other bolt' },
      metal: 'wrought_iron',
      sameOutputAs: 'tfc:anvil/wrought_iron_bolt_from_ingot',
    })
    .build()
  const goal = d.recipes.find((r) => r.id === 'test:other_bolt')!
  expect(cardView(d, { kind: 'goal', goal }, { quantity: 1, via: [] }).variantsByInput).toBe(false)
})

// Regression: variants whose names differed only in Russian received input labels.
test('variants with names differing in one locale use output labels', () => {
  const base = chainDataset()
  const original = base.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_bolt_from_ingot')!
  const d = chainBuilder(base)
    .recipe('test:localized_bolt', {
      input: 'gtceu:wrought_iron_ingot',
      output: 'tfc:metal/bolt/wrought_iron',
      outputName: { en: original.output.name.en, ru: 'Distinct localized bolt' },
      metal: 'wrought_iron',
      sameOutputAs: original.id,
    })
    .build()
  const goal = d.recipes.find((r) => r.id === 'test:localized_bolt')!
  expect(cardView(d, { kind: 'goal', goal }, { quantity: 1, via: [] }).variantsByInput).toBe(false)
})
