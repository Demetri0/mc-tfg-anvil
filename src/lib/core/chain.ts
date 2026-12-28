/** Plain crafting producers; dataset adaptation belongs outside the pure core. */
export interface Producer {
  kind: 'forge' | 'weld'
  id: string
  inputs: string[]
  output: string
  count: number
  metal?: string
}
export interface ItemInfo {
  metal?: string
  form?: string
}
export interface Graph {
  producers: Map<string, Producer[]>
  items: Record<string, ItemInfo>
}
export interface ChainOptions {
  quantity?: number
  via?: string[]
}
export interface ChainStep {
  producer: Producer
  times: number
  made: number
  spare: number
  options: Producer[]
}
export interface Chain {
  steps: ChainStep[]
  materials: { item: string; count: number }[]
  welds: number
  forgings: number
}
export function buildGraph(producers: Producer[], items: Record<string, ItemInfo>): Graph {
  const map = new Map<string, Producer[]>()
  for (const producer of producers) {
    const entries = map.get(producer.output) ?? []
    entries.push(producer)
    map.set(producer.output, entries)
  }
  return { producers: map, items }
}
interface Cost {
  base: number
  actions: number
}
const better = (a: Cost, b: Cost): boolean =>
  a.base < b.base - 1e-9 || (Math.abs(a.base - b.base) <= 1e-9 && a.actions < b.actions - 1e-9)

/** Choose routes per output unit, then aggregate demand before rounding each producer's runs. */
export function chainTo(g: Graph, goal: Producer, opts: ChainOptions = {}): Chain {
  const expandIngots = g.items[goal.output]?.form === 'ingot'
  const candidates = (item: string) => (g.producers.get(item) ?? []).filter((p) => p.metal === goal.metal)
  const choose = (item: string, path: Set<string>): [Producer | null, Cost] => {
    const info = g.items[item]
    const base: [null, Cost] = [null, { base: 1, actions: 0 }]
    if (path.has(item) || (!expandIngots && info?.form === 'ingot' && info.metal !== undefined)) return base
    const inner = new Set(path).add(item)
    let best: [Producer | null, Cost] = base
    let bestCost: Cost | undefined
    const overrides: [Producer, Cost][] = []
    for (const p of candidates(item)) {
      if (p.inputs.some((input) => inner.has(input))) continue
      const cost = { base: 0, actions: p.kind === 'forge' ? 2 : 1 }
      for (const input of p.inputs) {
        const [, child] = choose(input, inner)
        cost.base += child.base
        cost.actions += child.actions
      }
      cost.base /= p.count
      cost.actions /= p.count
      if (opts.via?.includes(p.id)) overrides.push([p, cost])
      if (!bestCost || better(cost, bestCost)) {
        best = [p, cost]
        bestCost = cost
      }
    }
    return overrides[0] ?? best
  }
  const order: Producer[] = []
  const seen = new Set<string>([goal.id])
  const leaves = new Set<string>()
  const visit = (item: string, path: Set<string>) => {
    const [producer] = choose(item, path)
    if (!producer) {
      leaves.add(item)
      return
    }
    if (seen.has(producer.id)) return
    seen.add(producer.id)
    const inner = new Set(path).add(item)
    for (const input of producer.inputs) visit(input, inner)
    order.push(producer)
  }
  for (const input of goal.inputs) visit(input, new Set([goal.output]))
  order.push(goal)
  const need = new Map<string, number>([[goal.output, opts.quantity ?? 1]])
  const steps: ChainStep[] = []
  for (const producer of order.toReversed()) {
    const needed = need.get(producer.output) ?? 0
    const times = Math.ceil(needed / producer.count)
    const made = times * producer.count
    steps.push({
      producer,
      times,
      made,
      spare: made - needed,
      options: producer === goal ? [] : candidates(producer.output),
    })
    for (const input of producer.inputs) need.set(input, (need.get(input) ?? 0) + times)
  }
  steps.reverse()
  return {
    steps,
    materials: [...leaves].map((item) => ({ item, count: need.get(item) ?? 0 })),
    welds: steps.reduce((sum, step) => sum + (step.producer.kind === 'weld' ? step.times : 0), 0),
    forgings: steps.reduce((sum, step) => sum + (step.producer.kind === 'forge' ? step.times : 0), 0),
  }
}

/** Output quantity shared by the address, state and card controls. */
export const MAX_QUANTITY = 999
/** Saturates a requested quantity into 1…MAX_QUANTITY (a 1500-count material asks for 999, not 1). */
export function capQuantity(n: number): number {
  return Math.max(1, Math.min(MAX_QUANTITY, n))
}
/** An out-of-range quantity (a link's, say) falls back to 1; use capQuantity to saturate instead. */
export function clampQuantity(n: number): number {
  return Number.isInteger(n) && n >= 1 && n <= MAX_QUANTITY ? n : 1
}
