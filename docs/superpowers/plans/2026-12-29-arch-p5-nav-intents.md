# Architecture Phase 5: navigation intents and the goal-keyed chain — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** one writer of the place and the chain (`Nav`); Calculator writes no address; App resets nothing; 24
suppressions go (one fewer than spec 5.1 first said: Calculator's metal scan went in P4).

**Architecture:** spec 5.7; the `Nav` write side is specified in spec 2.4 (`commit`, the wrappers `openGoal`,
`openGoalById`, `openCustom`, `openPage`, `setQuantity`, `setVia`, `options`, `view`, `cardKey`, `unavailable`,
`showUnavailable`), `links.ts` in 2.6 (`applyLink(app, nav, link): Applied`, `linkOf(nav, seed)`), the recent writer
from 2.4's `createNav(app, data, recent)`. Moves F7, M14, M15, M17, M11, M2 (pick), M5 (`nav.view`).

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` (5.7, 2.4, 2.6, 5.12 B2, C3, section 3, 4.3).

## Global Constraints

- The only behaviour change is B2 (a custom recipe whose rules change gets the default options). Everything else
  stays: history entries (one per pick, Back/Forward), C3, the bare-address reload behaviour, the stored place.
- `StoredState` is unchanged (no version change). `rewriteInPlace` stays until P6, unchanged.
- `selOf` and `browsePlace` go; `select.ts`'s re-export of the `goals.ts` names stays until P7.
- Exactly the suppressions spec 5.1 assigns to P5 go (24 after P4's early removal); FROZEN and the frozen value
  names follow (a swap named by this section is allowed when an edge's name list does not grow); no count rises.
- Tests per `tests/README.md`, as spec 5.7 "Tests" lists.

## Review Focus

1. A pick is exactly one history entry and one save (no second entry from a second save).
2. Hit marks and options follow the goal: a metal switch within a family, a goal that leaves and comes back, a
   custom recipe whose rules change (B2).
3. Opening a favourite of another metal from Favourites stores that goal's metal and stays on Favourites (C3).
4. An unknown recipe link changes nothing (`Applied`), and the notice still shows.

---

### Task 1: the `Nav` write side

- [ ] Unit `nav.test.ts` (write side) and `links.test.ts` cases exactly as spec 5.7 lists, seen failing.
- [ ] Implement spec 2.4 and 2.6; `AppState` loses `chain`, `setChain`, `unavailable` and the reset in `setUi`.

### Task 2: the callers

- [ ] Flows `chain-card.test.ts`, `metal-pages.test.ts`, `address-and-history.test.ts` cases as spec 5.7 lists, seen
  failing where they pin a fix.
- [ ] App, Calculator, SearchBox, RecipePicker and MetalNav use the intents; App's `previousGoal` and `setChain` go.
- [ ] Prune the suppressions; `npm run verify`, `npm run build && npm run e2e`; the controller runs `npm run visual`.
