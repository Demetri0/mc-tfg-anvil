/**
 * The address and the app state, both ways: `applyLink` puts a parsed address into the state, `linkOf` gives the
 * address of what the state shows. AppState and Nav apply changes; App.svelte keeps the two in sync.
 */
import { goalById } from '../data/goals'
import type { Dataset } from '../data/schema'
import type { PageRequest } from '../data/select'
import type { Link, LinkParts } from '../share'
import type { AppState } from './app-state.svelte'
import type { Nav, NavTarget } from './nav.svelte'

/** Use the address's seed (see AppState.openSeed); an address without one keeps the current seed. */
export function applyLinkSeed(app: AppState, link: Link): void {
  if (link.seed) app.openSeed(link.seed)
}

/**
 * Show what the address names. Parts it leaves out keep their current value, so a bare address opens where the
 * user stopped. 'unavailable' when it names a recipe the data does not have and it is not marked as custom.
 */
export type Applied = { kind: 'ok' } | { kind: 'unavailable'; recipeId: string }

export function applyLink(app: AppState, nav: Nav, link: Link, dataset: Dataset): Applied {
  const recipe = link.recipeId ? (goalById(dataset).get(link.recipeId) ?? null) : null
  if (link.recipeId && !recipe && !link.rules) {
    nav.showUnavailable(link.recipeId)
    return { kind: 'unavailable', recipeId: link.recipeId }
  }
  applyLinkSeed(app, link)
  const page: PageRequest | undefined = link.fav
    ? { kind: 'fav' }
    : link.other
      ? { kind: 'other' }
      : link.metal
        ? { kind: 'metal', metal: link.metal }
        : undefined
  const options = { quantity: link.quantity ?? 1, via: link.via ?? [] }
  const target: NavTarget = recipe
    ? { goal: recipe, page: page ?? 'home', ...options }
    : {
        page: page ?? 'keep',
        selection:
          link.recipeId && link.rules
            ? { kind: 'custom', id: link.recipeId, rules: link.rules }
            : page
              ? link.item
                ? { kind: 'family', key: link.item }
                : null
              : 'keep',
        ...options,
      }
  nav.commit(target)
  return { kind: 'ok' }
}

/** The address of what the state shows: the seed, the card's recipe or else the page, and where it is browsed. */
export function linkOf(nav: Nav, seed: string | undefined): LinkParts {
  const out: LinkParts = { ...(seed ? { seed } : {}), ...nav.options, via: [...nav.options.via] }
  const page = nav.page
  const selection = nav.selection
  const other = page.kind === 'other'
  const metal = page.metal
  const fav = page.kind === 'fav'
  const here: LinkParts = fav ? { fav: true } : other ? { other: true } : metal ? { metal } : {}

  if (selection?.kind === 'custom') {
    return { ...out, recipeId: selection.id, rules: [...selection.rules], ...here }
  }
  const recipe = nav.addressGoal
  if (recipe) {
    // say where it is browsed only when that is not the recipe's own page
    const ownPage = !fav && (other ? !recipe.metal : recipe.metal === metal)
    return { ...out, recipeId: recipe.id, ...(ownPage ? {} : here) }
  }
  const kept = selection?.kind === 'family' ? selection.key : undefined
  return { ...out, ...here, ...(kept && !other && !fav ? { item: kept } : {}) }
}
