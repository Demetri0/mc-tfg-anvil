/**
 * Plans checked by numbers alone, on ten reference cases: the hits add up to the target, the work never leaves
 * 0…150, and the last three hits meet the recipe's rules, as the game checks them (tests/fixtures/game-rules.ts).
 *
 * The cases are recipes drawn at random from different kinds (tools, parts, armour, other, one and two rules,
 * another mod). Their answers were worked out once beforehand, apart from this code: the target from the game's
 * formula, and the fewest hits a plan can take. The hits before the last three only add up, so the fewest is the
 * best tail meeting the rules plus the fewest buttons that make the rest of the sum.
 */
import { parseRule, type Rule } from '../../../src/lib/core/rules'
import { HIT_ORDERS, formatPlan, simulate, solve } from '../../../src/lib/core/solver'
import type { StepId } from '../../../src/lib/core/steps'
import { GAME_STEPS, LIMIT, gameVerdict, planSteps } from '../../fixtures/game-rules'

const rules = (raw: readonly string[]): Rule[] => raw.map((r) => parseRule(r)!)
/** the owner's world, where the brass bolt's target 87 and its v0.8.0 plan were seen in the game */
const SCREENSHOT_SEED = -1821804697021268181n
/** the seed the other tests use (tests/fixtures/targets) */
const TFGM1 = -7347267541319917241n

/**
 * `seed` and `target`: where the case comes from (the formula itself is checked against the game in target.test.ts).
 * `fewest`: the fewest hits, counted beforehand. `v08`: the plan of v0.8.0, the solver checked in the game.
 * `runs` and `pairs`: the plans of the two hit orders, a snapshot of the solver's choice among the shortest plans;
 * `pins` says what each case holds.
 */
const GOLDEN: {
  category: string
  id: string
  pins: string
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
    pins: "checked in the game: Runs moves +16 ahead of v0.8.0's +2, Pairs splits the +13x5 run",
    seed: SCREENSHOT_SEED,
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
    pins: 'three fixed last hits (shrink, upset, draw); both orders agree',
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
    pins: 'the lowest target: the plan climbs past it and comes back with draw',
    seed: TFGM1,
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
    pins: 'a high target: Pairs splits the +16x6 run',
    seed: SCREENSHOT_SEED,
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
    pins: 'two equal last hits the rules need (punch, punch)',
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
    pins: "'any' rules: the last three hits in any order",
    seed: TFGM1,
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
    pins: "two rules, one of them 'any'; both orders agree",
    seed: SCREENSHOT_SEED,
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
    pins: 'one rule',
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
    pins: 'near the top: Pairs keeps a run of six +16, the fewest hits need it',
    seed: TFGM1,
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
    pins: 'another mod, rules listed out of order',
    seed: SCREENSHOT_SEED,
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
  test.each(GOLDEN)(
    '$category, $id ($pins): the plans are the reference ones and the game accepts them',
    (g) => {
      for (const order of HIT_ORDERS) {
        const plan = solve(g.target, rules(g.rules), 0, [], order)!
        expect(formatPlan(plan), order).toBe(g[order])
        expect(gameVerdict(plan, g.target, g.rules), order).toBeNull()
      }
    },
  )

  test('every plan takes the fewest hits, as many as the plan of v0.8.0 the game accepted', () => {
    for (const g of GOLDEN) {
      expect(gameVerdict(planSteps(g.v08), g.target, g.rules), `${g.id} v0.8.0`).toBeNull()
      for (const order of ['v08', ...HIT_ORDERS] as const)
        expect(planSteps(g[order]).length, `${g.id} ${order}`).toBe(g.fewest)
    }
  })
})

describe('the game checks only the sum and the last three hits', () => {
  test('the first hits in any order, as long as the work stays within 0…150, still finish the piece', () => {
    for (const g of GOLDEN) {
      const plan = planSteps(g.runs)
      const [head, tail] = [plan.slice(0, -3), plan.slice(-3)]
      let accepted = 0
      for (let k = 0; k < 20; k++) {
        const other = [...shuffled(head, k), ...tail]
        const verdict = gameVerdict(other, g.target, g.rules)
        // such an order may leave 0…150 or start with a minus: the game breaks or refuses it, whatever the sum
        if (verdict?.startsWith('destroyed') || verdict?.startsWith('refused')) continue
        expect(verdict, `${g.id}: ${formatPlan(other)}`).toBeNull()
        accepted++
      }
      expect(accepted, g.id).toBeGreaterThan(0)
    }
  })

  test('the same hits with the last three changed miss the rules', () => {
    // brass bolt: punch last, draw second and third last; the final +2 moved to the front breaks "punch last"
    const g = GOLDEN[0]!
    const plan = planSteps(g.runs)
    const moved = [plan.at(-1)!, ...plan.slice(0, -1)]
    expect(moved.reduce((w, s) => w + GAME_STEPS[s], 0)).toBe(g.target)
    expect(gameVerdict(moved, g.target, g.rules)).toMatch(/^rule punch_last/)
  })
})

describe('the work along the way', () => {
  test('simulate gives the running sum of the hits after each of them', () => {
    for (const g of GOLDEN) {
      const plan = planSteps(g.runs)
      let work = 0
      for (let k = 0; k <= plan.length; k++) {
        expect(simulate(plan, k)).toBe(work)
        if (k < plan.length) work += GAME_STEPS[plan[k]!]
      }
    }
  })

  // one case per reference recipe: each replans a few dozen times, so none comes near the cap
  test.each(GOLDEN)(
    'replanning after any number of hits ($id): the rest adds up and is no longer than the plan left',
    (g) => {
      for (const order of HIT_ORDERS) {
        const plan = planSteps(g[order])
        for (let k = 0; k <= plan.length; k++) {
          const made = plan.slice(0, k)
          const rest = solve(g.target, rules(g.rules), simulate(plan, k), made, order)!
          expect(rest.length, `${g.id} ${order} after ${k}`).toBeLessThanOrEqual(plan.length - k)
          expect(
            gameVerdict(rest, g.target, g.rules, simulate(plan, k), made),
            `${g.id} after ${k}`,
          ).toBeNull()
        }
      }
    },
  )

  test.each(GOLDEN)(
    'replanning after one wrong press ($id): from wherever it landed, the rest still ends on the target',
    (g) => {
      const plan = planSteps(g.runs)
      // a wrong press first, in the middle, and among the last three
      for (const k of [1, Math.floor(plan.length / 2), plan.length - 2])
        for (const wrong of Object.keys(GAME_STEPS) as StepId[]) {
          const made = [...plan.slice(0, k), wrong]
          const work = made.reduce((w, s) => w + GAME_STEPS[s], 0)
          if (work < 0 || work > LIMIT) continue // that press broke the piece
          const rest = solve(g.target, rules(g.rules), work, made)!
          expect(
            gameVerdict(rest, g.target, g.rules, work, made),
            `${g.id}: ${k} hits, then ${wrong}`,
          ).toBeNull()
        }
    },
  )
})
