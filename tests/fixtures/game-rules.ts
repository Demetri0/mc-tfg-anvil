/**
 * The game's verdict on a hit plan, written from TFC's own sources (ForgeStep, ForgeRule, AnvilBlockEntity) and not
 * from src/lib/core, so the solver's tests check it against the game, not against itself. It imports only the
 * StepId type.
 */
import type { StepId } from '../../src/lib/core/steps'

/** ForgeStep: the work each button adds */
export const GAME_STEPS: Record<StepId, number> = {
  hit_light: -3,
  hit_medium: -6,
  hit_hard: -9,
  draw: -15,
  punch: 2,
  bend: 7,
  upset: 13,
  shrink: 16,
}
/** outside 0…LIMIT the piece breaks */
export const LIMIT = 150

const RULE = /^(hit|draw|punch|bend|upset|shrink)_(last|second_last|third_last|not_last|any)$/

/** ForgeRule.matches on the last three hits (`last` first); a hit rule takes any hit strength */
function ruleMet(raw: string, last?: StepId, second?: StepId, third?: StepId): boolean {
  const m = RULE.exec(raw)
  if (!m) throw new Error(`not a forge rule: ${raw}`)
  const [, type, order] = m
  const is = (s: StepId | undefined) =>
    s !== undefined && (type === 'hit' ? s.startsWith('hit_') : s === type)
  switch (order) {
    case 'last':
      return is(last)
    case 'second_last':
      return is(second)
    case 'third_last':
      return is(third)
    case 'not_last':
      return is(second) || is(third)
    default:
      return is(last) || is(second) || is(third)
  }
}

/** What the game says about a plan: null when it accepts it, else why not. */
export function gameVerdict(
  plan: readonly StepId[],
  target: number,
  rules: readonly string[],
  start = 0,
  history: readonly StepId[] = [],
): string | null {
  let work = start
  const steps = [...history]
  for (const hit of plan) {
    // AnvilBlockEntity: a minus on a fresh piece (no steps, work 0) is refused
    if (steps.length === 0 && work === 0 && GAME_STEPS[hit] < 0) return `refused ${hit} on a fresh piece`
    work += GAME_STEPS[hit]
    steps.push(hit)
    if (work < 0 || work > LIMIT) return `destroyed at ${work}`
  }
  if (work !== target) return `ends at ${work}, not ${target}`
  const [last, second, third] = [steps.at(-1), steps.at(-2), steps.at(-3)]
  for (const raw of rules)
    if (!ruleMet(raw, last, second, third)) return `rule ${raw} not met by ${[third, second, last].join(' ')}`
  return null
}

/** "+16x2 -3" → the buttons of the plan */
export function planSteps(plan: string): StepId[] {
  const byValue = new Map(Object.entries(GAME_STEPS).map(([id, v]) => [v, id as StepId]))
  return plan.split(' ').flatMap((part) => {
    const [v, n = '1'] = part.split('x')
    const id = byValue.get(Number(v))
    if (!id) throw new Error(`no button adds ${v}`)
    return Array<StepId>(Number(n)).fill(id)
  })
}
