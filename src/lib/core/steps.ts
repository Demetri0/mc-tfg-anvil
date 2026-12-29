/** Anvil steps and how far each one moves the work value. */

export const STEP_IDS = [
  'hit_light',
  'hit_medium',
  'hit_hard',
  'draw',
  'punch',
  'bend',
  'upset',
  'shrink',
] as const
export type StepId = (typeof STEP_IDS)[number]

export const STEPS: readonly { id: StepId; value: number }[] = [
  { id: 'hit_light', value: -3 },
  { id: 'hit_medium', value: -6 },
  { id: 'hit_hard', value: -9 },
  { id: 'draw', value: -15 },
  { id: 'punch', value: 2 },
  { id: 'bend', value: 7 },
  { id: 'upset', value: 13 },
  { id: 'shrink', value: 16 },
]

/** Work outside 0…WORK_LIMIT destroys the workpiece. */
export const WORK_LIMIT = 150

export const stepValue = (id: StepId): number => STEPS.find((s) => s.id === id)!.value

/** The anvil screen's buttons, row by row, as TFG lays them out (owner-confirmed 2026-12-29). */
export const PAD: readonly (readonly StepId[])[] = [
  ['hit_light', 'hit_medium', 'punch', 'bend'],
  ['hit_hard', 'draw', 'upset', 'shrink'],
]

export type PressOutcome = 'ok' | 'refused' | 'breaks'

/** A fresh piece refuses a minus; leaving the work limits destroys every other piece. */
export function pressOutcome(work: number, fresh: boolean, step: StepId): PressOutcome {
  const value = stepValue(step)
  if (fresh && work === 0 && value < 0) return 'refused'
  return work + value < 0 || work + value > WORK_LIMIT ? 'breaks' : 'ok'
}
