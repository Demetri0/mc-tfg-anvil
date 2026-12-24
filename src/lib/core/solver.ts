/**
 * Shortest hit plan: BFS over (work, last step, second last step). Fewest hits first, ties broken by the
 * fewest switches between step kinds. The work never leaves 0…WORK_LIMIT (below 0 the piece breaks).
 *
 * A plan can start in the middle of forging: `start` is the work now and `history` the hits already made, oldest
 * first. The game checks the rules on the last three hits whoever made them, so the hits already made count for
 * the rules, and a piece already on the goal with the rules met needs no more hits.
 */
import { ruleMetByTail, type Rule } from './rules'
import { STEPS, WORK_LIMIT, stepValue, type StepId } from './steps'

const MAX_DEPTH = 64
type Cost = [hits: number, switches: number]
const id = (i: number): StepId | undefined => (i < 0 ? undefined : STEPS[i]!.id)
const better = (x: Cost, y: Cost | undefined) => !y || x[0] < y[0] || (x[0] === y[0] && x[1] < y[1])

export function solve(
  goal: number,
  rules: Rule[],
  start = 0,
  history: readonly StepId[] = [],
): StepId[] | null {
  const made = history.slice(-3).map((id) => STEPS.findIndex((x) => x.id === id))
  const last = (n: number) => made[made.length - n] ?? -1
  if (start === goal && history.length && rules.every((r) => ruleMetByTail(r, [1, 2, 3].map(last).map(id))))
    return []
  // a = index of the last step, b = second last; -1 = none
  const key = (w: number, a: number, b: number) => (w * 9 + a + 1) * 9 + b + 1
  const dist = new Map<number, Cost>()
  const prev = new Map<number, [number, number]>()
  dist.set(key(start, last(1), last(2)), [0, 0])
  let frontier: [number, number, number][] = [[start, last(1), last(2)]]
  let best: { d: Cost; from: number; s: number } | null = null

  for (let depth = 0; depth < MAX_DEPTH && frontier.length && !best; depth++) {
    const next = new Map<number, [number, number, number]>()
    for (const [w, a, b] of frontier) {
      const d = dist.get(key(w, a, b))!
      for (let s = 0; s < STEPS.length; s++) {
        const v = STEPS[s]!.value
        const nw = w + v
        if (nw < 0 || nw > WORK_LIMIT) continue
        const nd: Cost = [d[0] + 1, d[1] + (s === a ? 0 : 1)]
        if (nw === goal) {
          const tail = [s, a, b].map(id)
          if (rules.every((r) => ruleMetByTail(r, tail))) {
            if (!best || better(nd, best.d)) best = { d: nd, from: key(w, a, b), s }
            continue
          }
        }
        const k = key(nw, s, a)
        const old = dist.get(k)
        if (better(nd, old)) {
          dist.set(k, nd)
          prev.set(k, [key(w, a, b), s])
          next.set(k, [nw, s, a])
        }
      }
    }
    frontier = [...next.values()]
  }
  if (!best) return null
  const seq = [best.s]
  let k = best.from
  for (let p = prev.get(k); p; p = prev.get(k)) {
    seq.unshift(p[1])
    k = p[0]
  }
  return seq.map((i) => id(i)!)
}

/** Work value after the first `count` hits of a plan, starting from 0. */
export function simulate(plan: readonly StepId[], count: number): number {
  let w = 0
  for (let i = 0; i < count && i < plan.length; i++) w += stepValue(plan[i]!)
  return w
}

/** Short text of a plan for chat: repeats collapse to "x<n>", e.g. "+2 +13x4 +16 -3x3". */
export function formatPlan(plan: readonly StepId[]): string {
  const out: string[] = []
  for (let i = 0; i < plan.length;) {
    let n = 1
    while (plan[i + n] === plan[i]) n++
    const v = stepValue(plan[i]!)
    out.push(`${v > 0 ? '+' : ''}${v}${n > 1 ? `x${n}` : ''}`)
    i += n
  }
  return out.join(' ')
}
