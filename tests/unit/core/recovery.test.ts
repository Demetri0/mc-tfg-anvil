import { readFileSync } from 'node:fs'
import {
  correct,
  courseOf,
  setWork,
  FRESH,
  workOf,
  type Correction,
  type Piece,
} from '../../../src/lib/core/recovery'
import { parseRule } from '../../../src/lib/core/rules'
import { solve } from '../../../src/lib/core/solver'
import { STEP_IDS, type StepId } from '../../../src/lib/core/steps'
import { computeTarget } from '../../../src/lib/core/target'
import type { Dataset } from '../../../src/lib/data/schema'
import { BUNDLED_PACK_VERSIONS } from '../../../src/lib/data/registry'
import { gameVerdict, planSteps } from '../../fixtures/game-rules'

const row = planSteps('+16x2 +13 -3')
const hit = (step: StepId, off = false) => ({ step, off })
const piece = (known: Piece['known']): Piece => ({ from: 0, set: false, known })
const rules = (raw: readonly string[]) => raw.map((r) => parseRule(r)!)
const data = JSON.parse(
  readFileSync(`public/data/${BUNDLED_PACK_VERSIONS[0]}/dataset.json`, 'utf8'),
) as Dataset
const samples = [...new Map(data.recipes.map((r) => [[...r.rules].sort().join(','), r])).values()]

function correctionCases(base: readonly StepId[]) {
  let at = 0
  let n = 1
  for (let i = 0; i < base.length;) {
    let size = 1
    while (base[i + size] === base[i]) size++
    if (size > n) {
      at = i
      n = size
    }
    i += size
  }
  const corrections: Correction[] = [{ kind: 'more' }]
  if (n > 1) corrections.push({ kind: 'less' })
  for (const press of new Set([1, Math.min(2, n), n]))
    for (const step of STEP_IDS) if (step !== base[at]) corrections.push({ kind: 'instead', press, step })
  return { at, n, corrections }
}
function correctedVerdict(
  base: StepId[],
  at: number,
  n: number,
  c: Correction,
  target: number,
  raw: readonly string[],
) {
  try {
    const p = correct(FRESH, base, at, n, c)
    const course = courseOf(base, p, target, rules(raw), 'runs')
    if (course.status === 'destroyed') return 'destroyed'
    if (course.hits === null) return 'no-plan'
    return gameVerdict(
      course.hits.slice(course.known),
      target,
      raw,
      workOf(p),
      p.known.map((h) => h.step),
    )
  } catch (error) {
    return error instanceof Error && error.message === 'The game refuses this press on a fresh piece'
      ? 'refused'
      : String(error)
  }
}

// Regression: a wrong press previously left the player with the unchanged plan.
test.each<{ correction: Correction; expected: Piece['known'] }>([
  { correction: { kind: 'more' }, expected: [hit('shrink'), hit('shrink'), hit('shrink', true)] },
  { correction: { kind: 'less' }, expected: [hit('shrink')] },
  { correction: { kind: 'instead', press: 1, step: 'punch' }, expected: [hit('punch', true)] },
  { correction: { kind: 'instead', press: 2, step: 'punch' }, expected: [hit('shrink'), hit('punch', true)] },
])('records what happened for $correction', ({ correction, expected }) => {
  expect(correct(FRESH, row, 0, 2, correction)).toEqual(piece(expected))
})

test('a correction on a done chip truncates the known history there', () => {
  const before = piece([hit('shrink'), hit('punch', true), hit('upset'), hit('hit_light')])
  const corrected = correct(before, ['shrink', 'punch', 'upset', 'hit_light'], 2, 1, { kind: 'more' })
  expect(corrected.known).toEqual([hit('shrink'), hit('punch', true), hit('upset'), hit('upset', true)])
  expect(before.known).toHaveLength(4)
})

test.each<{ at: number; n: number; c: Correction }>([
  { at: 0, n: 1, c: { kind: 'less' } },
  { at: 0, n: 2, c: { kind: 'instead', press: 0, step: 'punch' } },
  { at: 0, n: 2, c: { kind: 'instead', press: 3, step: 'punch' } },
  { at: 0, n: 2, c: { kind: 'instead', press: 1.5, step: 'punch' } },
  { at: 0, n: 2, c: { kind: 'instead', press: 1, step: 'shrink' } },
  { at: 0, n: 2, c: { kind: 'instead', press: 1, step: 'draw' } },
  { at: -1, n: 2, c: { kind: 'more' } },
  { at: 0, n: 0, c: { kind: 'more' } },
  { at: 0.5, n: 2, c: { kind: 'more' } },
  { at: 3, n: 2, c: { kind: 'more' } },
  { at: 1, n: 2, c: { kind: 'more' } },
])('rejects an invalid correction $at/$n/$c', ({ at, n, c }) => {
  expect(() => correct(FRESH, row, at, n, c)).toThrow()
})

