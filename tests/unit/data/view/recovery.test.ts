import type { ForgingPlan } from '../../../../src/lib/data/view/card'
import type { StepId } from '../../../../src/lib/core/steps'
import type { Piece } from '../../../../src/lib/core/recovery'
import {
  START,
  applyWork,
  workGuess,
  forgingRow,
  fixPanel,
  applyCorrection,
  undoCorrection,
  markUpTo,
  type Recovery,
  type Correction,
} from '../../../../src/lib/data/view/recovery'
import { planChain } from '../../../../src/lib/data/view/card'
import { chainView } from '../../../../src/lib/data/chain-view'
import { minimalDataset } from '../../../fixtures/datasets'
import { gameVerdict } from '../../../fixtures/game-rules'
import * as solver from '../../../../src/lib/core/solver'

const d = minimalDataset()
const step = { id: 'test:piece', rules: [] as string[] }
const base = (target: number, hits: readonly StepId[] | null): ForgingPlan => ({
  target,
  hits,
  groups: [],
  workAfter: [],
  legend: [],
  rules: [],
  text: '',
})
const plan = base(48, ['shrink', 'shrink', 'shrink'])
const piece = (known: Piece['known']): Piece => ({ from: 0, set: false, known })
const withPiece = (p: Piece, marks = 0): Recovery => ({ stack: [START.stack[0], p], marks })
const rowOf = (rec: Recovery = START, p = plan) => forgingRow(d, p, step, rec, 'runs')

test('an untouched row keeps the base hits by identity', () => {
  const row = rowOf()
  expect(row.hits).toBe(plan.hits)
  expect(row).toMatchObject({
    done: 0,
    next: 0,
    work: 0,
    status: 'forging',
    broken: null,
    change: { kind: 'none' },
    canUndo: false,
  })
  expect(row.groups).toEqual([
    { step: 'shrink', value: 16, icon: undefined, start: 0, n: 3, known: false, off: false },
  ])
})

test('known hits split from the remaining run', () => {
  const row = rowOf(withPiece(piece([{ step: 'shrink', off: false }])))
  expect(row.groups).toEqual([
    { step: 'shrink', value: 16, icon: undefined, start: 0, n: 1, known: true, off: false },
    { step: 'shrink', value: 16, icon: undefined, start: 1, n: 2, known: false, off: false },
  ])
  expect(row).toMatchObject({ done: 1, next: 1, work: 16, change: { kind: 'fix', delta: 0 }, canUndo: true })
  expect(gameVerdict(row.hits!.slice(1), 48, [], 16, ['shrink'])).toBeNull()
})

test('an off-plan hit splits from equal known hits', () => {
  const row = rowOf(
    withPiece(
      piece([
        { step: 'shrink', off: false },
        { step: 'shrink', off: true },
      ]),
    ),
  )
  expect(row.groups.map(({ start, n, known, off }) => ({ start, n, known, off }))).toEqual([
    { start: 0, n: 1, known: true, off: false },
    { start: 1, n: 1, known: true, off: true },
    { start: 2, n: 1, known: false, off: false },
  ])
  expect(gameVerdict(row.hits!.slice(2), 48, [], 32, ['shrink', 'shrink'])).toBeNull()
})

test.each([
  { marks: 1, done: 1, next: 0, work: 16, status: 'forging' },
  { marks: 3, done: 3, next: null, work: 48, status: 'done' },
])('optional marks show $done completed hits', ({ marks, ...expected }) => {
  expect(rowOf({ ...START, marks })).toMatchObject(expected)
})

test.each([
  {
    known: [
      { step: 'punch', off: false },
      { step: 'draw', off: true },
    ] as const,
    broken: 'below',
    work: -13,
  },
  {
    known: Array.from({ length: 10 }, () => ({ step: 'shrink' as const, off: true })),
    broken: 'above',
    work: 160,
  },
])('a destroyed piece reports $broken the work bar', ({ known, broken, work }) => {
  const row = rowOf(withPiece(piece(known)))
  expect(row).toMatchObject({ status: 'destroyed', broken, work, next: null, done: known.length })
  expect(row.hits).toEqual(known.map((h) => h.step))
})

test('a known finish has no next group', () => {
  const row = rowOf(withPiece(piece(Array.from({ length: 3 }, () => ({ step: 'shrink', off: false })))))
  expect(row).toMatchObject({ status: 'done', done: 3, next: null, work: 48, onTarget: false })
  expect(gameVerdict(row.hits!, 48, [])).toBeNull()
})

