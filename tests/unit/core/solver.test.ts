import { parseRule, ruleMetByTail, type Rule } from '../../../src/lib/core/rules'
import { simulate, solve } from '../../../src/lib/core/solver'
import { STEPS, WORK_LIMIT, type StepId } from '../../../src/lib/core/steps'

const value = (s: StepId) => STEPS.find((x) => x.id === s)!.value
const rules = (...raw: string[]): Rule[] => raw.map((r) => parseRule(r)!)

function assertValidPlan(plan: StepId[], goal: number, rs: Rule[], start = 0, history: StepId[] = []) {
  let w = start
  for (const s of plan) {
    w += value(s)
    expect(w).toBeGreaterThanOrEqual(0)
    expect(w).toBeLessThanOrEqual(WORK_LIMIT)
  }
  expect(w).toBe(goal)
  const tail = [...history, ...plan].slice(-3).reverse()
  for (const r of rs) expect(ruleMetByTail(r, tail)).toBe(true)
}

test('step values match the game', () => {
  expect(Object.fromEntries(STEPS.map((s) => [s.id, s.value]))).toEqual({
    hit_light: -3,
    hit_medium: -6,
    hit_hard: -9,
    draw: -15,
    punch: 2,
    bend: 7,
    upset: 13,
    shrink: 16,
  })
  expect(WORK_LIMIT).toBe(150)
})

test('reaches every possible goal within limits and meets the rules', () => {
  const rs = rules('hit_last', 'bend_not_last', 'draw_not_last')
  for (let goal = 40; goal < 114; goal++) assertValidPlan(solve(goal, rs)!, goal, rs)
})

test('plans are the fewest hits', () => {
  expect(solve(16, [])).toEqual(['shrink'])
  expect(solve(13, rules('upset_last'))).toEqual(['upset'])
})

test('the first hit at work 0 is never negative', () => {
  expect(['punch', 'bend', 'upset', 'shrink']).toContain(solve(40, rules('hit_last'))![0])
})

test('rules that no plan can meet give null', () => {
  expect(solve(60, rules('hit_last', 'draw_last'))).toBeNull()
})

test('unknown rule strings are rejected', () => {
  expect(parseRule('twist_last')).toBeNull()
  expect(parseRule('hit_first')).toBeNull()
  expect(parseRule('bend_second_last')).toEqual({ type: 'bend', order: 'second_last' })
})

test('hit rules accept any hit strength', () => {
  const r = parseRule('hit_last')!
  for (const s of ['hit_light', 'hit_medium', 'hit_hard'] as const) expect(ruleMetByTail(r, [s])).toBe(true)
  expect(ruleMetByTail(r, ['draw'])).toBe(false)
})

test('not_last means second or third from the end', () => {
  const r = parseRule('bend_not_last')!
  expect(ruleMetByTail(r, ['bend', 'draw', 'draw'])).toBe(false)
  expect(ruleMetByTail(r, ['draw', 'bend', 'draw'])).toBe(true)
  expect(ruleMetByTail(r, ['draw', 'draw', 'bend'])).toBe(true)
})

test('simulate gives the work after the first n hits', () => {
  expect(simulate(['shrink', 'shrink', 'hit_light'], 0)).toBe(0)
  expect(simulate(['shrink', 'shrink', 'hit_light'], 2)).toBe(32)
  expect(simulate(['shrink', 'shrink', 'hit_light'], 3)).toBe(29)
})

test('a plan formats as short text for chat', async () => {
  const { formatPlan } = await import('../../../src/lib/core/solver')
  expect(
    formatPlan([
      'punch',
      'upset',
      'upset',
      'upset',
      'upset',
      'shrink',
      'hit_light',
      'hit_light',
      'hit_light',
    ]),
  ).toBe('+2 +13x4 +16 -3x3')
  expect(formatPlan([])).toBe('')
})

