# Architecture Phase 2: frozen dataset and goal indexes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** one rule for every dataset cache before new caches arrive: a loaded dataset is deep-frozen, every index is
a `WeakMap` filled once in `data/goals.ts`, and tests build datasets fully before the first call.

**Architecture:** spec 5.4; the `goals.ts` contract is the row in spec 2.2 (`goalsOf`, `goalById`, `familyByKey`,
`metalByKey`, `graphOf`, `producerOfGoal`, `siblingsOf`, `favouriteGoals`); moves F9/M19, M22 (`goalInputs`) and the
data half of F8's lookups (spec section 3).

**Tech Stack:** TypeScript strict, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` (5.4, 2.2, section 3, 4.3).

## Global Constraints

- No user-visible change. No suppression count and no `KNOWN_EDGES` entry moves: `select.ts` re-exports the moved
  names until their last component importer goes (I6).
- Tests per `tests/README.md`; `schema.test.ts` builds invalid documents through a new `DatasetBuilder.json()`
  (unfrozen, unvalidated, for schema tests only); every other test builds a dataset fully before the first call.
- `DatasetState` keeps the dataset in `$state.raw`; no `$state(` holds a dataset.

## Review Focus

1. A production write to a loaded dataset throws (frozen) and no flow test hits one.
2. `goalsOf` has no length heuristic; replacing a goal after first use is impossible, not silently stale.
3. Every former linear scan in `data/` and `links.ts` (spec section 3, F8 data half) uses an index.

---

### Task 1: Frozen dataset

- [ ] Unit `schema.test.ts` "a loaded dataset is frozen", seen failing; `deepFreeze` in `validateDataset`;
  `DatasetBuilder.build()` returns `validateDataset(...)`; `DatasetBuilder.json()` for schema tests.
- [ ] Fix every test that mutates a dataset after building it (build fully first).

### Task 2: `data/goals.ts`

- [ ] Unit `goals.test.ts` (`goalById`, `metalByKey`, `familyByKey`), seen failing.
- [ ] Move the indexes from `select.ts` (no length heuristic), add `goalInputs` (M22) and the new lookups; callers in
  `data/` and `links.ts` use them; `select.ts` re-exports the moved names.
- [ ] `npm run verify`, `npm run build && npm run e2e`.
