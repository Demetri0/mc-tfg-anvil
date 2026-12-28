# Architecture Phase 7: picker, search and metal views; prefs, theme and recent in ViewState — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** RecipePicker, SearchBox and MetalNav render views; the shown preferences (Main/All metals, Favourites
grouping, theme, recent items) live in `ViewState` and are shared; 12 suppressions go.

**Architecture:** spec 5.9; the views are specified in spec 2.2.2 / 2.3 (`data/view/picker.ts`, `search.ts` with
`searchIndex` cached per frozen dataset and locale, `metals.ts`), `ViewState` in 2.4 (`metalsMain`, `favGrouped`,
`theme`, `recent`, `addRecent`, `dispose`), Nav's recent sink in 2.4. Moves M1, M2 (view), M3, M6, F11/M21, F12
(picker anvil, search metal note); M22's RecipePicker input choice (spec section 3).

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` (5.9, 2.2, 2.3, 2.4, 5.12 B5, B8, B9, B10, section 3, 4.3).

## Global Constraints

- Intended behaviour changes: B5 (Main/All in the drawer updates the sidebar at once), B8 (Recent updates while
  the search panel is open when another tab opens an item), B9 (after a custom recipe was opened, opening an item
  puts it in Recent), and B10 (Main/All metals, Favourites grouping, theme and the work bar's look follow other tabs
  live; hit order stays local to protect hit marks). Everything else stays: row order, search results and their
  order, the relaxed note, metal rows, list contents, the stored prefs keys and their values.
- `search-eval` ranks unchanged on every bundled version (never run `search-eval:update`).
- Nav's deferred recent writer is replaced by `ViewState.addRecent`; `deferredRecentWriter` is deleted.
- `select.ts`'s re-export of the `goals.ts` names goes once MetalNav and RecipePicker stop importing them.
- Exactly the 12 suppressions spec 5.1 assigns to P7 go; FROZEN and the frozen value names follow; no count rises.
- Tests per `tests/README.md`, as spec 5.9 "Tests" lists; component tests keep their display contracts.

## Review Focus

1. Row order in the picker, the metal menu and search equals 0.10.5 on both bundled datasets.
2. A pref changed in one place (drawer, Favourites switch, another tab's `storage` event) shows everywhere at once.
3. Recent: a goal card records, a custom card does not, a goal after a custom one does (B9); a bare-address reload
   records the restored goal.

---

### Task 1: `ViewState` and Nav's recent sink

- [ ] Browser `tests/browser/state/view.test.ts` and unit `nav.test.ts` cases as spec 5.9 lists, B9 seen failing.
- [ ] `ViewState` fields and `addRecent`; Nav's sink; Calculator's recent effect and MenuDrawer's theme copy go;
  GithubStars follows `view.theme`; tooling test that `index.html` reads `THEME_KEY`.

### Task 2: the three views

- [ ] Unit `picker.test.ts`, `search.test.ts`, `metals.test.ts` as spec 5.9 lists, seen failing.
- [ ] `data/view/picker.ts`, `search.ts`, `metals.ts`; RecipePicker, SearchBox and MetalNav render them and lose their
  data-root imports and pref copies; flow `view-settings.test.ts` (B5 seen failing) and `search-flow.test.ts` (B9).
- [ ] Prune the suppressions; `npm run verify`, `npm run build && npm run e2e`; the controller runs `npm run visual`.
