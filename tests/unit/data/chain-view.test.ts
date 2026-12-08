import { chainView } from '../../../src/lib/data/chain-view'
import { chainDataset } from '../../fixtures/datasets'

test('chainView(shield, {quantity: 3}) gives 4 steps, the plate step name.en === Plate, times 6', () => {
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
  expect(view.steps[0]?.options).toEqual([
    { id: rod.id, via: 'Wrought Iron Ingot', ingots: 3, forgings: 3, perRun: 2 },
    { id: 'test:alternate_rod', via: 'Wrought Iron Ingot', ingots: 5, forgings: 5, perRun: 1 },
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
