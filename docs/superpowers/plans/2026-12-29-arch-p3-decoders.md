# Architecture Phase 3: page and selection decoders, `Nav` read side — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the stored page and selection strings are decoded in one module (`data/select.ts`), and components read
decoded values through `nav`; 38 suppressions go.

**Architecture:** spec 5.5. Types and functions are specified in spec 2.2.1 (`Page`, `PageRequest`, `Selection`,
`StoredPlace`, `pageOf`, `parseSelection`, `selectionOf`, `selKey`, `homePage`, `placePatch`, `goalOfAddress`,
`cardState`, `goalKey`), the `Nav` read side in 2.4 (`page`, `selection`, `card`, `customDraft`, `Stores.nav`), the
browsed-metal rule in 2.3 (metal pages only), and the custom name in 2.5 (`stepName`). Moves F6, M16, M5 and the
`no-ui-as-game-name` pair (spec section 3).

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` (5.5, 2.2.1, 2.3, 2.4, 2.5, section 3, 4.3).

## Global Constraints

- No user-visible change (the browsed-metal preference stays on metal pages only; C3: a goal opened on Favourites
  keeps its own metal). Writes still go through `appState.setUi`; `selOf`/`browsePlace` stay until P5.
- `links.test.ts` passes unchanged (it is the address contract). Exactly the 38 suppressions spec 5.1 assigns to P3
  go, FROZEN equal to the suppressions; no count rises.
- Tests per `tests/README.md`: the decision tables are unit tests in `select.test.ts` and `nav.test.ts`; the flow
  `metal-pages.test.ts` stays the end-to-end check.

## Review Focus

1. Every reader that decoded `ui.group`/`ui.selected` before now reads `nav.*` or a `select.ts` decoder; the
   disagreeing readers (F6) give one answer.
2. A favourite of another metal opens that metal's item and stays on Favourites (C3).
3. The custom recipe's title and step name come from `m.*()` through `stepName`, never as a `LocalizedName`.

---

### Task 1: The decoders in `select.ts`

- [ ] Unit tables in `select.test.ts` exactly as spec 5.5 "Tests" lists, seen failing.
- [ ] Implement spec 2.2.1; remove `resolveSelection`/`elsewhere`; `entries.ts` encodes through `selKey`; `links.ts`
  decodes and encodes through `parseSelection`/`selKey`.

### Task 2: `nav` read side and the readers

- [ ] Unit `nav.test.ts` (read side, a fake `LoadedData`), seen failing.
- [ ] `state/nav.svelte.ts` and `Stores.nav`; MetalNav, RecipePicker, SearchBox and Calculator read `nav.*`.

### Task 3: The custom name

- [ ] `customView` loses its name parameter, the custom step's `name` is `null`, rendered through `i18n` `stepName`
  (ForgeStep, ChainCard, WeldStep, Calculator title).
- [ ] Prune the suppressions; `npm run verify`, `npm run build && npm run e2e`, `npm run visual` (no PNG changes).
