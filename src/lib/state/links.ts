/**
 * The address and the app state, both ways: `applyLink` puts a parsed address into the state, `linkOf` gives the
 * address of what the state shows. Pure apart from the AppState calls; App.svelte keeps the two in sync.
 */
import { chainTo } from '../core/chain'
import {
  selOf,
  browseMetal,
  browsePlace,
  goalsOf,
  graphOf,
  producerOfGoal,
  resolveSelection,
} from '../data/select'
import type { Dataset } from '../data/schema'
import type { Link, LinkParts } from '../share'
import type { AppState, ChainState } from './app-state.svelte'
import type { UiState } from './storage'

/** Use the address's seed (see AppState.openSeed); an address without one keeps the current seed. */
export function applyLinkSeed(app: AppState, link: Link): void {
  if (link.seed) app.openSeed(link.seed)
}

/**
 * Show what the address names. Parts it leaves out keep their current value, so a bare address opens where the
 * user stopped. 'unknown' when it names a recipe the data does not have and it is not marked as custom.
 */
export function applyLink(app: AppState, dataset: Dataset, link: Link): 'ok' | 'unknown' {
  applyLinkSeed(app, link)
  const page: Partial<UiState> = link.fav
    ? { group: 'fav' }
    : link.other
      ? { group: 'other' }
      : link.metal
        ? { metal: link.metal, group: 'tool' }
        : {}
  if (link.recipeId) {
    const r = goalsOf(dataset).find((x) => x.id === link.recipeId)
    if (r) {
      app.setUi({ selected: selOf(r), ...browsePlace(r), ...page })
    } else if (link.rules) {
      app.setUi({ selected: 'custom', custom: { id: link.recipeId, rules: link.rules }, ...page })
    } else {
      return 'unknown'
    }
  } else if (link.fav || link.other || link.metal) {
    app.setUi({ ...page, selected: link.item ? `family:${link.item}` : undefined })
  }
  const goal = resolveSelection(dataset, app.ui.selected, app.ui.metal)
  const options = { quantity: link.quantity ?? 1, via: link.via ?? [] }
  const allowed = new Set(
    goal
      ? chainTo(graphOf(dataset), producerOfGoal(goal), options).steps.flatMap((step) =>
          step.options.map((p) => p.id),
        )
      : [],
  )
  app.setChain({ quantity: options.quantity, via: options.via.filter((id) => allowed.has(id)) })
  return 'ok'
}

/** The address of what the state shows: the seed, the card's recipe or else the page, and where it is browsed. */
export function linkOf(
  dataset: Dataset,
  ui: UiState,
  seed: string | undefined,
  chain?: ChainState,
): LinkParts {
  const out: LinkParts = {
    ...(seed ? { seed } : {}),
    ...(chain ? { quantity: chain.quantity, via: chain.via } : {}),
  }
  const other = ui.group === 'other'
  const metal = browseMetal(dataset, ui.metal)
  const fav = ui.group === 'fav'
  const here: LinkParts = fav ? { fav: true } : other ? { other: true } : metal ? { metal } : {}

  if (ui.selected === 'custom' && ui.custom) {
    return { ...out, recipeId: ui.custom.id, rules: ui.custom.rules, ...here }
  }
  const recipe = resolveSelection(dataset, ui.selected, ui.metal)
  if (recipe) {
    // say where it is browsed only when that is not the recipe's own page
    const ownPage = !fav && (other ? !recipe.metal : recipe.metal === metal)
    return { ...out, recipeId: recipe.id, ...(ownPage ? {} : here) }
  }
  const kept = ui.selected?.startsWith('family:') ? ui.selected.slice(7) : undefined
  return { ...out, ...here, ...(kept && !other && !fav ? { item: kept } : {}) }
}
