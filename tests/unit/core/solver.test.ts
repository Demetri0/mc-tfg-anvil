import { parseRule, ruleMetByTail, type Rule } from '../../../src/lib/core/rules'
import { simulate, solve } from '../../../src/lib/core/solver'
import { STEPS, WORK_LIMIT, type StepId } from '../../../src/lib/core/steps'

const value = (s: StepId) => STEPS.find((x) => x.id === s)!.value
const rules = (...raw: string[]): Rule[] => raw.map((r) => parseRule(r)!)

function assertValidPlan(plan: StepId[], goal: number, rs: Rule[]) {
  let w = 0
  for (const s of plan) {
    w += value(s)
    expect(w).toBeGreaterThanOrEqual(0)
    expect(w).toBeLessThanOrEqual(WORK_LIMIT)
  }
  expect(w).toBe(goal)
  const tail = plan.slice(-3).reverse()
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
