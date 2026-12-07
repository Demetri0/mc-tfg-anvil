/** Pure selection rules shared by the picker and the calculator, so both always agree on the metal. */
import type { Dataset, Group, Metal, Recipe } from './schema'

/** Metals used by the families of a group, in dataset order. */
export function groupMetals(d: Dataset, group: Group): Metal[] {
  const groupOf = new Map(d.families.map((f) => [f.key, f.group]))
  const used = new Set(
    d.recipes.filter((r) => r.family && groupOf.get(r.family) === group).map((r) => r.metal),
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
): Recipe | null {
  const sel = selected ?? ''
  if (sel.startsWith('recipe:')) return d.recipes.find((r) => r.id === sel.slice(7)) ?? null
  if (!sel.startsWith('family:')) return null
  const family = d.families.find((f) => f.key === sel.slice(7))
  if (!family) return null
  const members = d.recipes.filter((r) => r.family === family.key)
  // a family without metals has one recipe; otherwise only the browsed metal's, never another metal's
  if (!members.some((r) => r.metal)) return members[0] ?? null
  const metal = browseMetal(d, storedMetal)
  return members.find((r) => r.metal === metal) ?? null
}

/** Metals that have at least one recipe: the browse list, in dataset order. */
export const browseMetals = (d: Dataset): Metal[] =>
  d.metals.filter((x) => d.recipes.some((r) => r.metal === x.key))

/** Where a recipe is browsed: its metal's page, or the Other page ("other" group without a metal). */
export const browsePlace = (r: Recipe): { metal?: string; group: Group } =>
  r.metal ? { metal: r.metal, group: r.group === 'other' ? 'tool' : r.group } : { group: r.group }

/** The metal being browsed: the stored one when it has recipes, otherwise the first. */
export const browseMetal = (d: Dataset, stored: string | undefined): string | undefined => {
  const metals = browseMetals(d)
  return metals.find((x) => x.key === stored)?.key ?? metals[0]?.key
}

/** The recipe that makes an item (the pack has at most one per item), if any. */
export const producerOf = (d: Dataset, item: string): Recipe | undefined =>
  d.recipes.find((r) => r.output.item === item)

/** How a recipe is selected: by its family (so the metal chip follows) or on its own. */
export const selectionOf = (r: Recipe): string => (r.family ? `family:${r.family}` : `recipe:${r.id}`)

/**
 * The anvil stages before a recipe, earliest first: while its input is made on the anvil, the recipe that makes
 * it, and so on back. Where several recipes make an input, the one with the fewest stages wins (data order on a
 * tie). A loop in the data ends the chain.
 */
export function chainOf(d: Dataset, r: Recipe): Recipe[] {
  const makers = new Map<string, Recipe[]>()
  for (const x of d.recipes) makers.set(x.output.item, [...(makers.get(x.output.item) ?? []), x])
  const back = (item: string, seen: Set<string>): Recipe[] => {
    let best: Recipe[] | null = null
    for (const p of makers.get(item) ?? []) {
      const before = seen.has(p.input.item) ? [] : back(p.input.item, new Set(seen).add(p.input.item))
      if (!best || before.length + 1 < best.length) best = [...before, p]
    }
    return best ?? []
  }
  return back(r.input.item, new Set([r.input.item, r.output.item]))
}
