/** Forging plans and every domain value their renderers need. */
import type { ChainView } from '../chain-view'
import type { Dataset } from '../schema'
import { computeTarget } from '../../core/target'
import { parseRule, ruleMetByTail, type RuleType, type RuleOrder } from '../../core/rules'
import { solve, formatPlan } from '../../core/solver'
import { stepValue, type StepId } from '../../core/steps'
import type { HitOrder } from '../../core/solver'
export { WORK_LIMIT } from '../../core/steps'
export { MAX_QUANTITY, capQuantity } from '../../core/chain'

export interface ForgingPlan {
  readonly target: number
  readonly hits: readonly StepId[] | null
  readonly groups: readonly Readonly<{
    step: StepId
    value: number
    icon?: number
    start: number
    n: number
  }>[]
  readonly workAfter: readonly number[]
  readonly legend: readonly Readonly<{ step: StepId; value: number; icon?: number }>[]
  readonly rules: readonly Readonly<{ type: RuleType; order: RuleOrder; met: boolean }>[]
  readonly text: string
}
const memo = new WeakMap<Dataset, Map<string, ForgingPlan>>()

/** Quantity and route change runs, never a forging's target or plan. */
export function planChain(
  d: Dataset,
  chain: ChainView,
  seed: bigint,
  order: HitOrder,
): Record<string, ForgingPlan> {
  let cache = memo.get(d)
  if (!cache) memo.set(d, (cache = new Map()))
  return Object.fromEntries(
    chain.steps
      .filter((s) => s.kind === 'forge')
      .map((s) => {
        const key = JSON.stringify([String(seed), s.id, s.rules, order])
        let plan = cache.get(key)
        if (!plan) {
          const target = computeTarget(seed, s.id)
          const rules = s.rules.map(parseRule).filter((r) => r !== null)
          const hits = solve(target, rules, 0, [], order)
          const groups: { step: StepId; value: number; icon?: number; start: number; n: number }[] = []
          const workAfter = [0]
          for (const [i, step] of (hits ?? []).entries()) {
            const last = groups.at(-1)
            if (last?.step === step) last.n++
            else groups.push({ step, value: stepValue(step), icon: d.steps[step]?.icon, start: i, n: 1 })
            workAfter.push(workAfter.at(-1)! + stepValue(step))
          }
          plan = Object.freeze({
            target,
            hits: hits ? Object.freeze(hits) : null,
            groups: Object.freeze(groups.map((group) => Object.freeze(group))),
            workAfter: Object.freeze(workAfter),
            legend: Object.freeze(
              [...new Set(hits ?? [])].map((step) =>
                Object.freeze({
                  step,
                  value: stepValue(step),
                  icon: d.steps[step]?.icon,
                }),
              ),
            ),
            rules: Object.freeze(
              rules.map((r) =>
                Object.freeze({
                  ...r,
                  met: hits !== null && ruleMetByTail(r, hits.slice(-3).reverse()),
                }),
              ),
            ),
            text: hits ? formatPlan(hits) : '',
          })
          if (cache.size >= 512) cache.clear()
          cache.set(key, plan)
        }
        return [s.id, plan]
      }),
  )
}
