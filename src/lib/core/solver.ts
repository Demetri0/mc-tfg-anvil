/**
 * Shortest hit plan: BFS over (work, last step, second last step, run length). The work never leaves 0…WORK_LIMIT
 * (outside it the piece breaks). Among plans with the fewest hits:
 * 1. the safest: fewest buttons that would break the piece at once if pressed by mistake, summed over the plan
 *    (so big pluses come first, away from 0);
 * 2. for the `pairs` order, fewest hits that make a run of three or more equal hits: the game shows only the last
 *    three hits, and inside a longer run an extra or a missing press does not show;
 * 3. fewest switches between step kinds.
 *
 * A plan can start in the middle of forging: `start` is the work now and `history` the hits already made, oldest
 * first. The game checks the rules on the last three hits whoever made them, so the hits already made count for
 * the rules (and for the run and the switch), and a piece already on the goal with the rules met needs no more hits.
 */
import { ruleMetByTail, type Rule } from './rules'
import { STEPS, WORK_LIMIT, stepValue, pressOutcome, type StepId } from './steps'

/** `runs`: fewest switches, long runs of equal hits; `pairs`: at most two equal hits in a row where possible */
export const HIT_ORDERS = ['runs', 'pairs'] as const
export type HitOrder = (typeof HIT_ORDERS)[number]

const MAX_DEPTH = 64
type Cost = [hits: number, fatal: number, long: number, switches: number]
const id = (i: number): StepId | undefined => (i < 0 ? undefined : STEPS[i]!.id)
function better(x: Cost, y: Cost | undefined): boolean {
  if (!y) return true
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! < y[i]!
  return false
}
/** FATAL[fresh][w]: unsafe buttons at work w, including refused minuses on a fresh piece.
 * The fresh cost is the same for every candidate, so it cannot change the chosen plan. */
const FATAL = [false, true].map((fresh) =>
  Array.from(
    { length: WORK_LIMIT + 1 },
    (_, w) => STEPS.filter((x) => pressOutcome(w, fresh, x.id) !== 'ok').length,
  ),
)

export function solve(
  goal: number,
  rules: Rule[],
  start = 0,
  history: readonly StepId[] = [],
  order: HitOrder = 'runs',
): StepId[] | null {
  const made = history.map((id) => STEPS.findIndex((x) => x.id === id))
  const last = (n: number) => made[made.length - n] ?? -1
  if (start === goal && history.length && rules.every((r) => ruleMetByTail(r, [1, 2, 3].map(last).map(id))))
    return []
  // the run of equal hits the plan continues: 0…3, where 3 = three or more
  let run0 = 0
  while (run0 < 3 && made[made.length - 1 - run0] === last(1) && run0 < made.length) run0++
  // a = index of the last step, b = second last (-1 = none), r = run length
  type State = [w: number, a: number, b: number, r: number]
  const key = ([w, a, b, r]: State) => ((w * 9 + a + 1) * 9 + b + 1) * 4 + r
  const dist = new Map<number, Cost>()
  const prev = new Map<number, [number, number]>()
  const first: State = [start, last(1), last(2), run0]
  dist.set(key(first), [0, 0, 0, 0])
  let frontier: State[] = [first]
  let best: { d: Cost; from: number; s: number } | null = null

  for (let depth = 0; depth < MAX_DEPTH && frontier.length && !best; depth++) {
    const next = new Map<number, State>()
    for (const st of frontier) {
      const [w, a, b, r] = st
      const d = dist.get(key(st))!
      const fatal = FATAL[w === 0 && a < 0 ? 1 : 0]![w]!
      for (let s = 0; s < STEPS.length; s++) {
        const nw = w + STEPS[s]!.value
        if (nw < 0 || nw > WORK_LIMIT) continue
        const nr = s === a ? Math.min(r + 1, 3) : 1
        const nd: Cost = [
          d[0] + 1,
          d[1] + fatal,
          d[2] + (order === 'pairs' && nr === 3 ? 1 : 0),
          d[3] + (s === a ? 0 : 1),
        ]
        if (nw === goal) {
          const tail = [s, a, b].map(id)
          if (rules.every((rule) => ruleMetByTail(rule, tail))) {
            if (!best || better(nd, best.d)) best = { d: nd, from: key(st), s }
            continue
          }
        }
        const ns: State = [nw, s, a, nr]
        const k = key(ns)
        if (better(nd, dist.get(k))) {
          dist.set(k, nd)
          prev.set(k, [key(st), s])
          next.set(k, ns)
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
