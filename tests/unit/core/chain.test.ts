import {
  buildGraph,
  chainTo,
  capQuantity,
  clampQuantity,
  MAX_QUANTITY,
  type Producer,
} from '../../../src/lib/core/chain'

const forge = (id: string, input: string, output = id, count = 1): Producer => ({
  kind: 'forge',
  id,
  inputs: [input],
  output,
  count,
  metal: 'iron',
})
const weld = (id: string, a: string, b: string, output = id): Producer => ({
  kind: 'weld',
  id,
  inputs: [a, b],
  output,
  count: 1,
  metal: 'iron',
})
const doubleIngot = weld('double_ingot', 'ingot', 'ingot')
const plate = forge('plate', 'double_ingot')
const doublePlate = weld('double_plate', 'plate', 'plate')
const sword = forge('sword', 'double_ingot')
const shield = forge('shield', 'double_plate')
const unfinished = forge('unfinished_chestplate', 'double_plate')
const chestplate = weld('chestplate', 'unfinished_chestplate', 'double_plate')
const rod = forge('rod', 'ingot', 'rod', 2)
const boltsIngot = forge('bolts_ingot', 'ingot', 'bolts', 8)
const boltsRod = forge('bolts_rod', 'rod', 'bolts', 4)
const producers = [
  doubleIngot,
  plate,
  doublePlate,
  sword,
  shield,
  unfinished,
  chestplate,
  rod,
  boltsIngot,
  boltsRod,
]
const items = { ingot: { metal: 'iron', form: 'ingot' } }
const graph = buildGraph(producers, items)
const runs = (goal: Producer, quantity = 1) =>
  chainTo(graph, goal, { quantity }).steps.map((s) => [s.producer.id, s.times])

test('sword blade', () => {
  expect(runs(sword)).toEqual([
    ['double_ingot', 1],
    ['sword', 1],
  ])
  expect(chainTo(graph, sword).materials).toEqual([{ item: 'ingot', count: 2 }])
  expect(chainTo(graph, sword).welds).toBe(1)
})
test('shield', () => {
  expect(runs(shield)).toEqual([
    ['double_ingot', 2],
    ['plate', 2],
    ['double_plate', 1],
    ['shield', 1],
  ])
  expect(chainTo(graph, shield).materials).toEqual([{ item: 'ingot', count: 4 }])
  expect(chainTo(graph, shield).welds).toBe(3)
})
test('shield ×3', () => {
  expect(runs(shield, 3)).toEqual([
    ['double_ingot', 6],
    ['plate', 6],
    ['double_plate', 3],
    ['shield', 3],
  ])
  expect(chainTo(graph, shield, { quantity: 3 }).materials).toEqual([{ item: 'ingot', count: 12 }])
  expect(chainTo(graph, shield, { quantity: 3 }).welds).toBe(9)
})
test('chestplate (weld goal)', () => {
  expect(runs(chestplate)).toEqual([
    ['double_ingot', 4],
    ['plate', 4],
    ['double_plate', 2],
    ['unfinished_chestplate', 1],
    ['chestplate', 1],
  ])
  expect(chainTo(graph, chestplate)).toMatchObject({
    materials: [{ item: 'ingot', count: 8 }],
    welds: 7,
    forgings: 5,
  })
})
test('bolts ×20 from ingot', () => {
  const chain = chainTo(graph, boltsIngot, { quantity: 20 })
  expect(chain.steps[0]).toMatchObject({ times: 3, made: 24, spare: 4, options: [] })
  expect(chain.materials).toEqual([{ item: 'ingot', count: 3 }])
})
test('bolts ×20 from rod', () => {
  const chain = chainTo(graph, boltsRod, { quantity: 20 })
  expect(chain.steps).toMatchObject([
    { times: 3, made: 6, spare: 1 },
    { times: 5, made: 20, spare: 0, options: [] },
  ])
  expect(chain.materials).toEqual([{ item: 'ingot', count: 3 }])
})
test('rod alternatives', () => {
  const other = forge('other_rod', 'ingot', 'rod', 1)
  const foreign = { ...forge('foreign_rod', 'ingot', 'rod', 1), metal: 'copper' }
  const g = buildGraph([...producers, other, foreign], items)
  expect(chainTo(g, boltsRod).steps[0]?.options).toEqual([rod, other])
  expect(chainTo(g, boltsRod, { via: ['other_rod'] }).steps[0]?.producer).toBe(other)
  expect(chainTo(g, boltsRod, { via: ['foreign_rod'] }).steps[0]?.producer).toBe(rod)
})
test('default does not depend on quantity', () => {
  const goal = forge('goal', 'bolts')
  const chosen = (quantity: number) => chainTo(graph, goal, { quantity }).steps.map((s) => s.producer.id)
  expect(chosen(1)).toEqual(['bolts_ingot', 'goal'])
  expect(chosen(50)).toEqual(chosen(1))
})
test('wrought iron ingot from bloom', () => {
  const refined = forge('refined_bloom', 'raw_bloom')
  const goal = forge('wrought_iron_ingot', 'refined_bloom', 'ingot')
  const chain = chainTo(buildGraph([refined, goal], items), goal)
  expect(chain.steps.map((s) => s.producer.id)).toEqual(['refined_bloom', 'wrought_iron_ingot'])
  expect(chain.materials).toEqual([{ item: 'raw_bloom', count: 1 }])
})
test('steel ingot', () => {
  const carbon = forge('high_carbon_steel', 'pig_iron')
  const goal = forge('steel', 'high_carbon_steel')
  const g = buildGraph(
    [carbon, goal],
    Object.fromEntries(
      ['pig_iron', 'high_carbon_steel', 'steel'].map((id) => [id, { form: 'ingot', metal: 'steel' }]),
    ),
  )
  expect(chainTo(g, goal)).toMatchObject({ materials: [{ item: 'pig_iron', count: 1 }], forgings: 2 })
  expect(chainTo(g, goal).steps.map((s) => s.producer.id)).toEqual(['high_carbon_steel', 'steel'])
})
test('loop and dead end', () => {
  const goal = weld('goal', 'a', '#forge:x')
  const g = buildGraph([forge('a', 'b'), forge('b', 'a'), goal], {})
  expect(chainTo(g, goal).steps.map((s) => s.producer.id)).toEqual(['a', 'goal'])
  expect(chainTo(g, goal).materials).toEqual([
    { item: 'b', count: 1 },
    { item: '#forge:x', count: 1 },
  ])
})
test('base consumption precedes weighted actions; ties preserve data order', () => {
  const goal = forge('goal', 'part')
  const expensive = weld('expensive', 'ingot', 'ingot', 'part')
  const intermediate = forge('intermediate', 'ingot')
  const efficient = forge('efficient', 'intermediate', 'part')
  expect(
    chainTo(buildGraph([expensive, intermediate, efficient], items), goal).steps.map((s) => s.producer.id),
  ).toEqual(['intermediate', 'efficient', 'goal'])
  const first = forge('first', 'ingot', 'part')
  const tied = { ...first, id: 'tied', count: 1 + 1e-10 }
  expect(chainTo(buildGraph([first, tied], items), goal).steps[0]?.producer).toBe(first)
  const lighter = { ...first, id: 'lighter', kind: 'weld' as const }
  expect(chainTo(buildGraph([first, lighter], items), goal).steps[0]?.producer).toBe(lighter)
})

