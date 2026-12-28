# Architecture Phase 1: small owners — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the trivially misplaced pieces move (names facade, one tokeniser, locales, seed labels, leftovers), so later
phases start from a clean data layer; 16 suppressions go.

**Architecture:** as spec 5.3; the target modules are specified in 2.1 (`core/search.ts`), 2.3
(`data/view/names.ts`), 2.5 (`i18n/labels.ts`, `locale.ts`), 2.8 (`LocaleSwitch`), and the moves in section 3 (ids
F10/M12/M20, F13/M13/M24, F14/M25, F17/M28, M8).

**Tech Stack:** Svelte 5, TypeScript strict, Paraglide, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` (5.3 and the sections above; 4.3 for the
ratchet: `npx eslint src --prune-suppressions`, then the same entries leave `tests/unit/tooling/arch-baseline.ts`).

## Global Constraints

- AGENTS.md rules 1–11 and the `app-architecture` skill; tests per `tests/README.md` and the `writing-tests` skill.
- No user-visible change except B1 (spec 5.12: a punctuated query relaxes like a spaced one).
- Exactly the 16 suppressions spec 5.1 assigns to P1 are removed; no count rises anywhere.
- `search-eval` ranks must not regress; never run `search-eval:update` without the owner.

## Review Focus

1. "кирка,медь" and "кирка медь" give the same rows through relaxation (B1 regression test fails first).
2. `currentLocale()` returns a member of `LOCALES` when storage holds an unknown locale.
3. Nothing imports the deleted `state/seed-label.ts` or `HeatScale.svelte`.

---

### Task 1: One tokeniser (F10, M12, M20)

- [ ] Regression test in `tests/unit/data/search-quality.test.ts` (B1), seen failing.
- [ ] `core/search.ts` exports `normalize` and `words`; `entries.ts` uses them in all places spec section 3 lists.
- [ ] Prune the suppressions this removes; `search-eval` and `search-quality` green.

### Task 2: Locales (F13, M13, M24)

- [ ] Browser module test `tests/browser/i18n/locale.test.ts`, seen failing.
- [ ] `currentLocale()` checks against `LOCALES`; `LocaleSwitch` builds its options from `LOCALES`; AGENTS.md "Add a
  UI language" updated (spec 4.5).

### Task 3: Names facade, labels, leftovers (F14, M25, F17, M28, M8)

- [ ] `data/view/names.ts`; components' value imports of `schema.ts` switch to it.
- [ ] `seedLabel`/`currentSeedLabel` move to `i18n/labels.ts`; `state/seed-label.ts` and `HeatScale.svelte` deleted;
  the F17 leftovers removed; AGENTS.md module map updated.
- [ ] Prune; the remaining P1 entries are gone from both baseline files; `npm run verify`, `npm run build && npm run
  e2e`, `npm run visual` (no PNG changes).
