/** Shared indexes for a validated, immutable dataset. */
import { isWeld, goalInputs, type Dataset, type Goal, type Family, type Metal } from './schema'
import { buildGraph, type Graph, type Producer } from '../core/chain'

const goalLists = new WeakMap<Dataset, readonly Goal[]>()
export function goalsOf(d: Dataset): readonly Goal[] {
  let list = goalLists.get(d)
  if (!list) {
    list = Object.freeze([...d.recipes, ...d.welds])
    goalLists.set(d, list)
  }
  return list
}

const goalIndexes = new WeakMap<Dataset, ReadonlyMap<string, Goal>>()
export function goalById(d: Dataset): ReadonlyMap<string, Goal> {
  let index = goalIndexes.get(d)
  if (!index) {
    index = new Map(goalsOf(d).map((g) => [g.id, g]))
    goalIndexes.set(d, index)
  }
  return index
}

const familyIndexes = new WeakMap<Dataset, ReadonlyMap<string, Family>>()
export function familyByKey(d: Dataset): ReadonlyMap<string, Family> {
  let index = familyIndexes.get(d)
  if (!index) {
    index = new Map(d.families.map((f) => [f.key, f]))
    familyIndexes.set(d, index)
  }
  return index
}

const metalIndexes = new WeakMap<Dataset, ReadonlyMap<string, Metal>>()
export function metalByKey(d: Dataset): ReadonlyMap<string, Metal> {
  let index = metalIndexes.get(d)
  if (!index) {
    index = new Map(d.metals.map((m) => [m.key, m]))
    metalIndexes.set(d, index)
  }
  return index
}

/** Adapt dataset goals without inferring metal from item metadata. */
export const producerOfGoal = (g: Goal): Producer => ({
  kind: isWeld(g) ? 'weld' : 'forge',
  id: g.id,
  inputs: goalInputs(g).flatMap((i) =>
    Array.from({ length: 'count' in i ? (i.count ?? 1) : 1 }, () => i.item),
  ),
  output: g.output.item,
  count: g.output.count,
  metal: g.metal,
})

const graphs = new WeakMap<Dataset, Graph>()
/** Dataset objects are immutable once loaded; share their adapted graph. */
export function graphOf(d: Dataset): Graph {
  let graph = graphs.get(d)
  if (!graph) {
    graph = buildGraph(goalsOf(d).map(producerOfGoal), d.items)
    graphs.set(d, graph)
  }
  return graph
}

export const siblingsOf = (d: Dataset, g: Goal): Goal[] =>
  goalsOf(d).filter(
    (other) => other.id !== g.id && other.output.item === g.output.item && other.metal === g.metal,
  )

/** Known favourite goals in the supplied order; unknown ids are ignored. */
export function favouriteGoals(d: Dataset, ids: readonly string[]): Goal[] {
  const goals = goalById(d)
  return ids.flatMap((id) => {
    const goal = goals.get(id)
    return goal ? [goal] : []
  })
}
