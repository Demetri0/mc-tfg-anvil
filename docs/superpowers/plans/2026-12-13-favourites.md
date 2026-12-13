# Favourite Recipes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Star concrete goals (recipe or weld ids) and reach their chains in one tap from the empty search, the
search results, a Favourites page and a Favourites category on every metal page.

**Architecture:** Favourites are an ordered list of goal ids in the versioned localStorage document (version 2).
Pure helpers in `src/lib/data` turn ids into goals, picker entries and search results; components read them
from `AppState`. The Favourites page is a third kind of browse page beside metals and Other
(`ui.group === 'fav'`, address `#/fav`).

**Tech Stack:** Svelte 5 runes, TypeScript strict, Paraglide, Vitest (unit + browser), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-13-favourites-design.md`

## Global Constraints

- A favourite is one goal id (`Recipe.id` or `Weld.id`); opening one opens its chain at quantity 1, default route.
- Order everywhere: most recently starred first. Starring an already starred goal never duplicates it.
- Global for all seeds; shared between tabs like the seed library.
- Ids the current dataset lacks stay stored and are never shown.
- `StoredState.version` becomes `2`; `migrate()` accepts version 1 and 2; a version > 2 document is "newer" and never touched (AGENTS rule 7).
- The only toggle is a star button in the chain card header (44×44 px, `aria-pressed`); lists show a ★ marker only. No star in the compact sticky card.
- AGENTS rules 1, 8, 9: every string from `m.*()` in en and ru, code in English, no horizontal overflow at 360 px.
- Message keys and copy (exact):

  | key | en | ru |
  |---|---|---|
  | `fav_add` | Add to favourites | Добавить в избранное |
  | `fav_remove` | Remove from favourites | Убрать из избранного |
  | `fav_title` | Favourites | Избранное |
  | `fav_empty` | Nothing here yet. Tap ☆ on a chain card to add it. | Пока пусто. Нажмите ☆ в карточке цепочки, чтобы добавить. |
  | `fav_marker` | Favourite | В избранном |

## Review Focus

- A favourite whose id is missing from the dataset (other pack version): never rendered, never crashes, still stored.
- A family favourite on the Favourites page in a metal other than the last browsed one opens **that** metal's recipe, not the browsed metal's.
- Another tab stars a goal: this tab's lists update, its open card and page stay put.
- 360 px card header with a long Russian name, the stepper and the star: no horizontal overflow.
- Empty search panel with no favourites: nothing opens (first-time users see no change).

---

### Task 1: Storage version 2 and the favourites state

**Files:**
- Modify: `src/lib/state/storage.ts`, `src/lib/state/app-state.svelte.ts`
- Test: `tests/browser/state/storage.test.ts`, `tests/browser/state/seeds.test.ts`

**Interfaces:**
- Produces: `StoredState { version: 2; …; favourites: string[] }`; `emptyState()` has `favourites: []`;
  `AppState.favourites: readonly string[]`, `AppState.isFavourite(id: string): boolean`,
  `AppState.toggleFavourite(id: string): void` (adds at the front or removes, then saves).

- [ ] **Step 1: Failing tests**
  - `migrate({version:1, seeds:[s], activeSeedId:s.id, ui:{metal:'copper'}})` → `{version:2, seeds:[s], activeSeedId:s.id, ui:{metal:'copper'}, favourites:[]}`.
  - `migrate({version:2, …, favourites:['a','b',3,'a']})` keeps `['a','b']` (strings only, first occurrence).
  - A stored `{version:3, …}` loads as newer: `persistent:false, newer:true`, the document untouched.
  - Loading a version 1 document does not back it up as lossy.
  - `toggleFavourite('x'); toggleFavourite('y')` → `favourites` is `['y','x']`; again `toggleFavourite('x')` → `['y']`; the stored document has the same list.
  - A `storage` event carrying another tab's `favourites:['z']` updates `favourites` and keeps this tab's `ui`.
- [ ] **Step 2: Run** `npx vitest run --project browser tests/browser/state` — the new tests FAIL.
- [ ] **Step 3: Implement.** `migrate` upgrades 1 → 2; `isNewer` becomes `version > 2`; `lossy` ignores the added field. The existing `storage` listener already takes everything but `ui` from the other tab: keep it so.
- [ ] **Step 4: Run** the same command plus `npm run check` — PASS.
- [ ] **Step 5: Commit** `feat(state): favourites in the stored document (version 2)`.

### Task 2: Pure favourites helpers and search ranking

**Files:**
- Modify: `src/lib/data/select.ts`, `src/lib/data/entries.ts`
- Test: `tests/unit/data/select.test.ts`, `tests/unit/data/entries.test.ts`

**Interfaces:**
- Produces:
  - `favouriteGoals(d: Dataset, ids: readonly string[]): Goal[]` — the ids the dataset has, in the given order.
  - `selOf(goal: Goal): string` — `family:<key>` when the goal has a family, else `recipe:<id>` (the selection `applyLink` already uses; reuse it there).
  - `favouriteEntries(d: Dataset, locale: Locale, ids: readonly string[]): Entry[]` — one entry per favourite goal; `title`/`alt` from the goal's **output** name (it carries the metal), `sel = selOf(goal)`, `group = goal.group`.
  - `favouriteResults(entries: readonly SearchEntry[], ids: readonly string[]): SearchResult[]` — for each id in order, the entry whose options contain that goal, with that option.
  - `searchResults(entries, query, browsedMetal, favourites: readonly string[] = [])` — an entry with a matching favourite option uses that option and sorts before every non-favourite; among favourites the existing order applies.

- [ ] **Step 1: Failing tests** against the minimal dataset in `tests/fixtures/datasets.ts`: unknown id skipped and order kept; `selOf` for a family and a standalone recipe; `favouriteEntries` title is the output name; `favouriteResults` picks the starred metal's option; a starred low-score match ranks above a better non-starred match and its option is the starred one.
- [ ] **Step 2: Run** `npx vitest run --project unit tests/unit/data` — FAIL.
- [ ] **Step 3: Implement**; replace the inline `r.family ? … : …` in `src/lib/state/links.ts` with `selOf`.
- [ ] **Step 4: Run** the same plus `npm run test:unit` — PASS.
- [ ] **Step 5: Commit** `feat(data): favourites helpers and favourites first in search`.

### Task 3: Star in the chain card header

**Files:**
- Modify: `src/lib/components/ChainCard.svelte`, `messages/en.json`, `messages/ru.json`
- Test: `tests/browser/ui/chain.test.ts`

**Interfaces:** Consumes `AppState.isFavourite/toggleFavourite` (Task 1).

- [ ] **Step 1: Failing tests:** the header has a button named "Add to favourites", `aria-pressed="false"`; a click makes it "Remove from favourites", `aria-pressed="true"`, and puts the goal id first in `appState.favourites`; a second click removes it. Works for a weld goal too. Its box is at least 44×44.
- [ ] **Step 2: Run** `npx vitest run --project browser tests/browser/ui/chain.test.ts` — FAIL.
- [ ] **Step 3: Implement:** ☆/★ button after the stepper, accent colour when on; the header may wrap at 360 px, never overflow. Add all five message keys from Global Constraints now (later tasks use them).
- [ ] **Step 4: Run** the same, `npm run i18n:check`, `npm run check` — PASS.
- [ ] **Step 5: Commit** `feat(ui): star a goal from its chain card`.

### Task 4: Favourites page and the Favourites category

**Files:**
- Modify: `src/lib/share.ts`, `src/lib/state/links.ts`, `src/lib/components/MetalNav.svelte`, `src/lib/components/RecipePicker.svelte`, `src/lib/components/SearchBox.svelte` (only its `here`)
- Test: `tests/unit/lib/share.test.ts`, `tests/browser/ui/links.test.ts`, `tests/browser/ui/metal-nav.test.ts`, `tests/browser/ui/picker.test.ts`

**Interfaces:**
- `Link.fav?: boolean`. Addresses: `#/fav?seed=…` is the page; a goal opened there is `#/r/<id>?seed=…&at=fav`.
- `ui.group === 'fav'` marks the page; `ui.metal` keeps the opened goal's metal so `resolveSelection` finds it.