test('shared intermediate demand is rounded once, after both branches contribute', () => {
  const bars = forge('bars', 'ingot', 'bar', 3)
  const left = forge('left', 'bar')
  const right = forge('right', 'bar')
  const goal = weld('joined', 'left', 'right')
  const chain = chainTo(buildGraph([bars, left, right, goal], items), goal)
  expect(chain.steps.map((s) => s.producer.id)).toEqual(['bars', 'left', 'right', 'joined'])
  expect(chain.steps[0]).toMatchObject({ times: 1, made: 3, spare: 1 })
  expect(chain.materials).toEqual([{ item: 'ingot', count: 1 }])
})

test('ordinary goals stop at metal ingots even when a producer exists', () => {
  const ingot = forge('refining', 'bloom', 'ingot')
  const chain = chainTo(buildGraph([ingot, rod], items), rod)
  expect(chain.steps.map((s) => s.producer.id)).toEqual(['rod'])
  expect(chain.materials).toEqual([{ item: 'ingot', count: 1 }])
})

test('quantity accepts only integers within the shared bounds', () => {
  expect(MAX_QUANTITY).toBe(999)
  for (const n of [1, 2, 999]) expect(clampQuantity(n)).toBe(n)
  for (const n of [0, -1, 1000, 1.5, NaN, Infinity]) expect(clampQuantity(n)).toBe(1)
})

test('capQuantity saturates into 1…MAX_QUANTITY where clampQuantity falls back to 1', () => {
  for (const n of [1, 2, 999]) expect(capQuantity(n)).toBe(n)
  expect(capQuantity(1500)).toBe(999)
  expect(clampQuantity(1500)).toBe(1)
  expect(capQuantity(0)).toBe(1)
  expect(capQuantity(-5)).toBe(1)
})
