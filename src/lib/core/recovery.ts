/** What is known about the current workpiece, independent of optional progress marks. */
import type { Rule } from './rules'
import { solve, type HitOrder } from './solver'
import { pressOutcome, stepValue, WORK_LIMIT, type StepId } from './steps'

export interface KnownHit {
  readonly step: StepId
  /** Pressed instead of the plan, or once more than it. */
  readonly off: boolean
}

export interface Piece {
  readonly from: number
  /** The starting work was set by the player; earlier hits are unknown. */
  readonly set: boolean
  readonly known: readonly KnownHit[]
}

export const FRESH: Piece = Object.freeze({ from: 0, set: false, known: Object.freeze([]) })

export type Correction =
  | { readonly kind: 'more' }
  | { readonly kind: 'less' }
  | { readonly kind: 'instead'; readonly press: number; readonly step: StepId }

/** Replace a group with what actually happened, retaining only the known prefix before it. */
export function correct(
  piece: Piece,
  row: readonly StepId[],
  at: number,
  n: number,
  correction: Correction,
): Piece {
  const step = row[at]
  if (
    !Number.isInteger(at) ||
    at < 0 ||
    !Number.isInteger(n) ||
    n < 1 ||
    at + n > row.length ||
    !step ||
    row.slice(at, at + n).some((s) => s !== step)
  )
    throw new Error('Invalid hit group')
  if (correction.kind === 'less' && n === 1) throw new Error('A single hit cannot be shortened')
  if (
    correction.kind === 'instead' &&
    (!Number.isInteger(correction.press) ||
      correction.press < 1 ||
      correction.press > n ||
      correction.step === step)
  )
    throw new Error('Invalid replacement press')

  const known: KnownHit[] = row.slice(0, at).map((step, i) => ({ step, off: piece.known[i]?.off ?? false }))
  const planned =
    correction.kind === 'instead' ? correction.press - 1 : correction.kind === 'less' ? n - 1 : n
  for (let i = 0; i < planned; i++) known.push({ step, off: false })
  if (correction.kind !== 'less') {
    const actual = correction.kind === 'instead' ? correction.step : step
    const work = piece.from + known.reduce((sum, h) => sum + stepValue(h.step), 0)
    if (pressOutcome(work, !piece.set && known.length === 0, actual) === 'refused')
      throw new Error('The game refuses this press on a fresh piece')
    known.push({ step: actual, off: true })
  }
  return { from: piece.from, set: piece.set, known }
}

export const workOf = (piece: Piece): number =>
  piece.from + piece.known.reduce((sum, h) => sum + stepValue(h.step), 0)

export interface Course {
  readonly hits: readonly StepId[] | null
  readonly known: number
  readonly status: 'forging' | 'done' | 'destroyed' | 'no-plan'
  readonly onTarget: boolean
}

/** Keep untouched plans by identity; otherwise replan from the real work and known last hits. */
export function courseOf(
  base: readonly StepId[] | null,
  piece: Piece,
  target: number,
  rules: readonly Rule[],
  order: HitOrder,
): Course {
  const known = piece.known.length
  if (!piece.set && piece.from === 0 && known === 0)
    return { hits: base, known, status: base === null ? 'no-plan' : 'forging', onTarget: false }
  const history = piece.known.map((h) => h.step)
  let work = piece.from
  for (const step of history) {
    work += stepValue(step)
    if (work < 0 || work > WORK_LIMIT) return { hits: history, known, status: 'destroyed', onTarget: false }
  }
  const rest = solve(target, [...rules], work, history, order)
  return {
    hits: rest === null ? null : [...history, ...rest],
    known,
    status: rest === null ? 'no-plan' : rest.length === 0 ? 'done' : 'forging',
    onTarget: work === target && rest !== null && rest.length > 0,
  }
}

/** Forget unknown hits and plan from a legal work value. */
export function setWork(work: number): Piece | null {
  return Number.isInteger(work) && work >= 0 && work <= WORK_LIMIT
    ? { from: work, set: true, known: [] }
    : null
}
