/**
 * The address and the app state, both ways: `applyLink` puts a parsed address into the state, `linkOf` gives the
 * address of what the state shows. Pure apart from the AppState calls; App.svelte keeps the two in sync.
 */
import { goalById } from '../data/goals'
import { allowedVia } from '../data/chain-view'
import { selKey, selectionOf, browsePlace, pageOf, parseSelection, goalOfAddress } from '../data/select'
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
 * user stopped. 'unavailable' when it names a recipe the data does not have and it is not marked as custom.
 */
export function applyLink(app: AppState, dataset: Dataset, link: Link): 'ok' | 'unavailable' {
  const recipe = link.recipeId ? goalById(dataset).get(link.recipeId) : undefined
  if (link.recipeId && !recipe && !link.rules) {
    app.unavailable = link.recipeId
    return 'unavailable'
  }
  app.unavailable = null
  applyLinkSeed(app, link)
  const page: Partial<UiState> = link.fav
    ? { group: 'fav' }
    : link.other
      ? { group: 'other' }
      : link.metal
        ? { metal: link.metal, group: 'tool' }
        : {}
  if (link.recipeId) {
    const r = recipe
    if (r) {
      app.setUi({ selected: selKey(selectionOf(r)), ...browsePlace(r), ...page })
    } else if (link.rules) {
      app.setUi({ selected: 'custom', custom: { id: link.recipeId, rules: link.rules }, ...page })
    }
  } else if (link.fav || link.other || link.metal) {
    app.setUi({ ...page, selected: link.item ? selKey({ kind: 'family', key: link.item }) : undefined })
  }
  const goal = goalOfAddress(dataset, pageOf(dataset, app.ui), parseSelection(app.ui))
  const options = { quantity: link.quantity ?? 1, via: link.via ?? [] }
  app.setChain({ quantity: options.quantity, via: goal ? allowedVia(dataset, goal, options) : [] })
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
  const page = pageOf(dataset, ui)
  const selection = parseSelection(ui)
  const other = page.kind === 'other'
  const metal = page.metal
  const fav = page.kind === 'fav'
  const here: LinkParts = fav ? { fav: true } : other ? { other: true } : metal ? { metal } : {}

  if (selection?.kind === 'custom') {
    return { ...out, recipeId: selection.id, rules: [...selection.rules], ...here }
  }
  const recipe = goalOfAddress(dataset, page, selection)
  if (recipe) {
    // say where it is browsed only when that is not the recipe's own page
    const ownPage = !fav && (other ? !recipe.metal : recipe.metal === metal)
    return { ...out, recipeId: recipe.id, ...(ownPage ? {} : here) }
  }
  const kept = selection?.kind === 'family' ? selection.key : undefined
  return { ...out, ...here, ...(kept && !other && !fav ? { item: kept } : {}) }
}
