/** Validation and rule slots for a recipe outside the loaded dataset. */
import { isRecipeId } from '../../core/ids'
import { parseRule, RULE_ORDERS, RULE_TYPES, type RuleOrder, type RuleType } from '../../core/rules'
import { goalById } from '../goals'
import type { Dataset } from '../schema'

export const RULE_CHOICES = { types: RULE_TYPES, orders: RULE_ORDERS }
export interface RuleSlot {
  type: RuleType | ''
  order: RuleOrder
}
export function slotsOf(rules: readonly string[]): RuleSlot[] {
  return [0, 1, 2].map((i) => parseRule(rules[i] ?? '') ?? { type: '', order: 'last' })
}
export type CustomCheck =
  | { kind: 'ok'; custom: { id: string; rules: string[] } }
  | { kind: 'invalid' }
  | { kind: 'known'; goalId: string }
export function checkCustom(d: Dataset, id: string, slots: readonly RuleSlot[]): CustomCheck {
  id = id.trim()
  if (!isRecipeId(id)) return { kind: 'invalid' }
  if (goalById(d).has(id)) return { kind: 'known', goalId: id }
  return { kind: 'ok', custom: { id, rules: slots.filter((s) => s.type).map((s) => `${s.type}_${s.order}`) } }
}