describe('replanning from the middle: the work so far and the hits already made', () => {
  const rs = rules('hit_last', 'bend_not_last', 'draw_not_last')

  test('from any work 0…150 a plan reaches every goal and meets the rules', () => {
    for (let start = 0; start <= WORK_LIMIT; start += 7)
      for (const goal of [40, 77, 113]) {
        const history: StepId[] = ['upset', 'punch']
        const plan = solve(goal, rs, start, history)
        expect(plan, `${start} → ${goal}`).not.toBeNull()
        assertValidPlan(plan!, goal, rs, start, history)
      }
  })

  test('hits already made count for the rules', () => {
    // the upset already made is the second last hit: one more upset finishes
    expect(solve(26, rules('upset_last', 'upset_second_last'), 13, ['upset'])).toEqual(['upset'])
    // without it, one upset is not enough
    expect(solve(26, rules('upset_last', 'upset_second_last'), 13)).not.toEqual(['upset'])
  })

  test('the work already on the goal with the rules met needs no more hits', () => {
    expect(solve(29, rules('upset_last', 'shrink_second_last'), 29, ['shrink', 'upset'])).toEqual([])
  })

  test('on the goal but with the rules unmet, a plan that comes back', () => {
    const plan = solve(29, rules('punch_last'), 29, ['shrink', 'upset'])!
    expect(plan.length).toBeGreaterThan(0)
    assertValidPlan(plan, 29, rules('punch_last'), 29, ['shrink', 'upset'])
  })
})

describe('hit order: safe first, then runs or pairs', { timeout: 30000 }, () => {
  const RULE_SETS = [
    [],
    rules('hit_last', 'bend_not_last', 'draw_not_last'),
    rules('hit_last', 'upset_second_last', 'upset_third_last'),
    rules('punch_last', 'draw_second_last', 'draw_third_last'),
    rules('shrink_last'),
  ]
  const GOALS = Array.from({ length: 74 }, (_, i) => 40 + i)
  /** buttons that would destroy the piece at once if pressed instead, summed over the plan */
  function fatal(plan: StepId[]) {
    let w = 0
    let n = 0
    plan.forEach((s, i) => {
      for (const x of STEPS)
        if (!(i === 0 && x.value < 0) && (w + x.value < 0 || w + x.value > WORK_LIMIT)) n++
      w += value(s)
    })
    return n
  }
  const longestRun = (plan: StepId[]) => {
    let best = 0
    for (let i = 0, n = 0; i < plan.length; i++)
      best = Math.max(best, (n = plan[i] === plan[i - 1] ? n + 1 : 1))
    return best
  }
  const switches = (plan: StepId[]) => plan.filter((s, i) => i > 0 && s !== plan[i - 1]).length
  const cache = new Map<string, { plan: StepId[]; fewest: number }[]>()
  const all = (order: 'runs' | 'pairs') => {
    if (!cache.has(order)) cache.set(order, plans(order))
    return cache.get(order)!
  }
  const plans = (order: 'runs' | 'pairs') =>
    RULE_SETS.flatMap((rs) =>
      GOALS.map((goal) => {
        const plan = solve(goal, rs, 0, [], order)!
        assertValidPlan(plan, goal, rs)
        return { plan, fewest: solve(goal, rs)!.length }
      }),
    )
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

  test('both orders keep the fewest hits', () => {
    for (const order of ['runs', 'pairs'] as const)
      for (const { plan, fewest } of all(order)) expect(plan.length).toBe(fewest)
  })

  test('both orders keep the piece safe: a wrong button rarely destroys it', () => {
    for (const order of ['runs', 'pairs'] as const)
      expect(mean(all(order).map((p) => fatal(p.plan)))).toBeLessThan(0.2)
  })

  test('pairs: three equal hits in a row only where the fewest hits need them', () => {
    const pairs = all('pairs')
    expect(pairs.filter((p) => longestRun(p.plan) > 2).length / pairs.length).toBeLessThan(0.25)
    // the designer's example: target 77 with "hit last, upset second and third last"
    expect(longestRun(solve(77, RULE_SETS[2]!, 0, [], 'pairs')!)).toBeLessThanOrEqual(2)
  })

  test('runs: fewer switches between buttons than pairs', () => {
    expect(mean(all('runs').map((p) => switches(p.plan)))).toBeLessThan(
      mean(all('pairs').map((p) => switches(p.plan))) - 1,
    )
  })

  test('the hits already made count for the run and the switch', () => {
    expect(solve(79, [], 50, ['upset', 'upset'], 'pairs')).toEqual(['shrink', 'upset'])
    expect(solve(79, [], 50, ['upset', 'upset'], 'runs')).toEqual(['upset', 'shrink'])
  })
})
