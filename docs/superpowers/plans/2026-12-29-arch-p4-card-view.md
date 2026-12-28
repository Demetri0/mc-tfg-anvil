# Architecture Phase 4: the card view and forging plans in data — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ChainCard and its leaves render views; nothing in them imports `core` or computes a domain value; 26
suppressions go.

**Architecture:** spec 5.6. Types and functions are specified in spec 2.2 (`chain-view.ts`: `cardView`, `CardView`,
`GoalVariant`, `StepView.anvil`), 2.2.2 / 2.3 (`data/view/card.ts`: `ForgingPlan`, `planChain` and its memo,
`WORK_LIMIT`, `MAX_QUANTITY`), 2.1 (`core/chain.ts` `MAX_QUANTITY`, `clampQuantity`), 2.5 (`metalNote` in
`data/view/names.ts`), 2.8 (ChainCard props and leaves). Moves F8/M18, M4, M5 (view), M7, F12, F16/M27 (spec
section 3).

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` (5.6, 2.1, 2.2, 2.3, 2.5, 2.8, section 3, 4.3).

## Global Constraints

- No user-visible change: the same targets, plans, chips, legends, materials, rulers and texts (visual: no PNG
  change). Calculator keeps its `openRecipe` as `onopen`; writes still go through `appState`.
- The solver (`core/solver.ts`) is not changed. `planChain`'s memo keys on what the plan depends on (dataset,
  seed, goal and its forgings, hit order), not on the quantity.
- Exactly the 26 suppressions spec 5.1 assigns to P4 go; FROZEN and the frozen value names follow; no count rises.
- Tests per `tests/README.md`, as spec 5.6 "Tests" lists; no ChainCard component test is added.

## Review Focus

1. A quantity change reuses the forging plans (memo) and the hit marks reset on quantity, via and hit order.
2. The step icons, the anvil and the metal note come from data, so ChainCard, ForgeStep, StepDetails, PlanChips,
   RuleList, WeldStep and the rulers import no `core` value.
3. `DatasetState.atlas` and `packVersion` follow a pack switch (Icon, Header).

---

### Task 1: `planChain` and the forging plans

- [ ] Unit `tests/unit/data/view/card.test.ts` as spec 5.6 lists (targets and plans against the fixtures and the
  game's verdict, `workAfter` equals `simulate`, `groups`, `legend`, rule verdicts, the memo, step icons), seen
  failing.
- [ ] `data/view/card.ts` per spec 2.2.2; `core/chain.ts` `MAX_QUANTITY`/`clampQuantity` (unit `chain.test.ts`),
  used by `share.ts`, `AppState.setChain` and the stepper.

### Task 2: `cardView` and the leaves

- [ ] Unit `chain-view.test.ts` (variant prices, `variantsByInput`, `custom`, `anvil`, materials) and
  `names.test.ts` (`metalNote`), seen failing.
- [ ] `cardView` in `chain-view.ts`; Calculator builds it and hands `onopen`; ChainCard and leaves take the props of
  spec 2.8; `DatasetState.atlas`/`packVersion` (browser `tests/browser/state/dataset.test.ts`); flow
  `hit-progress.test.ts` marks reset on quantity, via and hit order.
- [ ] Prune the suppressions; `npm run verify`, `npm run build && npm run e2e`; the controller runs `npm run visual`.
