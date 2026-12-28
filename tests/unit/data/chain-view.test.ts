import { chainView } from '../../../src/lib/data/chain-view'
import { chainBuilder, chainDataset } from '../../fixtures/datasets'

test('three shields need four steps and six plates', () => {
  const d = chainDataset()
  d.items['tfc:metal/sheet/wrought_iron']!.kind = { en: 'Plate' }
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
  const d = chainDataset()
  const rod = d.recipes.find((r) => r.id.endsWith('_rod'))!
  d.recipes.push({ ...rod, id: 'test:alternate_rod', output: { ...rod.output, count: 1 } })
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
  const d = chainDataset()
  const goal = d.welds.find((g) => g.id.endsWith('double_ingot'))!
  const ingot = goal.inputs[0]!.item
  d.recipes = d.recipes.filter((g) => g.output.item !== ingot)
  const template = d.recipes[0]!
  d.recipes.push(
    { ...template, id: 'test:first', output: { item: ingot, name: { en: 'Ingot' }, count: 1 } },
    { ...template, id: 'test:second', output: { item: ingot, name: { en: 'Ingot' }, count: 1 } },
  )
  expect(chainView(d, goal, { quantity: 3 }).materials[0]).toMatchObject({
    item: ingot,
    count: 6,
    producerGoalId: 'test:first',
  })
})

test('materials without a producer retain their item id without a navigation goal', () => {
  const d = chainDataset()
  d.recipes = d.recipes.filter((g) => g.output.item !== 'gtceu:wrought_iron_ingot')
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
  const d = chainDataset()
  const bloom = d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_from_bloom')!
  // the refined bloom has no form; make it an ingot of another material, like high carbon steel
  d.items['tfc:refined_iron_bloom'] = {
    name: { en: 'Refined Iron Bloom' },
    form: 'ingot',
    kind: { en: 'Ingot' },
  }
  d.items['gtceu:wrought_iron_ingot']!.kind = { en: 'Ingot' }
  const steps = chainView(d, bloom, {}).steps
  expect(steps.map((s) => s.name.en)).toEqual(['Refined Iron Bloom', 'Ingot'])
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
