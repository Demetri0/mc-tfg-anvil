/**
 * Plans checked by numbers alone: the hits add up to the target, the work never leaves 0…150, and the last three
 * hits meet the recipe's rules. The check below is written from TFC's own sources (ForgeStep, ForgeRule,
 * AnvilBlockEntity), not from src/lib/core, so the solver is checked against the game, not against itself.
 *
 * The cases are ten recipes drawn at random from different kinds (tools, parts, armour, other, one and two rules,
 * another mod), with their answers worked out once beforehand: the target from the game's formula, the fewest hits
 * a plan can take (counted apart from the solver: the hits before the last three only add up, so it is the best
 * tail meeting the rules plus the fewest buttons that make the rest of the sum), and the plans.
 */
import { parseRule, type Rule } from '../../../src/lib/core/rules'
import { formatPlan, simulate, solve, type HitOrder } from '../../../src/lib/core/solver'
import type { StepId } from '../../../src/lib/core/steps'
import { computeTarget } from '../../../src/lib/core/target'

// ForgeStep: the work each button adds; LIMIT = 150
const GAME_STEPS: Record<StepId, number> = {
  hit_light: -3,
  hit_medium: -6,
  hit_hard: -9,
  draw: -15,
  punch: 2,
  bend: 7,
  upset: 13,
  shrink: 16,
}
const LIMIT = 150

/** What the game says about a plan: null when it accepts it, else why not. */
function gameVerdict(
  plan: readonly StepId[],
  target: number,
  rules: readonly string[],
  start = 0,
  history: readonly StepId[] = [],
): string | null {
  let work = start
  const steps = [...history]
  for (const hit of plan) {
    // AnvilBlockEntity: a minus on a fresh piece (no steps, work 0) is refused
    if (steps.length === 0 && work === 0 && GAME_STEPS[hit] < 0) return `refused ${hit} on a fresh piece`
    work += GAME_STEPS[hit]
    steps.push(hit)
    if (work < 0 || work > LIMIT) return `destroyed at ${work}`
  }
  if (work !== target) return `ends at ${work}, not ${target}`
  const [last, second, third] = [steps.at(-1), steps.at(-2), steps.at(-3)]
  for (const raw of rules) {
    const [, type, order] = /^(\w+?)_(last|second_last|third_last|not_last|any)$/.exec(raw)!
    // ForgeRule.matches: a hit rule takes any hit strength
    const is = (s: StepId | undefined) =>
      s !== undefined && (type === 'hit' ? s.startsWith('hit_') : s === type)
    const met = {
      last: is(last),
      second_last: is(second),
      third_last: is(third),
      not_last: is(second) || is(third),
      any: is(last) || is(second) || is(third),
    }[order!]
    if (!met) return `rule ${raw} not met by ${[third, second, last].join(' ')}`
  }
  return null
}

const parse = (rules: readonly string[]): Rule[] => rules.map((r) => parseRule(r)!)
const ORDERS: HitOrder[] = ['runs', 'pairs']
const U = -1821804697021268181n
const V = -7347267541319917241n

/** "+16x2 -3" → the buttons of the plan */
function steps(plan: string): StepId[] {
  const byValue = Object.fromEntries(Object.entries(GAME_STEPS).map(([id, v]) => [v, id as StepId]))
  return plan.split(' ').flatMap((part) => {
    const [v, n = '1'] = part.split('x')
    return Array<StepId>(Number(n)).fill(byValue[Number(v)]!)
  })
}

/**
 * The reference cases. `v08` is the plan the v0.8.0 solver gave, checked in the game; `runs` and `pairs` are the
 * plans of the two hit orders. Every plan here was checked beforehand, apart from this code, to end on the
 * target within 0…150 with the rules met in exactly `fewest` hits.
 */
