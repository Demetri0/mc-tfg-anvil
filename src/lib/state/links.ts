/** Apply a shared link to the app state: activate (or add) its seed and select its recipe. */
import type { Dataset } from '../data/schema'
import type { Link } from '../share'
import type { AppState } from './app-state.svelte'

/** A link's seed is only shown, never added to the library (see AppState.setLinkSeed). */
export function applyLinkSeed(app: AppState, link: Link): void {
  if (link.seed) app.setLinkSeed(link.seed)
}

/** 'unknown' when the link names a recipe the data does not have and it is not marked as custom. */
export function applyLinkRecipe(app: AppState, dataset: Dataset, link: Link): 'ok' | 'unknown' {
  if (!link.recipeId) return 'ok'
  const r = dataset.recipes.find((x) => x.id === link.recipeId)
  if (r?.family) {
    const family = dataset.families.find((f) => f.key === r.family)
    app.setUi({
      selected: `family:${r.family}`,
      group: family?.group ?? r.group,
      ...(r.metal ? { metal: r.metal } : {}),
    })
  } else if (r) {
    app.setUi({ selected: `recipe:${r.id}`, group: r.group })
  } else if (link.rules) {
    app.setUi({ selected: 'custom', custom: { id: link.recipeId, rules: link.rules } })
  } else {
    return 'unknown'
  }
  return 'ok'
}
