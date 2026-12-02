/** Anvil recipe rules ("hit_last", "bend_not_last", ...) and how the last three hits satisfy them. */
import type { StepId } from './steps'

export type RuleType = 'hit' | 'draw' | 'punch' | 'bend' | 'upset' | 'shrink'
export type RuleOrder = 'last' | 'second_last' | 'third_last' | 'not_last' | 'any'
export interface Rule {
  type: RuleType
  order: RuleOrder
}

const RULE_RE = /^(hit|draw|punch|bend|upset|shrink)_(last|second_last|third_last|not_last|any)$/

export function parseRule(raw: string): Rule | null {
  const m = RULE_RE.exec(raw)
  return m ? { type: m[1] as RuleType, order: m[2] as RuleOrder } : null
}

export const stepIsType = (s: StepId | undefined, type: RuleType): boolean =>
  s !== undefined && (type === 'hit' ? s.startsWith('hit_') : s === type)

/** tail = [last, second last, third last]; missing hits are undefined. */
export function ruleMetByTail(rule: Rule, tail: readonly (StepId | undefined)[]): boolean {
  const [l1, l2, l3] = tail
  const is = (s: StepId | undefined) => stepIsType(s, rule.type)
  switch (rule.order) {
    case 'last':
      return is(l1)
    case 'second_last':
      return is(l2)
    case 'third_last':
      return is(l3)
    case 'not_last':
      return is(l2) || is(l3)
    case 'any':
      return is(l1) || is(l2) || is(l3)
  }
}
