/** UI labels for core enums (steps, rule types and orders) and for seeds, from Paraglide messages. */
import type { StepView, CardView } from '../data/chain-view'
import type { Locale } from '../data/schema'
import { nameIn } from '../data/view/names'
import type { RuleOrder, RuleType } from '../core/rules'
import { parseSeed } from '../core/seed'
import type { StepId } from '../core/steps'
import { m } from '../paraglide/messages.js'
import type { CurrentSeed } from '../state/app-state.svelte'
import type { SeedEntry } from '../state/storage'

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

/** How a seed is shown: its name, or "Seed <number>" when unnamed. */
export const seedLabel = (s: SeedEntry): string =>
  s.name || m.seed_unnamed({ value: String(parseSeed(s.input)?.value ?? s.input) })

/** The seed in effect: a library seed by its label, a link's seed the library lacks by its number. */
export const currentSeedLabel = (s: CurrentSeed): string =>
  s.entry ? seedLabel(s.entry) : m.seed_unnamed({ value: String(s.value) })

/** A custom step has a UI title rather than a localized game name. */
export const stepName = (step: Pick<StepView, 'name'>, locale: Locale): string =>
  step.name === null ? m.custom_title() : nameIn(step.name, locale)

/** The output name, or the shared custom title. */
export const cardTitle = (card: Pick<CardView, 'title'>, locale: Locale): string =>
  card.title === null ? m.custom_title() : nameIn(card.title, locale)