test('an impossible base has no next group', () => {
  expect(rowOf(START, base(48, null))).toMatchObject({
    hits: null,
    groups: [],
    status: 'no-plan',
    next: null,
  })
})

test('the correction panel disables fresh minus keys', () => {
  const panel = fixPanel(d, rowOf(), 0, 1)
  expect(panel).toMatchObject({ press: 1, workBefore: 0, more: { n: 4, breaks: false }, less: { n: 2 } })
  expect(panel.keys.map((r) => r.map((k) => [k.step, k.caption]))).toEqual([
    [
      ['hit_light', 'refused'],
      ['hit_medium', 'refused'],
      ['punch', 'ok'],
      ['bend', 'ok'],
    ],
    [
      ['hit_hard', 'refused'],
      ['draw', 'refused'],
      ['upset', 'ok'],
      ['shrink', 'plan'],
    ],
  ])
})

test('the correction panel reports keys that break the piece', () => {
  const p = base(3, ['punch', 'bend', 'hit_medium'])
  const row = rowOf(START, p)
  const panel = fixPanel(d, row, 1, 1)
  expect(panel).toMatchObject({ workBefore: 2, less: null })
  expect(panel.keys.map((r) => r.map((k) => k.caption))).toEqual([
    ['breaks', 'breaks', 'ok', 'plan'],
    ['breaks', 'breaks', 'ok', 'ok'],
  ])
})

test('the selected press changes the danger captions', () => {
  const panel = fixPanel(d, rowOf(), 0, 2)
  expect(panel).toMatchObject({ press: 2, workBefore: 0 })
  expect(panel.keys.map((r) => r.map((k) => k.caption))).toEqual([
    ['ok', 'ok', 'ok', 'ok'],
    ['ok', 'ok', 'ok', 'plan'],
  ])
})

test('too many previews a breaking extra press', () => {
  const p = base(144, Array<StepId>(9).fill('shrink'))
  expect(fixPanel(d, rowOf(START, p), 0, 1).more).toEqual({ n: 10, breaks: true })
})

test('another option in the same panel replaces its correction', () => {
  const original = rowOf()
  const first = applyCorrection(START, original, 0, { kind: 'more' }, false)
  const replaced = applyCorrection(first, original, 0, { kind: 'less' }, true)
  expect(first.stack).toHaveLength(2)
  expect(replaced.stack).toHaveLength(2)
  expect(replaced.stack[1]!.known).toEqual([
    { step: 'shrink', off: false },
    { step: 'shrink', off: false },
  ])
  expect(replaced.marks).toBe(0)
  const row = rowOf(replaced)
  expect(gameVerdict(row.hits!.slice(2), 48, [], 32, ['shrink', 'shrink'])).toBeNull()
})

test('a second correction keeps the previous off-plan hit', () => {
  const first = applyCorrection(START, rowOf(), 0, { kind: 'instead', press: 1, step: 'upset' }, false)
  const firstRow = rowOf(first)
  const next = firstRow.groups.find((g) => !g.known)!
  const second = applyCorrection(first, firstRow, next.start, { kind: 'more' }, false)
  expect(second.stack).toHaveLength(3)
  expect(second.stack[2]!.known[0]).toEqual({ step: 'upset', off: true })
  const row = rowOf(second)
  const known = second.stack[2]!.known.map((h) => h.step)
  expect(gameVerdict(row.hits!.slice(known.length), 48, [], row.work, known)).toBeNull()
})

test('correcting an earlier known group truncates the piece', () => {
  const rec = withPiece(
    piece([
      { step: 'shrink', off: false },
      { step: 'shrink', off: true },
    ]),
  )
  const corrected = applyCorrection(rec, rowOf(rec), 0, { kind: 'instead', press: 1, step: 'punch' }, false)
  expect(corrected.stack[2]!.known).toEqual([{ step: 'punch', off: true }])
})

test('undo removes one correction with its marks', () => {
  const one = applyCorrection(START, rowOf(), 0, { kind: 'more' }, false)
  expect(undoCorrection({ ...one, marks: 2 })).toBe(START)
  expect(undoCorrection(START)).toBe(START)
})

test('marking a group records its end without changing the piece', () => {
  const rec = markUpTo(START, rowOf(), 0)
  expect(rec.marks).toBe(3)
  expect(rec.stack).toBe(START.stack)
})

