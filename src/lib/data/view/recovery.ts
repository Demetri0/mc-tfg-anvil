/** Tab-local knowledge of the current workpiece, adapted for forging components. */
import {
  setWork,
  courseOf,
  correct,
  FRESH,
  workOf,
  type Course,
  type Piece,
  type Correction,
} from '../../core/recovery'
import { parseRule } from '../../core/rules'
import { PAD, pressOutcome, stepValue, WORK_LIMIT, type StepId, type PressOutcome } from '../../core/steps'
import type { HitOrder } from '../../core/solver'
import type { Dataset } from '../schema'
import { hitGroups } from '../plan-groups'
import type { ForgingPlan } from './card'
export { PAD, pressOutcome, WORK_LIMIT } from '../../core/steps'
export type { Piece, Correction } from '../../core/recovery'

export interface Recovery {
  readonly stack: readonly [Piece, ...Piece[]]
  readonly marks: number
}
export const START: Recovery = Object.freeze({ stack: Object.freeze([FRESH]) as readonly [Piece], marks: 0 })

export interface ChipGroup {
  readonly step: StepId
  readonly value: number
  readonly icon?: number
  readonly start: number
  readonly n: number
  readonly known: boolean
  readonly off: boolean
}
export interface ForgingRow {
  readonly target: number
  readonly from: number
  readonly set: boolean
  readonly hits: readonly StepId[] | null
  readonly groups: readonly ChipGroup[]
  readonly done: number
  readonly next: number | null
  readonly work: number
  readonly status: Course['status']
  readonly broken: 'below' | 'above' | null
  readonly onTarget: boolean
  readonly change:
    | { readonly kind: 'none' }
    | { readonly kind: 'fix'; readonly delta: number }
    | { readonly kind: 'set'; readonly hits: number }
  readonly canUndo: boolean
}

const memo = new Map<string, Course>()
function course(
  plan: ForgingPlan,
  step: { readonly id: string; readonly rules: readonly string[] },
  piece: Piece,
  order: HitOrder,
): Course {
  const rules = step.rules.map(parseRule).filter((r) => r !== null)
  // Fresh rows preserve the caller's base hits by identity and never solve.
  if (!piece.set && piece.from === 0 && piece.known.length === 0)
    return courseOf(plan.hits, piece, plan.target, rules, order)
  const key = JSON.stringify([plan.target, step.id, step.rules, order, piece])
  let cached = memo.get(key)
  if (!cached) {
    cached = courseOf(plan.hits, piece, plan.target, rules, order)
    if (memo.size >= 512) memo.clear()
    memo.set(key, cached)
  }
  return cached
}

export function forgingRow(
  d: Dataset,
  plan: ForgingPlan,
  step: { readonly id: string; readonly rules: readonly string[] },
  rec: Recovery,
  order: HitOrder,
): ForgingRow {
  const piece = rec.stack.at(-1)!
  const current = course(plan, step, piece, order)
  const done = Math.max(rec.marks, current.known)
  const groups = hitGroups(
    d,
    current.hits ?? [],
    (i) => `${i < current.known}:${piece.known[i]?.off ?? false}`,
  ).map((g) =>
    Object.freeze({ ...g, known: g.start < current.known, off: piece.known[g.start]?.off ?? false }),
  )
  const status =
    current.status === 'forging' && current.hits && done >= current.hits.length ? 'done' : current.status
  const work =
    current.status === 'destroyed'
      ? workOf(piece)
      : piece.from + (current.hits ?? []).slice(0, done).reduce((sum, hit) => sum + stepValue(hit), 0)
  const previous = rec.stack.at(-2)
  const change: ForgingRow['change'] = !previous
    ? { kind: 'none' }
    : piece.set && piece.known.length === 0
      ? { kind: 'set', hits: current.hits?.length ?? 0 }
      : {
          kind: 'fix',
          delta: (current.hits?.length ?? 0) - (course(plan, step, previous, order).hits?.length ?? 0),
        }
  return {
    target: plan.target,
    from: piece.from,
    set: piece.set,
    hits: current.hits,
    groups: Object.freeze(groups),
    done,
    next: status === 'forging' ? (groups.find((g) => done < g.start + g.n)?.start ?? null) : null,
    work,
    status,
    broken: current.status === 'destroyed' ? (work < 0 ? 'below' : 'above') : null,
    onTarget: current.onTarget,
    change,
    canUndo: rec.stack.length > 1,
  }
}

export interface FixPanelView {
  readonly group: ChipGroup
  readonly press: number
  readonly more: { readonly n: number; readonly breaks: boolean }
  readonly less: { readonly n: number } | null
  readonly keys: readonly (readonly {
    readonly step: StepId
    readonly value: number
    readonly icon?: number
    readonly caption: 'plan' | PressOutcome
  }[])[]
  readonly workBefore: number
}
export function fixPanel(d: Dataset, row: ForgingRow, at: number, press: number): FixPanelView {
  const group = row.groups.find((g) => g.start === at)
  if (!group || !Number.isInteger(press) || press < 1 || press > group.n)
    throw new RangeError('Invalid correction group or press')
  const workBefore = row.from + row.hits!.slice(0, at).reduce((sum, hit) => sum + stepValue(hit), 0)
  const workAt = workBefore + (press - 1) * group.value
  const moreWork = workBefore + (group.n + 1) * group.value
  return {
    group,
    press,
    workBefore,
    more: { n: group.n + 1, breaks: moreWork < 0 || moreWork > WORK_LIMIT },
    less: group.n > 1 ? { n: group.n - 1 } : null,
    keys: PAD.map((r) =>
      r.map((step) => ({
        step,
        value: stepValue(step),
        icon: d.steps[step]?.icon,
        caption:
          step === group.step
            ? 'plan'
            : pressOutcome(workAt, !row.set && row.from === 0 && at === 0 && press === 1, step),
      })),
    ),
  }
}

export function applyCorrection(
  rec: Recovery,
  row: ForgingRow,
  at: number,
  c: Correction,
  replace: boolean,
): Recovery {
  const group = row.groups.find((g) => g.start === at)
  if (!group || !row.hits) throw new RangeError('Invalid correction group')
  const stack = replace && rec.stack.length > 1 ? rec.stack.slice(0, -1) : [...rec.stack]
  const piece = correct(stack.at(-1)!, row.hits, at, group.n, c)
  return { stack: [stack[0]!, ...stack.slice(1), piece], marks: 0 }
}
export function undoCorrection(rec: Recovery): Recovery {
  if (rec.stack.length <= 2) return START
  return { stack: [rec.stack[0], ...rec.stack.slice(1, -1)], marks: 0 }
}
export function markUpTo(rec: Recovery, row: ForgingRow, at: number, applied = false): Recovery {
  // An applied correction already records every known hit; the opening row is now stale.
  if (applied) return rec
  const group = row.groups.find((g) => g.start === at)
  if (!group) throw new RangeError('Invalid mark group')
  return { stack: rec.stack, marks: group.start + group.n }
}

export function applyWork(rec: Recovery, work: number, replace = false): Recovery {
  const piece = setWork(work)
  return piece
    ? { stack: [rec.stack[0], ...rec.stack.slice(1, replace ? -1 : undefined), piece], marks: 0 }
    : rec
}
export function workGuess(row: ForgingRow, at?: number): number {
  const work =
    at === undefined
      ? row.work
      : row.from + (row.hits ?? []).slice(0, at).reduce((sum, hit) => sum + stepValue(hit), 0)
  return Math.max(0, Math.min(WORK_LIMIT, work))
}
