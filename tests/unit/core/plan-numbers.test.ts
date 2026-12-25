/**
 * Plans checked by numbers alone: the hits add up to the target, the work never leaves 0…150, and the last three
 * hits meet the recipe's rules. The check below is written from TFC's own sources (ForgeStep, ForgeRule,
 * AnvilBlockEntity), not from src/lib/core, so the solver is checked against the game, not against itself.
 */
import { readFileSync } from 'node:fs'
import { parseRule, type Rule } from '../../../src/lib/core/rules'
import { formatPlan, simulate, solve, type HitOrder } from '../../../src/lib/core/solver'
import type { StepId } from '../../../src/lib/core/steps'
import { computeTarget } from '../../../src/lib/core/target'
import { solve as solveV08 } from '../../fixtures/solver-v0.8'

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

/**
 * Reference plans, one line per recipe and seed. The targets come from the game's formula (checked against the
 * game by tools/java-oracle). `v08` is the plan of the v0.8.0 solver (tests/fixtures/solver-v0.8.ts), whose plans
 * were checked in the game; `runs` and `pairs` are the current solver's, checked by gameVerdict and by hand: their
 * hits add up to the target and their last three hits meet the rules.
 */
const GOLDEN: {
  id: string
  seed: bigint
  target: number
  rules: string[]
  v08: string
  runs: string
  pairs: string
}[] = [
  {
    id: 'tfc:anvil/brass_bolt_from_ingot',
    seed: U,
    target: 87,
    rules: ['punch_last', 'draw_second_last', 'draw_third_last'],
    v08: '+2 +13x5 +16x3 -15x2 +2',
    runs: '+16x3 +2 +13x5 -15x2 +2',
    pairs: '+16 +2 +7 +16x2 +13x2 +16x2 -15x2 +2',
  },
  {
    id: 'tfc:anvil/copper_pickaxe_head',
    seed: 12345n,
    target: 91,
    rules: ['punch_last', 'bend_not_last', 'draw_not_last'],
    v08: '+13x5 +16x2 -15 +7 +2',
    runs: '+16x2 +13x5 -15 +7 +2',
    pairs: '+16x2 +13x2 +16x2 +7x2 -15 +2',
  },
  {
    id: 'tfc:anvil/brass_ring_from_ingot',
    seed: U,
    target: 55,
    rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
    v08: '+16x4 -3x3',
    runs: '+16x4 -3x3',
    pairs: '+16x4 -3x3',
  },
  {
    id: 'tfc:anvil/bismuth_bronze_knife_butchery_head',
    seed: U,
    target: 82,
    rules: ['punch_last', 'bend_not_last', 'bend_not_last'],
    v08: '+16x4 +7x2 +2x2',
    runs: '+16x4 +7x2 +2x2',
    pairs: '+16x2 +2 +16x2 +7x2 +2',
  },
  {
    id: 'tfc:anvil/bismuth_bronze_unfinished_greaves',
    seed: U,
    target: 89,
    rules: ['bend_any', 'draw_any', 'hit_any'],
    v08: '+16x6 +7x2 -6 -15',
    runs: '+16x6 +7x2 -6 -15',
    pairs: '+16 +13x2 +16x2 +13x2 -3 -15 +7',
  },
  {
    id: 'tfc:anvil/blue_steel_drill',
    seed: U,
    target: 75,
    rules: ['draw_last', 'punch_not_last', 'bend_not_last'],
    v08: '+13x5 +16 +2 +7 -15',
    runs: '+16 +13x5 +2 +7 -15',
    pairs: '+16 +13x2 +16x2 +7x2 +2 -15',
  },
  {
    id: 'tfg:anvil/steel_support',
    seed: U,
    target: 67,
    rules: ['upset_last', 'shrink_any'],
    v08: '+2 +7 +16x2 +13x2',
    runs: '+16 +2 +7 +16 +13x2',
    pairs: '+16 +2 +7 +16 +13x2',
  },
  {
    id: 'tfc:anvil/iron_door',
    seed: 12345n,
    target: 87,
    rules: ['hit_last', 'draw_not_last', 'punch_not_last'],
    v08: '+7 +16x6 -15 +2 -3',
    runs: '+16x4 +13x3 -15 +2 -3',
    pairs: '+16x2 +13x2 +16x2 +13 -15 +2 -3',
  },
]