const GOLDEN: {
  category: string
  id: string
  seed: bigint
  target: number
  rules: string[]
  fewest: number
  v08: string
  runs: string
  pairs: string
}[] = [
  {
    category: 'part (checked in the game)',
    id: 'tfc:anvil/brass_bolt_from_ingot',
    seed: U,
    target: 87,
    rules: ['punch_last', 'draw_second_last', 'draw_third_last'],
    fewest: 12,
    v08: '+2 +13x5 +16x3 -15x2 +2',
    runs: '+16x3 +2 +13x5 -15x2 +2',
    pairs: '+16 +2 +7 +16x2 +13x2 +16x2 -15x2 +2',
  },
  {
    category: 'tool',
    id: 'tfg:anvil/wrought_iron_spindle_head',
    seed: 12345n,
    target: 54,
    rules: ['draw_last', 'upset_second_last', 'shrink_third_last'],
    fewest: 7,
    v08: '+7x2 +13x2 +16 +13 -15',
    runs: '+13x2 +7x2 +16 +13 -15',
    pairs: '+13x2 +7x2 +16 +13 -15',
  },
  {
    category: 'tool',
    id: 'tfc:anvil/black_bronze_propick_head',
    seed: V,
    target: 41,
    rules: ['punch_last', 'draw_not_last', 'bend_not_last'],
    fewest: 7,
    v08: '+2 +13 +16x2 -15 +7 +2',
    runs: '+16x2 +2 +13 -15 +7 +2',
    pairs: '+16x2 +2 +13 -15 +7 +2',
  },
  {
    category: 'part',
    id: 'tfc:anvil/blue_steel_spring',
    seed: U,
    target: 106,
    rules: ['hit_last', 'bend_second_last', 'bend_third_last'],
    fewest: 10,
    v08: '+2 +16x6 +7x2 -6',
    runs: '+16x6 +2 +7x2 -6',
    pairs: '+16 +2 +16x2 +13 +16x2 +7x2 -3',
  },
  {
    category: 'part',
    id: 'tfc:anvil/tungsten_carbide_screw_from_rod',
    seed: 12345n,
    target: 74,
    rules: ['punch_last', 'punch_second_last', 'shrink_third_last'],
    fewest: 8,
    v08: '+2 +13x4 +16 +2x2',
    runs: '+16 +2 +7 +13 +16x2 +2x2',
    pairs: '+16 +2 +7 +13 +16x2 +2x2',
  },
  {
    category: 'armor',
    id: 'tfc:anvil/bronze_unfinished_greaves',
    seed: V,
    target: 87,
    rules: ['bend_any', 'draw_any', 'hit_any'],
    fewest: 10,
    v08: '+2 +16x6 -3 -15 +7',
    runs: '+16x6 +2 -3 -15 +7',
    pairs: '+16x2 +2 +16x4 -3 -15 +7',
  },
  {
    category: 'other',
    id: 'tfg:anvil/steel_support',
    seed: U,
    target: 67,
    rules: ['upset_last', 'shrink_any'],
    fewest: 6,
    v08: '+2 +7 +16x2 +13x2',
    runs: '+16 +2 +7 +16 +13x2',
    pairs: '+16 +2 +7 +16 +13x2',
  },
  {
    category: 'one rule',
    id: 'tfg:anvil/steel_ingot_to_coin',
    seed: 12345n,
    target: 57,
    rules: ['shrink_last'],
    fewest: 5,
    v08: '+2 +7 +16x3',
    runs: '+16 +2 +7 +16x2',
    pairs: '+16 +2 +7 +16x2',
  },
  {
    category: 'two rules',
    id: 'tfc:anvil/red_steel_shovel_head',
    seed: V,
    target: 111,
    rules: ['punch_last', 'hit_not_last'],
    fewest: 9,
    v08: '+16x7 -3 +2',
    runs: '+16x7 -3 +2',
    pairs: '+16x6 -3 +16 +2',
  },
  {
    category: 'another mod',
    id: 'sns:anvil/metal/horseshoe/steel',
    seed: U,
    target: 84,
    rules: ['bend_third_last', 'bend_second_last', 'upset_last'],
    fewest: 8,
    v08: '+2 +16x3 +7x3 +13',
    runs: '+16x3 +2 +7x3 +13',
    pairs: '+16 +2 +7 +16x2 +7x2 +13',
  },
]

