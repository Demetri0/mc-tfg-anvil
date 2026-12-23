/** UI labels for core enums (steps, rule types and orders), from Paraglide messages. */
import type { RuleOrder, RuleType } from '../core/rules'
import type { StepId } from '../core/steps'
import { m } from '../paraglide/messages.js'

export const stepLabel: Record<StepId, () => string> = {
  hit_light: m.step_hit_light,
  hit_medium: m.step_hit_medium,
  hit_hard: m.step_hit_hard,
  draw: m.step_draw,
  punch: m.step_punch,
  bend: m.step_bend,
  upset: m.step_upset,
  shrink: m.step_shrink,
}

export const ruleTypeLabel: Record<RuleType, () => string> = {
  hit: m.rule_hit,
  draw: m.step_draw,
  punch: m.step_punch,
  bend: m.step_bend,
  upset: m.step_upset,
  shrink: m.step_shrink,
}

export const ruleOrderLabel: Record<RuleOrder, () => string> = {
  last: m.order_last,
  second_last: m.order_second_last,
  third_last: m.order_third_last,
  not_last: m.order_not_last,
  any: m.order_any,
}

/** The anvil a step needs, read out: "Needs an anvil of tier 3 or higher: Wrought Iron Anvil" (name when the data has it) */
export const anvilLabel = (tier: number, anvil: string | undefined): string =>
  anvil ? m.card_anvil_label({ anvil, tier }) : m.card_anvil_tier_label({ tier })
