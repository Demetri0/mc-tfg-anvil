# Architecture Phase 0: guards with the frozen baseline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** from this commit on nothing new breaks the target architecture; every existing break (128) is listed and
can only shrink.

**Architecture:** a local ESLint plugin (`eslint.arch.js`) with one rule per invariant, ESLint's built-in
suppressions file for today's breaks, a DOM-free `tsconfig.core.json`, and three tooling tests that test the guards
themselves and freeze the baseline. No change under `src/`.

**Tech Stack:** ESLint 10 flat config, eslint-plugin-svelte, typescript-eslint, `@eslint-community/eslint-plugin-eslint-comments`, TypeScript compiler API, Vitest unit project.

**Spec:** `docs/superpowers/specs/2026-12-29-target-architecture.md` — sections 2.10 (allowed edges), 4 (guarantees:
4.1 table, 4.2 files, 4.3 ratchet, 4.4 CI, 4.5 skill and AGENTS text), 5.1 (baseline by rule and file), 5.2
(this phase) and Appendix A (`eslint.arch.js`, authoritative and measured). Reference copies of the measured config
and the probe table: `docs/superpowers/specs/2026-12-29-target-architecture/*.reference.*.txt`.

## Global Constraints

- No file under `src/` changes. `npm run verify` stays green with exactly 128 suppressed findings, per rule and per
  file as in spec 5.1.
- `eslint.arch.js` is Appendix A verbatim (fix only what fails to run, and record each change in the report).
- Tooling tests follow `tests/README.md` and the `writing-tests` skill: unit project, ESLint loaded once in
  `beforeAll` (as `test-policy.test.ts`), no raised cap, no sleep or retry; `.svelte`/`.svelte.ts` probes use the
  path of an existing file.
- Code, comments and docs in English.

## Review Focus

1. Every evasion the spec review found is a failing snippet in `arch-policy.test.ts` (spec 5.2 lists them).
2. `architecture.test.ts` records file-to-file edges marked type/value, and a new value edge fails even when lint is
   silenced (G1b).
3. `suppressions.test.ts` fails when a count grows, a new file or rule appears, or `--suppress-all` is used (4.3).
4. A scratch run with one added violation (for example a value import of `solve` in a component) fails lint.

---

### Task 1: The lint guards and the frozen baseline

**Files:** Create `eslint.arch.js`, `tsconfig.core.json`, `tsconfig.core.env.d.ts`, `eslint-suppressions.json`;
modify `eslint.config.js` (wire `...arch` before `...tests`), `.prettierignore`, `package.json` (`check` appends
`&& tsc -p tsconfig.core.json`; devDependency `@eslint-community/eslint-plugin-eslint-comments`).

- [ ] Wire the plugin and the comment ban as spec 4.1/4.2 say; run `npx eslint src` and see 128 findings with the
  per-rule split of spec 5.1.
- [ ] Generate the suppressions with the command in spec 4.3 step 1; `npm run lint` is green.
- [ ] `tsc -p tsconfig.core.json` is green.

### Task 2: The guards' own tests

**Files:** Create `tests/unit/tooling/arch-policy.test.ts`, `tests/unit/tooling/architecture.test.ts`,
`tests/unit/tooling/suppressions.test.ts`, `tests/unit/tooling/arch-baseline.ts`.

- [ ] `arch-policy.test.ts`: one bad and one good snippet per guard of spec 4.1, starting from the probe table,
  plus every evasion listed in spec 5.2 "Tests".
- [ ] `architecture.test.ts`: G1b (with its type/value fixture case), G2, the `index.html` theme key, G13b, G15
  (tolerates a missing `data/view/`), G16.
- [ ] `suppressions.test.ts` and `arch-baseline.ts` per spec 4.3 (counts with M/F id and removing phase, the 42
  `KNOWN_EDGES`).
- [ ] Seen failing: for each test file, break the guard (or add a violation) on a scratch copy and record the
  failure line.

### Task 3: The agent-facing layer

**Files:** Rewrite `.claude/skills/app-architecture/SKILL.md`; modify `AGENTS.md` (rule 11, module map).

- [ ] Write both exactly as spec 4.5 says; each not-yet-built target is marked "from P<n>".
- [ ] `npm run verify`, then `npm run build && npm run e2e`; commit.
