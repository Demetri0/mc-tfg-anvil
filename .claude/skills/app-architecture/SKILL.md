---
name: app-architecture
description: Use when adding or changing a feature, a component, app state, an address (link) parameter, a stored field or preference, the dataset schema, a dataset-derived cache or search in this repository, or when deciding where new logic belongs (core, data, state or a component).
---

# App architecture

AGENTS.md has the module map and rules 1-10. This skill holds the rules the code depends on that AGENTS.md does not
state. Known breaks and their target shapes are in `docs/superpowers/specs/2026-12-28-architecture-review.md`
(F1…F17). Do not copy a known break into new code: build the new part the target way.

## Who owns what

| Layer              | Owns                                                              | Never                                        |
| ------------------ | ----------------------------------------------------------------- | -------------------------------------------- |
| `core/`            | formulas, solver, chain planner, search scoring                   | dataset names, Svelte, DOM, `state/`         |
| `data/`            | dataset → views: selection, entries, `chainView`, prices, plans   | UI text (`m.*`), state, DOM                  |
| `share.ts`         | the address format (parse, build)                                 | reading or writing state                     |
| `state/links.ts`   | address ↔ state (`applyLink`, `linkOf`)                           | `history`, `location`                        |
| `state/`           | runtime state, the stored document, prefs that components show    | UI text                                      |
| `App.svelte`       | the only writer of `location.hash` / `history` for the calculator | domain logic                                 |
| routes, components | rendering a view, calling state operations                        | computing chains, prices, plans or the alert |

## Invariants

Each is one rule a change must keep, with the check that catches a break.

1. **Components render views; `data/` computes them.** A number shown on the card (cost, count, price, target,
   plan) comes from a pure function in `src/lib/data/` (usually a field of `ChainView`), unit-tested in
   `tests/unit/data/`. Check: the component imports nothing from `core/` and does not call `goalsOf`, `chainView`
   or `chainTo` itself.
2. **The address has one writer.** Components and routes change `AppState`; App writes the address. Check:
   `grep -rn "location.hash\s*=\|history\.\(push\|replace\)State" src/` lists only `App.svelte` and
   `router.svelte.ts` (and the known `Calculator.openRecipe`, F7).
3. **A link parameter is a full round trip.** It is parsed and built in `share.ts`, applied in `applyLink`, written
   back by `linkOf`; it is runtime state (like `n`, `via`), never `StoredState` or a pref the user chose. Check:
   unit tests in `tests/unit/lib/share.test.ts` (round trip, bad value ignored) and `tests/unit/state/links.test.ts`.
4. **Chain options belong to their goal.** `quantity`, `via` and any new per-goal option reset when the goal
   changes and are checked against the loaded dataset (`allowedVia`). Until F7 lands there are two reset points,
   `AppState.setUi` (assigns `chain`) and App's goal-change effect (calls `setChain`, which keeps fields the patch
   leaves out): a new option must be cleared by both. Check: a flow test that switches the goal, both by a pick and
   by a metal switch of the same family, and sees the default.
5. **A plan input joins the reset of the hit marks.** Anything that changes a forging plan (seed, goal, rules,
   quantity, `via`, hit order, a new one) must be in Calculator's `{#key}` or ChainCard's `progressKey`/effect.
   Check: a flow test in `hit-progress.test.ts` that the marks clear.
6. **The page and the selection are decoded in `data/select.ts` only.** `ui.group` is a page (`fav`, `other`,
   anything else is a metal page); `ui.selected` is `family:<key>`, `recipe:<id>` or `custom`, built with `selOf`.
   Check: no new `startsWith('recipe:')`, `slice(7)` or `ui.group ===` outside `select.ts`/`links.ts`.
7. **A shown preference lives in `ViewState`.** It is a `setting()` in `src/lib/state/view.svelte.ts` under its own
   `mc-tfg-anvil:*` key (`prefs.ts`), read through `useStores().view`, so every mounted instance follows it.
   Check: no `$state(pref.get())` in a component; a flow test where two places show one value.
8. **The stored document is shared by tabs.** Shared fields (seeds, favourites) change by id on the stored copy;
   tab fields (ui, active seed, chain, hit marks, the loaded pack) never come from another tab. A new field means a
   new `version`, a `migrate()` step and a test (rule 7). Check: `tests/browser/state/app-state.test.ts`.
9. **A loaded dataset is immutable and validated for what consumers assume.** A cache keyed by a dataset is a
   `WeakMap` with no revalidation. A new assumption about the data (uniqueness, a reference, a count) is a check in
   `DatasetSchema.superRefine`, not optional chaining in a renderer. Tests build a dataset fully before the first
   call. Check: `tests/unit/data/schema.test.ts` rejects the violating dataset.
10. **UI text stays out of `data/` and `state/`.** `LocalizedName` is for game names; a UI title is `m.*()` in the
    component. Check: `grep -rn paraglide src/lib/data src/lib/state` is empty (`seed-label.ts` is the known break,
    F14).
11. **One tokeniser for search.** Normalise and split words with the functions of `core/search.ts`, never a local
    regex. Check: `search-eval` and `search-quality` tests.

## Forbidden, and what to do instead

| Forbidden                                                       | Instead                                              |
| --------------------------------------------------------------- | ---------------------------------------------------- |
| a domain helper called from the template, a `chainView` per row | a field of `ChainView` computed in `chain-view.ts`   |
| a new `location.hash =` or `history.*` call outside App         | change `AppState`; App writes the address            |
| parsing `ui.selected` or `ui.group` in a component              | a decoder in `select.ts`                             |
| a link value saved into a pref or `StoredState`                 | runtime state that `linkOf` writes back              |
| a component-local copy of a pref                                | a `ViewState` setting                                |
| a test-only branch in a cache (length checks, a reset hook)     | a frozen dataset, built fully in the test            |
| `d.items[x]!` or `?.` for data the generator "always" provides  | a schema check that rejects the data                 |
| a second reset of the chain or the hit marks in a new effect    | the existing reset point, or a goal-keyed value (F7) |

## Before you reply

Name, for the change: the layer each new piece lives in; which invariants it touches and the check you ran or the
test you added for each; and any known break (F-number) it touches, without copying it.
