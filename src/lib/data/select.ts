/** Pure selection rules shared by the picker and the calculator, so both always agree on the metal. */
import type { Dataset, Group, LocalizedName, Metal, Goal } from './schema'
import { goalsOf, goalById, familyByKey, metalByKey } from './goals'
export { goalsOf, graphOf, producerOfGoal, siblingsOf, favouriteGoals } from './goals'

/** Metals used by the families of a group, in dataset order. */
export function groupMetals(d: Dataset, group: Group): Metal[] {
  const used = new Set(
    goalsOf(d)
      .filter((r) => r.group === group)
      .map((r) => r.metal),
  )
  return d.metals.filter((m) => used.has(m.key))
}

/** The strings kept by storage; data has no dependency on state. */
export interface StoredPlace {
  group?: string
  metal?: string
  selected?: string
  custom?: { id: string; rules: string[] }
}
export interface Page {
  kind: 'fav' | 'other' | 'metal'
  metal: string | undefined
}
export type PageRequest = { kind: 'fav' } | { kind: 'other' } | { kind: 'metal'; metal: string }
export type Selection =
  | { kind: 'family'; key: string }
  | { kind: 'recipe'; id: string }
  | { kind: 'custom'; id: string; rules: readonly string[] }

export function pageOf(d: Dataset, stored: StoredPlace): Page {
  return {
    kind: stored.group === 'fav' ? 'fav' : stored.group === 'other' ? 'other' : 'metal',
    metal: browseMetal(d, stored.metal),
  }
}

export function parseSelection(stored: StoredPlace): Selection | null {
  const sel = stored.selected
  if (sel === 'custom') return stored.custom ? { kind: 'custom', ...stored.custom } : null
  if (sel?.startsWith('family:')) return { kind: 'family', key: sel.slice(7) }
  if (sel?.startsWith('recipe:')) return { kind: 'recipe', id: sel.slice(7) }
  return null
}

export const selectionOf = (g: Goal): Selection =>
  g.family ? { kind: 'family', key: g.family } : { kind: 'recipe', id: g.id }

export const selKey = (s: Selection): string =>
  s.kind === 'family' ? `family:${s.key}` : s.kind === 'recipe' ? `recipe:${s.id}` : 'custom'

export const homePage = (g: Goal): PageRequest =>
  g.metal ? { kind: 'metal', metal: g.metal } : { kind: 'other' }

/** Encode a place without clearing a custom draft when selecting a game item. */
export function placePatch(
  page: PageRequest | 'keep',
  sel: Selection | null | 'keep',
  goal?: Goal,
): Partial<StoredPlace> {
  const patch: Partial<StoredPlace> = {}
  if (page !== 'keep') {
    patch.group = page.kind === 'metal' ? 'tool' : page.kind
    if (page.kind === 'metal') patch.metal = page.metal
  }
  if (sel !== 'keep') {
    patch.selected = sel ? selKey(sel) : undefined
    if (sel?.kind === 'custom') patch.custom = { id: sel.id, rules: [...sel.rules] }
  }
  if (goal?.metal) patch.metal = goal.metal
  return patch
}

/** Resolve the address independently of which page currently hides its card. */
export function goalOfAddress(d: Dataset, page: Page, sel: Selection | null): Goal | null {
  if (sel?.kind === 'recipe') return goalById(d).get(sel.id) ?? null
  if (sel?.kind !== 'family' || !familyByKey(d).has(sel.key)) return null
  const members = goalsOf(d).filter((g) => g.family === sel.key)
  return members.some((g) => g.metal)
    ? (members.find((g) => g.metal === page.metal) ?? null)
    : (members[0] ?? null)
}

export type CardState =
  | { kind: 'goal'; goal: Goal }
  | { kind: 'custom'; id: string; rules: readonly string[] }
  | { kind: 'made-from'; item: LocalizedName; metal: Metal }
  | { kind: 'not-in'; item: LocalizedName; metal: Metal }
  | { kind: 'none' }

/** The card or alert for this page, using the same resolution as the address. */
export function cardState(d: Dataset, page: Page, sel: Selection | null): CardState {
  if (sel?.kind === 'custom') return sel
  const goal = goalOfAddress(d, page, sel)
  const browsed = page.kind !== 'other' && page.metal ? metalByKey(d).get(page.metal) : undefined
  if (
    goal &&
    (page.kind === 'fav' ||
      (page.kind === 'other'
        ? !goal.metal
        : sel?.kind === 'family' || (goal.metal && goal.metal === page.metal)))
  ) {
    return { kind: 'goal', goal }
  }
  if (sel?.kind === 'recipe' || (sel?.kind === 'family' && page.kind === 'other')) {
    const own = goal?.metal ? metalByKey(d).get(goal.metal) : undefined
    if (goal && own) return { kind: 'made-from', metal: own, item: goal.output.name }
    if (goal && browsed) return { kind: 'not-in', metal: browsed, item: goal.output.name }
    return { kind: 'none' }
  }
  const family = sel?.kind === 'family' ? familyByKey(d).get(sel.key) : undefined
  return family && browsed ? { kind: 'not-in', metal: browsed, item: family.name } : { kind: 'none' }
}

export const goalKey = (c: CardState): string | null =>
  c.kind === 'goal' ? c.goal.id : c.kind === 'custom' ? `custom:${c.id}|${c.rules.join(',')}` : null

/** Metals that have at least one recipe: the browse list, in dataset order. */
export const browseMetals = (d: Dataset): Metal[] =>
  d.metals.filter((x) => goalsOf(d).some((r) => r.metal === x.key))

/** The pack's main progression metals among the browsable ones, in the same order. */
export const mainMetals = (d: Dataset): Metal[] => browseMetals(d).filter((x) => x.main === true)

/** Where a recipe is browsed: its metal's page, or the Other page ("other" group without a metal). */
export const browsePlace = (r: Goal): { metal?: string; group: Group } =>
  r.metal ? { metal: r.metal, group: r.group === 'other' ? 'tool' : r.group } : { group: r.group }

/** The metal being browsed: the stored one when it has recipes, otherwise the first. */
export const browseMetal = (d: Dataset, stored: string | undefined): string | undefined => {
  const metals = browseMetals(d)
  const chosen = stored ? metalByKey(d).get(stored) : undefined
  return chosen && metals.includes(chosen) ? chosen.key : metals[0]?.key
}

/** The picker selection for a goal: its family when it has one, else the recipe itself. */
export const selOf = (r: Goal): string => selKey(selectionOf(r))
