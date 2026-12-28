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
import { STEPS, WORK_LIMIT, stepValue, type StepId } from './steps'

/** `runs`: fewest switches, long runs of equal hits; `pairs`: at most two equal hits in a row where possible */
export const HIT_ORDERS = ['runs', 'pairs'] as const
export type HitOrder = (typeof HIT_ORDERS)[number]

const MAX_DEPTH = 64
const id = (i: number): StepId | undefined => (i < 0 ? undefined : STEPS[i]!.id)
// Work × (last + 1) × (second last + 1) × capped run; zero step means no history.
const STATE_COUNT = (WORK_LIMIT + 1) * 9 * 9 * 4
const key = (w: number, a: number, b: number, r: number) => ((w * 9 + a + 1) * 9 + b + 1) * 4 + r
// At most 64 hits: each lower priority total fits in base 65 without carrying.
const COST_BASE = MAX_DEPTH + 1
const FATAL_WEIGHT = COST_BASE * COST_BASE
/** FATAL[fresh][w]: buttons that break the piece at once from work w; on a fresh piece the game refuses a minus */
const FATAL = [false, true].map((fresh) =>
  Array.from(
    { length: WORK_LIMIT + 1 },
    (_, w) =>
      STEPS.filter((x) => !(fresh && x.value < 0) && (w + x.value < 0 || w + x.value > WORK_LIMIT)).length,
  ),
)

// The graph is fixed; encode each legal edge once rather than decode it on every visit.
const edges = new Int32Array(STATE_COUNT * STEPS.length).fill(-1)
const works = new Uint8Array(STATE_COUNT)
const lasts = new Int8Array(STATE_COUNT)
const seconds = new Int8Array(STATE_COUNT)
for (let w = 0; w <= WORK_LIMIT; w++) {
  for (let a = -1; a < STEPS.length; a++) {
    for (let b = -1; b < STEPS.length; b++) {
      for (let r = 0; r < 4; r++) {
        const k = key(w, a, b, r)
        works[k] = w
        lasts[k] = a
        seconds[k] = b
        for (let s = 0; s < STEPS.length; s++) {
          const nw = w + STEPS[s]!.value
          if (nw >= 0 && nw <= WORK_LIMIT)
            edges[k * STEPS.length + s] = key(nw, s, a, s === a ? Math.min(r + 1, 3) : 1)
        }
      }
    }
  }
}

// Calls are synchronous: reuse scratch storage, resetting only the visitation marks.
const depths = new Uint8Array(STATE_COUNT)
const costs = new Float64Array(STATE_COUNT)
const previous = new Int32Array(STATE_COUNT)
const tails = new Uint8Array(9 * 9 * 9)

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
  depths.fill(0)
  tails.fill(0)
  const first = key(start, last(1), last(2), run0)
  depths[first] = 1 // stored depth + 1, with zero meaning unseen
  costs[first] = 0
  previous[first] = -1
  let frontier = [first]
  let bestCost = Infinity
  let bestFrom = -1
  let bestStep = -1
  const pairs = order === 'pairs'
  // Lazily check each possible three-hit tail once, only when it reaches the goal.

  for (let depth = 0; depth < MAX_DEPTH && frontier.length && bestStep < 0; depth++) {
    const next: number[] = []
    for (const from of frontier) {
      const b = seconds[from]!
      const a = lasts[from]!
      const w = works[from]!
      const cost = costs[from]!
      const fatal = FATAL[w === 0 && a < 0 ? 1 : 0]![w]!
      for (let s = 0; s < STEPS.length; s++) {
        const k = edges[from * STEPS.length + s]!
        if (k < 0) continue
        const nw = works[k]!
        const nr = k % 4
        const nd = cost + fatal * FATAL_WEIGHT + (pairs && nr === 3 ? COST_BASE : 0) + (s === a ? 0 : 1)
        if (nw === goal) {
          const tailKey = (s * 9 + a + 1) * 9 + b + 1
          if (!tails[tailKey]) {
            const tail = [id(s), id(a), id(b)]
            tails[tailKey] = rules.every((rule) => ruleMetByTail(rule, tail)) ? 2 : 1
          }
          if (tails[tailKey] === 2) {
            if (nd < bestCost) {
              bestCost = nd
              bestFrom = from
              bestStep = s
            }
            continue
          }
        }
        const seen = depths[k]!
        if (!seen || (seen === depth + 2 && nd < costs[k]!)) {
          // Keep the first insertion order even when a cheaper route replaces a predecessor.
          if (!seen) next.push(k)
          depths[k] = depth + 2
          costs[k] = nd
          previous[k] = from
        }
      }
    }
    frontier = next
  }
  if (bestStep < 0) return null
  const seq = [id(bestStep)!]
  for (let k = bestFrom; previous[k] !== -1; k = previous[k]!) {
    const last = (Math.floor(k / 36) % 9) - 1
    seq.push(id(last)!)
  }
  return seq.reverse()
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
