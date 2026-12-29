# Mistake recovery ("it went wrong here" and "lost count") — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the player, with no prior taps, points at the hit where it went wrong and gets a new plan at once (idea
3), or copies the game's green arrow into an editor when they lost count (idea 6); done chips get a readable look.

**Architecture:** spec section 4 (a stack of corrections per forging step, marks optional), 6 (`core/recovery.ts`,
`PAD`, `pressOutcome`, FATAL rebuilt on it), 7 (`data/view/recovery.ts`), 8 (ChainCard owns `recovery` and one
open panel; `FixPanel`, `WorkEditor`; the compact jump).

**Tech Stack:** Svelte 5 runes, TypeScript strict, Paraglide, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-mistake-recovery-design.md` (binding). Approved prototype:
`/tmp/claude-1000/s/870622628775/scratchpad/recovery-proto/index.html` (behaviour and look; its solver is a stand-in).

## Global Constraints

- The owner decisions in spec section 3 are binding, including the reversal of the 2026-12-08 chip-tap decision,
  the pad order `−3 −6 | +2 +7` over `−9 −15 | +13 +16`, no R4, nothing in the address or storage.
- AGENTS.md rules 1–11: every text from `m.*()` in en and ru; 360 px with no overflow, targets ≥ 44×44 px;
  layers per `eslint.arch.js` with no suppression; core stays pure.
- Every replanned plan a test shows passes `gameVerdict` (`tests/fixtures/game-rules.ts`).
- Tests per `tests/README.md` and the `writing-tests` skill; unit cap 2 s, browser 10 s; never raise a cap.
- Ships as one release, 0.11.0, after all three tasks (ruling: the owner wants to try the whole feature).

## Review Focus

1. A correction on a chip that is already done (truncating `known`), and a second correction on the new plan.
2. A destroying press: the alert, Undo back to the previous plan, Start over.
3. ×N quantity: Next piece starts the next one from the base plan; the marks of the finished piece do not leak.
4. Welds and custom recipes: welds have no panel; a custom recipe replans with its own rules.
5. The phone: the panel and the editor at 360 px, the compact jump scrolls to the forging and opens its panel.

---

### Task 1 (spec R1): the chip look

- [ ] Done, off-plan and next looks in PlanChips as spec 5/G5 and the prototype (no opacity; contrast ≥ 4.5:1 for
  text in both themes, a layout test measures it), on today's behaviour.
- [ ] `npm run verify`; the controller runs `npm run visual` and reviews the new baselines.

### Task 2 (spec R2): "it went wrong here"

- [ ] The tests of spec 10 for R2 first (unit core and view tables, N1–N4, `gameVerdict` replans, components,
  the rewritten mark flows, the new flow, layout, e2e), seen failing.
- [ ] Implement spec 6, 7, 8 for R2 and the docs of spec 13.
- [ ] `npm run verify`, `npm run build && npx playwright test`.

### Task 3 (spec R3): "lost count"

- [ ] The R3 tests of spec 10 first, seen failing.
- [ ] Implement R3 (WorkEditor with the number shown, `⟲`, the entries at rest and in the panel).
- [ ] `npm run verify`, `npm run build && npx playwright test`; the controller runs `npm run visual`.