/** Rule sets of every bundled pack version, each once. */
const RULE_SETS: string[][] = (() => {
  const sets = new Map<string, string[]>()
  for (const version of ['0.13.21', '0.13.19']) {
    const data = JSON.parse(readFileSync(`public/data/${version}/dataset.json`, 'utf8')) as {
      recipes: { rules: string[] }[]
    }
    for (const { rules } of data.recipes) sets.set([...rules].sort().join(','), rules)
  }
  return [...sets.values()]
})()
const TARGETS = Array.from({ length: 74 }, (_, i) => 40 + i) // 40 + nextInt(74)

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

describe('reference plans', () => {
  test.each(GOLDEN)('$id: target $target', ({ id, seed, target }) => {
    expect(computeTarget(seed, id)).toBe(target)
  })

  test.each(GOLDEN)('$id: the plans are the reference ones and the game accepts them', (g) => {
    for (const order of ORDERS) {
      const plan = solve(g.target, parse(g.rules), 0, [], order)!
      expect(formatPlan(plan), order).toBe(g[order])
      expect(gameVerdict(plan, g.target, g.rules), order).toBeNull()
    }
  })

  test('the v0.8.0 solver, checked in the game, still gives its reference plans, and the checker accepts them', () => {
    for (const g of GOLDEN) {
      const plan = solveV08(g.target, parse(g.rules))!
      expect(formatPlan(plan), g.id).toBe(g.v08)
      expect(gameVerdict(plan, g.target, g.rules), g.id).toBeNull()
    }
  })

  test('the reference plans add up as written', () => {
    for (const g of GOLDEN)
      for (const order of ['v08', ...ORDERS] as const) {
        const sum = g[order]
          .split(' ')
          .map((part) => {
            const [v, n = '1'] = part.split('x')
            return Number(v) * Number(n)
          })
          .reduce((a, b) => a + b, 0)
        expect(sum, `${g.id} ${order}`).toBe(g.target)
      }
  })
})

describe('every rule set of the bundled packs, every target', { timeout: 120_000 }, () => {
  /** every plan, solved once per order: [rules, target, plan] */
  const cache = new Map<HitOrder, [string[], number, StepId[] | null][]>()
  const all = (order: HitOrder) => {
    if (!cache.has(order))
      cache.set(
        order,
        RULE_SETS.flatMap((rules) =>
          TARGETS.map(
            (target) =>
              [rules, target, solve(target, parse(rules), 0, [], order)] as [
                string[],
                number,
                StepId[] | null,
              ],
          ),
        ),
      )
    return cache.get(order)!
  }

  test.each(ORDERS)('%s: the game accepts every plan', (order) => {
    for (const [rules, target, plan] of all(order)) {
      expect(plan, `${rules.join(',')} → ${target}`).not.toBeNull()
      expect(
        gameVerdict(plan!, target, rules),
        `${rules.join(',')} → ${target}: ${formatPlan(plan!)}`,
      ).toBeNull()
    }
  })

  let v08: StepId[][] | undefined
  const old = () =>
    (v08 ??= RULE_SETS.flatMap((rules) => TARGETS.map((target) => solveV08(target, parse(rules))!)))

  test('the checker accepts every plan of the v0.8.0 solver, checked in the game', () => {
    all('runs').forEach(([rules, target], i) => {
      const plan = old()[i]!
      expect(
        gameVerdict(plan, target, rules),
        `${rules.join(',')} → ${target}: ${formatPlan(plan)}`,
      ).toBeNull()
    })
  })

  test.each(ORDERS)('%s: as many hits as the v0.8.0 solver, every rule set and target', (order) => {
    all(order).forEach(([rules, target, plan], i) =>
      expect(plan!.length, `${rules.join(',')} → ${target}`).toBe(old()[i]!.length),
    )
  })

  test('the order of hits never changes how many hits a plan takes', () => {
    const pairs = all('pairs')
    all('runs').forEach(([rules, target, plan], i) =>
      expect(pairs[i]![2]!.length, `${rules.join(',')} → ${target}`).toBe(plan!.length),
    )
  })
})

