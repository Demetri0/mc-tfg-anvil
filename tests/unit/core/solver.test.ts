import { parseRule, ruleMetByTail, type Rule } from '../../../src/lib/core/rules'
import { formatPlan, simulate, solve } from '../../../src/lib/core/solver'
import { PAD, pressOutcome, STEPS, WORK_LIMIT, type StepId } from '../../../src/lib/core/steps'
import { GAME_STEPS, LIMIT, gameVerdict } from '../../fixtures/game-rules'

const rules = (raw: readonly string[]): Rule[] => raw.map((r) => parseRule(r)!)

test('step values and the work limit match the game', () => {
  expect(Object.fromEntries(STEPS.map((s) => [s.id, s.value]))).toEqual(GAME_STEPS)
  expect(WORK_LIMIT).toBe(LIMIT)
})

test('reaches the lowest, a middle and the highest goal within limits and meets the rules', () => {
  const raw = ['hit_last', 'bend_not_last', 'draw_not_last']
  for (const goal of [40, 41, 77, 112, 113])
    expect(gameVerdict(solve(goal, rules(raw))!, goal, raw), `→ ${goal}`).toBeNull()
})

test('plans are the fewest hits', () => {
  expect(solve(16, [])).toEqual(['shrink'])
  expect(solve(13, rules(['upset_last']))).toEqual(['upset'])
})

test('the first hit at work 0 is never negative', () => {
  expect(['punch', 'bend', 'upset', 'shrink']).toContain(solve(40, rules(['hit_last']))![0])
})

test('rules that no plan can meet give null', () => {
  expect(solve(60, rules(['hit_last', 'draw_last']))).toBeNull()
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

test('a plan formats as short text for chat', () => {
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
  const raw = ['hit_last', 'bend_not_last', 'draw_not_last']
  const rs = rules(raw)

  test('from any work 0…150 a plan reaches every goal and meets the rules', () => {
    for (let start = 0; start <= WORK_LIMIT; start += 7)
      for (const goal of [40, 77, 113]) {
        const history: StepId[] = ['upset', 'punch']
        const plan = solve(goal, rs, start, history)
        expect(plan, `${start} → ${goal}`).not.toBeNull()
        expect(gameVerdict(plan!, goal, raw, start, history), `${start} → ${goal}`).toBeNull()
      }
  })

  test('hits already made count for the rules', () => {
    // the upset already made is the second last hit: one more upset finishes
    expect(solve(26, rules(['upset_last', 'upset_second_last']), 13, ['upset'])).toEqual(['upset'])
    // without it, one upset is not enough
    expect(solve(26, rules(['upset_last', 'upset_second_last']), 13)).not.toEqual(['upset'])
  })

  test('the work already on the goal with the rules met needs no more hits', () => {
    expect(solve(29, rules(['upset_last', 'shrink_second_last']), 29, ['shrink', 'upset'])).toEqual([])
  })

  test('on the goal but with the rules unmet, a plan that comes back', () => {
    const plan = solve(29, rules(['punch_last']), 29, ['shrink', 'upset'])!
    expect(plan.length).toBeGreaterThan(0)
    expect(gameVerdict(plan, 29, ['punch_last'], 29, ['shrink', 'upset'])).toBeNull()
  })
})

describe('hit order: safe first, then runs or pairs', () => {
  const bolt = rules(['punch_last', 'draw_second_last', 'draw_third_last'])
  const longestRun = (plan: StepId[]) => {
    let best = 0
    for (let i = 0, n = 0; i < plan.length; i++)
      best = Math.max(best, (n = plan[i] === plan[i - 1] ? n + 1 : 1))
    return best
  }
  const switches = (plan: StepId[]) => plan.filter((s, i) => i > 0 && s !== plan[i - 1]).length

  test('both orders start with a big plus, away from 0, where it costs no hit', () => {
    // the v0.8.0 plan for the brass bolt at 87 started with +2, where any minus would break the piece
    for (const order of ['runs', 'pairs'] as const) {
      expect(solve(87, bolt, 0, [], order)![0], order).toBe('shrink')
      expect(solve(57, rules(['shrink_last']), 0, [], order)![0], order).toBe('shrink')
    }
  })

  test('pairs: no three equal hits in a row where the fewest hits allow it', () => {
    expect(longestRun(solve(87, bolt, 0, [], 'runs')!)).toBe(5)
    expect(longestRun(solve(87, bolt, 0, [], 'pairs')!)).toBe(2)
    // the designer's example: target 77 with "hit last, upset second and third last"
    expect(
      longestRun(solve(77, rules(['hit_last', 'upset_second_last', 'upset_third_last']), 0, [], 'pairs')!),
    ).toBe(2)
  })

  test('pairs: a longer run where the fewest hits need it', () => {
    // 111 in nine hits with "punch last, hit not last" takes six +16
    expect(longestRun(solve(111, rules(['punch_last', 'hit_not_last']), 0, [], 'pairs')!)).toBe(6)
  })

  test('runs: fewer switches between buttons than pairs', () => {
    expect(switches(solve(87, bolt, 0, [], 'runs')!)).toBe(4)
    expect(switches(solve(87, bolt, 0, [], 'pairs')!)).toBe(7)
  })

  test('the hits already made count for the run and the switch', () => {
    expect(solve(79, [], 50, ['upset', 'upset'], 'pairs')).toEqual(['shrink', 'upset'])
    expect(solve(79, [], 50, ['upset', 'upset'], 'runs')).toEqual(['upset', 'shrink'])
  })
})

test('the pad follows the game screen row by row', () => {
  expect(PAD).toEqual([
    ['hit_light', 'hit_medium', 'punch', 'bend'],
    ['hit_hard', 'draw', 'upset', 'shrink'],
  ])
})

test.each([0, 2, 3, 6, 7, 9, 13, 15, 134, 137, 143, 148, 150])(
  'button outcomes match the game at work %i',
  (work) => {
    for (const fresh of [false, true])
      for (const { id } of STEPS) {
        const history: StepId[] = fresh ? [] : ['shrink']
        const verdict = gameVerdict([id], -1, [], work, history)
        const expected = verdict?.startsWith('refused')
          ? 'refused'
          : verdict?.startsWith('destroyed')
            ? 'breaks'
            : 'ok'
        expect(pressOutcome(work, fresh && work === 0, id), `${work}/${fresh}/${id}`).toBe(expected)
      }
  },
)
