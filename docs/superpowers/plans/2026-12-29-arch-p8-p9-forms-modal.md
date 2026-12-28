# Architecture Phases 8 and 9: forms and policies; modal presence; the baseline reaches zero — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the last core imports leave components (P8, 5 suppressions); no component finds the modal or the menu
button through the DOM (P9, 4 suppressions); then `eslint-suppressions.json` is deleted and `KNOWN_EDGES` is
empty, and the tooling tests keep them so.

**Architecture:** spec 5.10 and 5.11. P8: `data/view/custom.ts` (`slotsOf`, `checkCustom`), `data/view/pack.ts`
(`packNote`), `SeedForm.svelte`, `AppState.checkSeed`, `AppState.seedByValue`, `registry.ts` `savedSourceId`,
`createDatasetState(saved)`; `Nav.goalById` moves to `custom.ts`. P9: `state/modal.svelte.ts`, `Stores.modal`,
one inert mechanism, Header's button handed to MenuDrawer as `opener`. Moves M4, F12, M10, M9, F15 (docs) (spec
section 3).

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` (5.10, 5.11, 2.4, section 3, 4.3).

## Global Constraints

- No user-visible change in either phase (seed form, custom recipe form, pack switch, menu and drawers behave as in
  0.10.6: focus moves in and returns to the opener, Tab stays inside, the page behind is inert, Ctrl+K is ignored
  while a modal is open).
- `StoredState` unchanged. Exactly 5 (P8) and 4 (P9) suppressions go; at the end there is no suppressions file, an
  empty `KNOWN_EDGES`, and `suppressions.test.ts` asserts both stay so; the skill drops every "until P<n>" note.
- Tests per `tests/README.md`, as spec 5.10 and 5.11 "Tests" list.

## Review Focus

1. Focus on touch screens: the phone e2e project opens and closes the menu and the metal drawer.
2. The seed form on Welcome and in the menu: the same validation, the same saved seed, one flow case each.
3. With the baseline gone, a new violation fails lint with no way to suppress it.

---

### Task 1 (P8): forms and policies

- [ ] Unit `custom.test.ts`, `pack.test.ts`, `registry.test.ts`; browser `app-state.test.ts`; component
  `SeedForm.test.ts` as spec 5.10 lists, seen failing.
- [ ] Implement spec 5.10; prune the 5 suppressions.

### Task 2 (P9): modal presence and the lock

- [ ] Flow cases as spec 5.11 lists (Ctrl+K ignored with the drawer and the menu open; focus returns; the page
  behind the drawer is inert), seen failing where they pin a change.
- [ ] Implement spec 5.11; prune the last 4; delete `eslint-suppressions.json`, empty `KNOWN_EDGES`, lock both in
  `suppressions.test.ts`; update the skill and AGENTS.md.
- [ ] `npm run verify`, `npm run build && npm run e2e`; the controller runs `npm run visual`.
