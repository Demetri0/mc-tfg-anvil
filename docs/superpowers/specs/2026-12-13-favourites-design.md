# Favourite recipes — design

**Status:** proposed (2026-12-13). Idea 2 in `docs/ideas.md`.

## Intent

The player forges the same handful of things again and again (plates, double ingots, a tool head).
A favourite gets them back to that chain in one tap, from wherever they are.

## Decided by the owner

- A favourite is **one concrete goal**: a recipe or a weld id (e.g. the bronze pickaxe head), not an item in
  any metal.
- Opening a favourite opens **its chain**, exactly as picking it anywhere else does today
  (`#/r/<id>?seed=…`, quantity 1, default route).
- Benefits, all four accepted:
  1. **Empty search shows favourites.** Focusing the search (Ctrl+K or a tap) with nothing typed lists the
     favourites under the field; Enter or a tap opens one. Arrow keys work as in results.
  2. **Favourites first in results.** When a typed query matches a favourite, that result comes first and
     carries a ★.
  3. **A "★ Favourites" page** in the metal list, beside "Other": every favourite, all metals.
  4. **A star in the chain card header** toggles the goal. Favourites are marked with a ★ in the picker lists.
- **On a metal page, a "Favourites" category on top** lists that metal's favourites (the same metal-by-input
  rule the page already uses); the regular groups follow unchanged. The Other page does the same for its
  favourites.

## My calls (correct any)

- **Global, not per seed.** Recipes do not depend on the world. Shared between tabs like the seed library.
- **Order:** most recently starred first, everywhere.
- **Storage:** `StoredState.favourites: string[]` of goal ids, `version: 2`, `migrate()` upgrades a version 1
  document with `favourites: []` (rule 7, with a test). The "newer document" guard moves to `> 2`.
- **Ids missing from the current dataset** (another pack version) are kept in storage but not shown.
- **The toggle lives only in the card header** (a 44 px star button, `aria-pressed`, a name like
  "Add to favourites"). Lists only show the ★ marker: a second tap target in every row would crowd 360 px.
- **Favourites page address:** `#/fav?seed=…`, like `#/other`.
- **Empty states:** the page and the empty search say how to add one ("Tap ☆ on a chain card"); the
  empty-search panel only opens when there is at least one favourite, so first-time users see nothing new.
- **Sticky compact card:** no star.

## Approaches considered

- **Store goal ids in the versioned document** (chosen): one source of truth, migrates cleanly, syncs
  across tabs through the existing `storage` listener.
- A separate localStorage key: no migration, but a second document to keep consistent and sync; the
  project already has one versioned document for exactly this.
- Favourite families (item in any metal): rejected by the owner.

## Non-goals

Remembered quantity or route per favourite; manual reordering; export/import; "recent" history.

## Left to the builder

Component split, exact message keys and wording (en + ru), how search ranking puts favourites first.
