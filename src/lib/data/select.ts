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

/**
 * "family:<key>" → the member in the browsed metal, or null when that metal does not make it (the choice is kept
 * and comes back on a metal that does); "recipe:<id>" → that recipe.
 */
export function resolveSelection(
  d: Dataset,
  selected: string | undefined,
  storedMetal: string | undefined,
  /** the page being browsed: a recipe without a family shows only on its own page and in Favourites
   * (like a family the metal does not make); without it, the recipe itself, for the address */
  group?: string,
): Goal | null {
  const sel = selected ?? ''
  if (sel.startsWith('recipe:')) {
    const r = goalById(d).get(sel.slice(7)) ?? null
    if (!r || group === undefined || group === 'fav') return r
    if (group === 'other') return r.metal ? null : r
    return r.metal && r.metal === browseMetal(d, storedMetal) ? r : null
  }
  if (!sel.startsWith('family:')) return null
  const family = familyByKey(d).get(sel.slice(7))
  if (!family) return null
  const members = goalsOf(d).filter((r) => r.family === family.key)
  if (group === 'other' && members.some((r) => r.metal)) return null
  // a family without metals has one recipe; otherwise only the browsed metal's, never another metal's
  if (!members.some((r) => r.metal)) return members[0] ?? null
  const metal = browseMetal(d, storedMetal)
  return members.find((r) => r.metal === metal) ?? null
}

/**
 * Why the chosen item has no card on the page being browsed: it is made from another metal (`madeFrom`), or the
 * browsed metal does not make it (`notIn`). Null when it has a card, or nothing is chosen.
 */
export type Elsewhere = { madeFrom: Metal; item: LocalizedName } | { notIn: Metal; item: LocalizedName }
export function elsewhere(
  d: Dataset,
  selected: string | undefined,
  storedMetal: string | undefined,
  group: string | undefined,
): Elsewhere | null {
  const sel = selected ?? ''
  if (resolveSelection(d, sel, storedMetal, group)) return null
  const metal = (key: string | undefined) => (key ? metalByKey(d).get(key) : undefined)
  const browsed = group === 'other' ? undefined : metal(browseMetal(d, storedMetal))
  if (sel.startsWith('recipe:') || (sel.startsWith('family:') && group === 'other')) {
    // a recipe without a family, or a metal's item on the Other page: say where it is made
    const goal = resolveSelection(d, sel, storedMetal)
    if (!goal) return null
    const own = metal(goal.metal)
    if (own) return { madeFrom: own, item: goal.output.name }
    return browsed ? { notIn: browsed, item: goal.output.name } : null
  }
  if (!sel.startsWith('family:')) return null
  const family = familyByKey(d).get(sel.slice(7))
  return family && browsed ? { notIn: browsed, item: family.name } : null
}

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
export const selOf = (r: Goal): string => (r.family ? `family:${r.family}` : `recipe:${r.id}`)
