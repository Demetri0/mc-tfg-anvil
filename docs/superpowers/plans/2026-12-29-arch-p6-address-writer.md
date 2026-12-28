# Architecture Phase 6: the address writer and the shell — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App applies and writes the address without hidden flags, owns the tab title, and the router belongs to the
stores; 2 suppressions go.

**Architecture:** spec 5.8; the address writer and its guards are specified in spec 2.9, the router in 2.4/2.10
(`state/router.svelte.ts`, `createRouter()` in `Stores`). Moves F3 (rest), M5 (title), F15/M26 (router).

**Tech Stack:** Svelte 5 runes, TypeScript strict, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` (5.8, 2.4, 2.9, 2.10, 5.12 B4, section 3, 4.3).

## Global Constraints

- The only behaviour change is B4 (with an unknown-recipe notice the tab title is the app title). History stays:
  a bare address is rewritten in place; Back to an entry, another pick, Back returns to that entry; no rewrite on
  `#/welcome`, on a seedless `#/` or for an unknown recipe link; after the welcome screen's seed the first written
  address replaces rather than pushes.
- The write guards of spec 2.9 are kept exactly. `rewriteInPlace` and the synthetic `hashchange` go; one
  `hashchange` listener in App.
- The `one-address-writer` exception moves to `src/lib/state/router.svelte.ts`; the old router path's `LAYERS` row
  goes. Exactly the 2 suppressions spec 5.1 assigns to P6 go; FROZEN follows; no count rises.
- Tests per `tests/README.md`, as spec 5.8 "Tests" lists.

## Review Focus

1. Real Back/Forward in e2e after each kind of pick, a bare address, the welcome screen and an unknown link.
2. Exactly one `hashchange` reaction per navigation (no double apply, no lost apply).
3. The tab title in every state: a card, a metal page, Favourites, Other, the welcome screen, an unknown recipe.

---

### Task 1: the router in the stores

- [ ] Browser `tests/browser/state/router.test.ts` (`navigate('welcome')` pushes one entry, leaving it from the app
  goes back), seen failing.
- [ ] `state/router.svelte.ts` `createRouter()` in `Stores`; Welcome and MenuDrawer use `useStores().router`; the
  old `src/lib/router.svelte.ts` and its `LAYERS` row go.

### Task 2: the address writer and the title

- [ ] Flow `address-and-history.test.ts` cases and `tab-title.test.ts` (B4) as spec 5.8 lists, seen failing where
  they pin a change.
- [ ] App `apply()` writes the canonical address with `replaceState` after an `ok`; the writer effect pushes only
  when the hash differs; App owns `document.title`.
- [ ] Prune the suppressions; `npm run verify`, `npm run build && npm run e2e`; the controller runs `npm run visual`.
