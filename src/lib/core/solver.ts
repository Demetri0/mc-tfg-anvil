/**
 * Shortest hit plan: BFS over (work, last step, second last step). Fewest hits first, ties broken by the
 * fewest switches between step kinds. The work never leaves 0…WORK_LIMIT, and the anvil refuses a negative
 * first step at work 0.
 */
import { ruleMetByTail, type Rule } from './rules'
import { STEPS, WORK_LIMIT, stepValue, type StepId } from './steps'

const MAX_DEPTH = 64
type Cost = [hits: number, switches: number]
const better = (x: Cost, y: Cost | undefined) => !y || x[0] < y[0] || (x[0] === y[0] && x[1] < y[1])

export function solve(goal: number, rules: Rule[], start = 0): StepId[] | null {
  // a = index of the last step, b = second last; -1 = none
  const key = (w: number, a: number, b: number) => (w * 9 + a + 1) * 9 + b + 1
  const dist = new Map<number, Cost>()
  const prev = new Map<number, [number, number]>()
  dist.set(key(start, -1, -1), [0, 0])
  let frontier: [number, number, number][] = [[start, -1, -1]]
  let best: { d: Cost; from: number; s: number } | null = null

  for (let depth = 0; depth < MAX_DEPTH && frontier.length && !best; depth++) {
    const next = new Map<number, [number, number, number]>()
    for (const [w, a, b] of frontier) {
      const d = dist.get(key(w, a, b))!
      for (let s = 0; s < STEPS.length; s++) {
        const v = STEPS[s]!.value
        if (a < 0 && w === 0 && v < 0) continue
        const nw = w + v
        if (nw < 0 || nw > WORK_LIMIT) continue
        const nd: Cost = [d[0] + 1, d[1] + (s === a ? 0 : 1)]
        if (nw === goal) {
          const tail = [s, a, b].map((i) => (i < 0 ? undefined : STEPS[i]!.id))
          if (rules.every((r) => ruleMetByTail(r, tail))) {
            if (!best || better(nd, best.d)) best = { d: nd, from: key(w, a, b), s }
            continue
          }
        }
        const k = key(nw, s, a)
        const old = dist.get(k)
        if (better(nd, old) && !(old && old[0] < nd[0])) {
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
  return seq.map((i) => STEPS[i]!.id)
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