/** A deterministic shuffle (mulberry32), so a failure can be replayed. */
function shuffled<T>(xs: readonly T[], seed: number): T[] {
  const out = [...xs]
  let t = seed
  const rnd = () => {
    t = (t + 0x6d2b79f5) | 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

describe('reference cases', () => {
  test.each(GOLDEN)('$category, $id: target $target', ({ id, seed, target }) => {
    expect(computeTarget(seed, id)).toBe(target)
  })

  test.each(GOLDEN)('$category, $id: the plans are the reference ones and the game accepts them', (g) => {
    for (const order of ORDERS) {
      const plan = solve(g.target, parse(g.rules), 0, [], order)!
      expect(formatPlan(plan), order).toBe(g[order])
      expect(gameVerdict(plan, g.target, g.rules), order).toBeNull()
    }
  })

  test('every plan takes the fewest hits, as many as the plan of v0.8.0 the game accepted', () => {
    for (const g of GOLDEN) {
      expect(gameVerdict(steps(g.v08), g.target, g.rules), `${g.id} v0.8.0`).toBeNull()
      for (const order of ['v08', ...ORDERS] as const)
        expect(steps(g[order]).length, `${g.id} ${order}`).toBe(g.fewest)
    }
  })
})

describe('only the number and the last three hits matter', () => {
  test('any order of the hits before the last three still ends on the target and meets the rules', () => {
    for (const g of GOLDEN) {
      const plan = steps(g.runs)
      const [head, tail] = [plan.slice(0, -3), plan.slice(-3)]
      let tried = 0
      for (let k = 0; k < 20; k++) {
        const other = [...shuffled(head, k), ...tail]
        const verdict = gameVerdict(other, g.target, g.rules)
        // a shuffle may leave 0…150 or start with a minus: the game breaks or refuses that, whatever the sum
        if (verdict?.startsWith('destroyed') || verdict?.startsWith('refused')) continue
        expect(verdict, `${g.id}: ${formatPlan(other)}`).toBeNull()
        tried++
      }
      expect(tried, g.id).toBeGreaterThan(0)
    }
  })

  test('the same hits with the last three changed miss the rules', () => {
    // brass bolt: punch last, draw second and third last; the final +2 moved to the front breaks "punch last"
    const g = GOLDEN[0]!
    const plan = steps(g.runs)
    const moved = [plan.at(-1)!, ...plan.slice(0, -1)]
    expect(moved.reduce((w, s) => w + GAME_STEPS[s], 0)).toBe(g.target)
    expect(gameVerdict(moved, g.target, g.rules)).toMatch(/^rule punch_last/)
  })
})

describe('the work along the way', () => {
  test('simulate gives the running sum of the hits after each of them', () => {
    for (const g of GOLDEN) {
      const plan = steps(g.runs)
      let work = 0
      for (let k = 0; k <= plan.length; k++) {
        expect(simulate(plan, k)).toBe(work)
        if (k < plan.length) work += GAME_STEPS[plan[k]!]
      }
    }
  })

  test('replanning after any number of hits: the rest adds up and is no longer than the plan left', () => {
    for (const g of GOLDEN)
      for (const order of ORDERS) {
        const plan = steps(g[order])
        for (let k = 0; k <= plan.length; k++) {
          const made = plan.slice(0, k)
          const rest = solve(g.target, parse(g.rules), simulate(plan, k), made, order)!
          expect(rest.length, `${g.id} ${order} after ${k}`).toBeLessThanOrEqual(plan.length - k)
          expect(
            gameVerdict(rest, g.target, g.rules, simulate(plan, k), made),
            `${g.id} after ${k}`,
          ).toBeNull()
        }
      }
  })

  test('replanning after one wrong press: from wherever it landed, the rest still ends on the target', () => {
    for (const g of GOLDEN) {
      const plan = steps(g.runs)
      // a wrong press first, in the middle, and among the last three
      for (const k of [1, Math.floor(plan.length / 2), plan.length - 2])
        for (const wrong of Object.keys(GAME_STEPS) as StepId[]) {
          const made = [...plan.slice(0, k), wrong]
          const work = made.reduce((w, s) => w + GAME_STEPS[s], 0)
          if (work < 0 || work > LIMIT) continue // that press broke the piece
          const rest = solve(g.target, parse(g.rules), work, made)!
          expect(
            gameVerdict(rest, g.target, g.rules, work, made),
            `${g.id}: ${k} hits, then ${wrong}`,
          ).toBeNull()
        }
    }
  })
})