describe('only the number and the last three hits matter', () => {
  test('any order of the hits before the last three still ends on the target and meets the rules', () => {
    for (const g of GOLDEN)
      for (const order of ORDERS) {
        const plan = solve(g.target, parse(g.rules), 0, [], order)!
        const head = plan.slice(0, -3)
        const tail = plan.slice(-3)
        let tried = 0
        for (let k = 0; k < 200; k++) {
          const other = [...shuffled(head, k), ...tail]
          const verdict = gameVerdict(other, g.target, g.rules)
          // a shuffle may leave 0…150 or start with a minus: the game breaks or refuses that, whatever the sum
          if (verdict?.startsWith('destroyed') || verdict?.startsWith('refused')) continue
          expect(verdict, `${g.id} ${order}: ${formatPlan(other)}`).toBeNull()
          tried++
        }
        expect(tried, g.id).toBeGreaterThan(0)
      }
  })

  test('the same hits with the last three changed miss the rules', () => {
    // brass bolt: punch last, draw second and third last; the final +2 moved to the front breaks "punch last"
    const plan = solve(87, parse(GOLDEN[0]!.rules))!
    const moved = [plan.at(-1)!, ...plan.slice(0, -1)]
    expect(moved.reduce((w, s) => w + GAME_STEPS[s], 0)).toBe(87)
    expect(gameVerdict(moved, 87, GOLDEN[0]!.rules)).toMatch(/^rule punch_last/)
  })

  test('a plan is never one hit too long: dropping any hit misses the target', () => {
    for (const g of GOLDEN)
      for (const order of ORDERS) {
        const plan = solve(g.target, parse(g.rules), 0, [], order)!
        for (let i = 0; i < plan.length; i++)
          expect(
            gameVerdict(plan.toSpliced(i, 1), g.target, g.rules),
            `${g.id} without hit ${i}`,
          ).not.toBeNull()
      }
  })
})

describe('the work along the way', () => {
  test('simulate gives the running sum of the hits after each of them', () => {
    for (const g of GOLDEN) {
      const plan = solve(g.target, parse(g.rules))!
      let work = 0
      for (let k = 0; k <= plan.length; k++) {
        expect(simulate(plan, k)).toBe(work)
        if (k < plan.length) work += GAME_STEPS[plan[k]!]
      }
      expect(work).toBe(g.target)
    }
  })

  test('replanning after any number of hits: the rest adds up and is no longer than the plan left', () => {
    for (const g of GOLDEN)
      for (const order of ORDERS) {
        const plan = solve(g.target, parse(g.rules), 0, [], order)!
        for (let k = 0; k <= plan.length; k++) {
          const made = plan.slice(0, k)
          const rest = solve(g.target, parse(g.rules), simulate(plan, k), made, order)!
          expect(rest.length, `${g.id} after ${k}`).toBeLessThanOrEqual(plan.length - k)
          expect(
            gameVerdict(rest, g.target, g.rules, simulate(plan, k), made),
            `${g.id} after ${k}`,
          ).toBeNull()
        }
      }
  })

  test('replanning after one wrong press: from wherever it landed, the rest still ends on the target', () => {
    for (const g of GOLDEN) {
      const plan = solve(g.target, parse(g.rules))!
      for (let k = 1; k < plan.length; k++)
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