test('a fresh piece uses the exact base plan without solving it again', () => {
  expect(courseOf(row, FRESH, 42, [], 'runs').hits).toBe(row)
  expect(Object.isFrozen(FRESH)).toBe(true)
  expect(Object.isFrozen(FRESH.known)).toBe(true)
})

test('the remaining plan follows two corrections', () => {
  const first = correct(FRESH, row, 0, 2, { kind: 'more' })
  const course = courseOf(row, first, 42, [], 'runs')
  expect(
    gameVerdict(
      course.hits!.slice(course.known),
      42,
      [],
      workOf(first),
      first.known.map((h) => h.step),
    ),
  ).toBeNull()
  const second = correct(first, course.hits!, course.known, 1, { kind: 'more' })
  const next = courseOf(row, second, 42, [], 'runs')
  expect(
    gameVerdict(
      next.hits!.slice(next.known),
      42,
      [],
      workOf(second),
      second.known.map((h) => h.step),
    ),
  ).toBeNull()
})

test.each([
  { hits: planSteps('+2 -15'), work: -13 },
  { hits: planSteps('+16x10'), work: 160 },
  { hits: planSteps('+2 -15 +16'), work: 3 },
])('a piece that crossed a limit is destroyed at $work', ({ hits, work }) => {
  const p = piece(hits.map((s) => hit(s)))
  expect(workOf(p)).toBe(work)
  expect(courseOf(row, p, 42, [], 'runs')).toMatchObject({ hits, known: hits.length, status: 'destroyed' })
})

test('known hits that meet the target finish the piece', () => {
  const p = piece([hit('shrink'), hit('upset')])
  expect(courseOf(row, p, 29, rules(['upset_last']), 'runs')).toEqual({
    hits: ['shrink', 'upset'],
    known: 2,
    status: 'done',
    onTarget: false,
  })
})

test('being on target with unmet rules adds a closing series', () => {
  const p = piece([hit('shrink'), hit('upset')])
  const course = courseOf(row, p, 29, rules(['punch_last']), 'runs')
  expect(course).toMatchObject({ known: 2, status: 'forging', onTarget: true })
  expect(gameVerdict(course.hits!.slice(2), 29, ['punch_last'], 29, ['shrink', 'upset'])).toBeNull()
})

test('an impossible base plan remains unavailable on a fresh piece', () => {
  expect(courseOf(null, FRESH, 42, [], 'runs')).toEqual({
    hits: null,
    known: 0,
    status: 'no-plan',
    onTarget: false,
  })
})

test.each(samples)('the game accepts each corrected course for $id', (recipe) => {
  const target = computeTarget(0n, recipe.id)
  const base = solve(target, rules(recipe.rules))!
  const { at, n, corrections } = correctionCases(base)
  for (const c of corrections) {
    const actual =
      c.kind === 'instead'
        ? [...Array<StepId>(c.press - 1).fill(base[at]!), c.step]
        : Array<StepId>(n + (c.kind === 'more' ? 1 : -1)).fill(base[at]!)
    const known = [...base.slice(0, at), ...actual]
    const verdict = gameVerdict(known, target, recipe.rules)
    const expected = verdict?.startsWith('destroyed')
      ? 'destroyed'
      : verdict?.startsWith('refused')
        ? 'refused'
        : null
    expect(correctedVerdict(base, at, n, c, target, recipe.rules), `${recipe.id}: ${JSON.stringify(c)}`).toBe(
      expected,
    )
  }
})

test.each([0, 150, 57])('sets valid work %i with unknown history', (value) => {
  expect(setWork(value)).toEqual({ from: value, set: true, known: [] })
})
test.each([-1, 151, 57.5, NaN, Infinity])('rejects invalid work %s', (value) => {
  expect(setWork(value)).toBeNull()
})
test.each(samples)('plans independently of unknown history for $id', (recipe) => {
  const target = computeTarget(1n, recipe.id)
  const meetingHistory = courseOf(null, setWork(0)!, target, rules(recipe.rules), 'runs').hits!.slice(-3)
  for (const value of [0, 57, target, 150]) {
    const p = setWork(value)!
    const course = courseOf(null, p, target, rules(recipe.rules), 'runs')
    expect(course.hits).not.toBeNull()
    for (const history of [[], meetingHistory, planSteps('-15 +16 -6')])
      expect(gameVerdict(course.hits!, target, recipe.rules, value, history)).toBeNull()
  }
})

test('a mistake after setting work keeps its origin and uses only the newly known hits', () => {
  const p = correct(setWork(32)!, planSteps('+16 -3'), 0, 1, { kind: 'instead', press: 1, step: 'bend' })
  expect(p).toEqual({ from: 32, set: true, known: [hit('bend', true)] })
  const course = courseOf(null, p, 48, rules(['hit_last']), 'runs')
  expect(gameVerdict(course.hits!.slice(course.known), 48, ['hit_last'], 39, ['bend'])).toBeNull()
})