- [ ] **Step 1: Failing tests**
  - share: `buildHash({fav:true, seed:'1'})` = `#/fav?seed=1`; `parseHash` round-trips it and `#/r/x?seed=1&at=fav`.
  - links: `applyLink` with `{fav:true}` sets `group:'fav'`; with `{recipeId, fav:true}` selects the goal with its own metal and `group:'fav'`; `linkOf` gives back both addresses.
  - metal nav: a "Favourites" item with the count of shown favourites, before "Other"; it is `aria-current` on the page; choosing it sets `group:'fav'`.
  - picker, Favourites page: lists `favouriteEntries` in order in one grid; empty shows `fav_empty`; clicking a family favourite of metal B while `ui.metal` is A opens metal B's recipe and stays on the page.
  - picker, metal page: with two favourites, one of this metal, a first category headed "Favourites" holds only that one; the regular groups below are unchanged; the Other page shows a Favourites category for favourites without a metal; no favourites → no category.
  - every starred item in any picker list shows a ★ marker with the accessible name "Favourite".
- [ ] **Step 2: Run** `npx vitest run tests/unit/lib/share.test.ts` and `npx vitest run --project browser tests/browser/ui` — FAIL.
- [ ] **Step 3: Implement.** On the page, picking sets `{ selected: selOf(g), ...browsePlace(g), group: 'fav' }`. The search's browsed metal is `undefined` on the page, as on Other. The page title is `fav_title`.
- [ ] **Step 4: Run** the same, `npm run check` — PASS.
- [ ] **Step 5: Commit** `feat(ui): a Favourites page and a Favourites category on every page`.

