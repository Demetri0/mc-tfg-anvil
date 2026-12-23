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
