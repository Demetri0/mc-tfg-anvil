/** Shared chip grouping for the base plan and a piece's recovery row. */
import { stepValue, type StepId } from '../core/steps'
import type { Dataset } from './schema'

/** `boundary` prevents a group from crossing a known or off-plan boundary. */
export function hitGroups(
  d: Dataset,
  hits: readonly StepId[],
  boundary: (index: number) => string = () => '',
) {
  const groups: { step: StepId; value: number; icon?: number; start: number; n: number }[] = []
  for (const [i, step] of hits.entries()) {
    const last = groups.at(-1)
    if (last?.step === step && boundary(last.start) === boundary(i)) last.n++
    else groups.push({ step, value: stepValue(step), icon: d.steps[step]?.icon, start: i, n: 1 })
  }
  return Object.freeze(groups.map((group) => Object.freeze(group)))
}