### Task 5: Favourites in the search

**Files:**
- Modify: `src/lib/components/SearchBox.svelte`
- Test: `tests/browser/ui/search-box.test.ts`

**Interfaces:** Consumes `favouriteResults` and `searchResults(…, favourites)` (Task 2).

- [ ] **Step 1: Failing tests**
  - focusing the empty field with two favourites opens the panel headed `fav_title` listing them in order; ArrowDown + Enter opens the second one's chain and closes the panel.
  - with no favourites focusing the field opens nothing.
  - Escape, the backdrop and focus leaving the search bar close it; typing switches to normal results.
  - typing a query that matches a favourite shows it first with the ★ marker.
- [ ] **Step 2: Run** `npx vitest run --project browser tests/browser/ui/search-box.test.ts` — FAIL.
- [ ] **Step 3: Implement** with the existing listbox, options and keyboard handling; the empty panel is the same list fed by `favouriteResults`.
- [ ] **Step 4: Run** the same — PASS.
- [ ] **Step 5: Commit** `feat(ui): favourites in the empty search and first in results`.

### Task 6: Docs and the end-to-end flow

**Files:**
- Modify: `AGENTS.md` (address list, behaviour section), `docs/ideas.md` (idea 2 built), `e2e/flow.spec.ts`

- [ ] **Step 1: Write the e2e test** `favourites`: open a chain, star it, reload, focus the search, the favourite is listed, open it from there; the Favourites page lists it; no horizontal overflow at the phone size with the card open.
- [ ] **Step 2: Run** `npm run build && npx playwright test -g favourites` — PASS on all three projects.
- [ ] **Step 3: Update the docs**, then `npm run verify` — PASS.
- [ ] **Step 4: Commit** `docs: favourites; e2e flow`.