test('recovery never changes the cached base plan (N3)', () => {
  const goal = d.recipes[0]!
  const chain = chainView(d, goal, { quantity: 1 })
  const first = planChain(d, chain, 12345n, 'runs')[goal.id]!
  const row = forgingRow(d, first, goal, START, 'runs')
  const corrected = applyCorrection(START, row, 0, { kind: 'more' }, false)
  const changed = forgingRow(d, first, goal, corrected, 'runs')
  const known = corrected.stack[1]!.known.map((h) => h.step)
  expect(
    gameVerdict(changed.hits!.slice(known.length), first.target, goal.rules, changed.work, known),
  ).toBeNull()
  expect(planChain(d, chain, 12345n, 'runs')[goal.id]).toBe(first)
  expect(Object.isFrozen(first)).toBe(true)
  expect(row.hits).toBe(first.hits)
})

test('rendering a corrected row again reuses its course', () => {
  const solve = vi.spyOn(solver, 'solve')
  const p = base(47, ['shrink', 'shrink', 'upset', 'punch'])
  const rec = withPiece(piece([{ step: 'shrink', off: false }]))
  const row = rowOf(rec, p)
  rowOf(rec, p)
  rowOf(undoCorrection(rec), p)
  expect(solve).toHaveBeenCalledTimes(1)
  expect(gameVerdict(row.hits!.slice(1), 47, [], 16, ['shrink'])).toBeNull()
  solve.mockRestore()
})

test('an untouched row never calls the solver', () => {
  const solve = vi.spyOn(solver, 'solve')
  rowOf()
  expect(solve).not.toHaveBeenCalled()
  solve.mockRestore()
})

test.each([
  { hits: ['shrink'] as StepId[], correction: { kind: 'more' } as Correction, delta: 4 },
  {
    hits: ['punch', 'bend', 'bend'] as StepId[],
    correction: { kind: 'instead', press: 1, step: 'shrink' } as Correction,
    delta: -2,
  },
])('a correction reports a $delta hit change', ({ hits, correction, delta }) => {
  const p = base(16, hits)
  const rec = applyCorrection(START, rowOf(START, p), 0, correction, false)
  const row = rowOf(rec, p)
  const known = rec.stack[1]!.known.map((h) => h.step)
  expect(row.change).toEqual({ kind: 'fix', delta })
  expect(gameVerdict(row.hits!.slice(known.length), 16, [], row.work, known)).toBeNull()
})

// Regression: marking in the corrected panel marked the original run's unmade hits.
test.each([
  { correction: { kind: 'instead', press: 1, step: 'punch' } as Correction, work: 2 },
  { correction: { kind: 'less' } as Correction, work: 64 },
])('marking an applied $correction.kind keeps the corrected work', ({ correction, work }) => {
  const p = base(97, [
    'shrink',
    'shrink',
    'shrink',
    'shrink',
    'shrink',
    'upset',
    'upset',
    'hit_light',
    'hit_light',
    'hit_light',
  ])
  const original = rowOf(START, p)
  const corrected = applyCorrection(START, original, 0, correction, false)
  const marked = markUpTo(corrected, original, 0, true)
  expect(rowOf(marked, p).work).toBe(work)
  expect(marked).toBe(corrected)
})

test('setting work clears marks and stacks exact undoable knowledge', () => {
  const marked = markUpTo(START, rowOf(), 0)
  const rec = applyWork(marked, 57)
  const row = rowOf(rec)
  expect(row).toMatchObject({
    from: 57,
    set: true,
    work: 57,
    done: 0,
    canUndo: true,
    change: { kind: 'set', hits: row.hits!.length },
  })
  expect(gameVerdict(row.hits!, 48, [], 57)).toBeNull()
  expect(undoCorrection(rec)).toBe(START)
  expect(applyWork(rec, 151)).toBe(rec)
  expect(workGuess(row)).toBe(57)
  expect(workGuess(row, 0)).toBe(57)
})
test('work guesses follow marks and the work before a selected group', () => {
  expect(workGuess(rowOf())).toBe(0)
  expect(workGuess(rowOf(markUpTo(START, rowOf(), 0)))).toBe(48)
  const p = base(45, ['shrink', 'shrink', 'upset'])
  const row = rowOf(START, p)
  expect(workGuess(row, 2)).toBe(32)
})

// Regression: Lost count stacked the panel's disowned correction beneath the set value.
test('setting work can replace the open panel correction', () => {
  const prior = applyWork(START, 20)
  const corrected = applyCorrection(prior, rowOf(prior), 0, { kind: 'more' }, false)
  const set = applyWork(corrected, 57, true)
  expect(gameVerdict(rowOf(set).hits!, 48, [], 57)).toBeNull()
  expect(undoCorrection(set)).toEqual(prior)
  expect(applyWork(corrected, 151, true)).toBe(corrected)
})
