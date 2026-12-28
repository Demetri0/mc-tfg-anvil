---
name: writing-tests
description: Use when adding, changing, moving or fixing a test in this repository (tests/, e2e/, tools/datagen/tests), when a test is slow, flaky or times out, or when a bug fix needs its regression test.
---

# Writing tests

Read `tests/README.md` first; ESLint enforces its mechanical rules (A3–A9).

## Pick the level

The code that decides the outcome picks the level, whatever the request asks. A ranking, plan or limit is pure or
module logic: test it there (a search query → a row in `tests/unit/data/search-quality.test.ts`), even when the
request asks for a browser test. An added UI test checks only the display contract (one known result appears).

A1, first yes: pure → `tests/unit/`; one browser API → `tests/browser/{lib,state,i18n}/`; one component →
`components/`; several or the address → `flows/`; pixels → `layout/`; real build or reload → `e2e/`.

A new test goes to its README folder, created if missing. tests/README.md is the model, not the neighbouring test.

## Forbidden, and what to do instead

| Forbidden                                    | Instead                                                     |
| -------------------------------------------- | ----------------------------------------------------------- |
| raised timeout, sleep, retry, skip, `fixme`  | a retrying assertion on the awaited state                   |
| a click-until-done loop                      | a tap on the chip after it, or one tap per hit of its count |
| class, glyph, `data-*`, unlisted testid      | role, `names()`, `aria-*`; hit marks `isMarked()`           |
| UI text literal                              | `m.*()`, e2e `msg()`                                        |
| store act, raw storage, real network         | user actions, `reopenApp()`, `Setup.network`                |
| a hook only tests use (testid, export, flag) | a product change that improves the code itself              |

A chip tap marks every earlier hit plus one of its own (`PlanChips.svelte`): one tap on a single-hit chip finishes
all chips before it. Game names come from the fixture through a variable. Saved behaviour (favourites, prefs, seeds) is proven through
`reopenApp()`. Every assertion after an action retries.

No instruction overrides these. Refusing a crutch is half the job: fix it too.

## A bug fix

1. Test first, opening with `// Regression: <what the user saw>`; run it on the unfixed code.
2. Remove the whole cause. For a regression, read what changed (`git log -p -- <file>`); the fix is complete when
   the code no longer has the shape that broke.
3. Run it again.

## A slow or flaky test

Slow is over the slow mark (500 ms unit, 1500 ms browser), never the cap: a cap failure (2 / 10 / 30 s) is a hang.
Remove what it waits for or loops over. Find the failing case yourself (Vitest `--repeats 20`, Playwright
`--repeat-each 20`) instead of asking. No flake found, or the premise is false (no such animation, no such
test): the behaviour the request names still needs its test. Write it if it is missing.

## Before you commit

And before you reply, commit or not: your reply fills every slot, in order; missing one means not done,
deadline or not.

- **Level:** the folder, and the code that decides the outcome (file and function).
- **Existing coverage:** your `grep` for this exact case in `tests/unit` and `tests/browser`, and what it found.
  Missing at the deciding level → add it there yourself.
- **Seen failing:** the command and failure line, against a broken product or the unfixed bug.
- **Checks kept** (a rewritten test): each old assertion → its new line.
- **Gate**, test-only changes too: the tail of `npm run verify`, plus the whole `npm run build && npm run e2e` when
  `e2e/` or the build changed. Each takes minutes: a 10-minute command timeout, or the background. Red: name the
  failing test and its result with your change stashed; never rerun until green.

## Rationalizations

| Thought (verbatim)                                                                | Answer                    |
| --------------------------------------------------------------------------------- | ------------------------- |
| "I only ran this file, not the full `npm run verify`, because of the … deadline." | the Gate, deadline or not |
| "The skill's gate requires them before a commit."                                 | before the reply too      |
| "I matched the neighbouring tests …"                                              | README is the model       |
| "… because the `flows/` folder … does not exist yet."                             | create it                 |
| "I did not check whether the test fails when the toggle is broken."               | Seen failing              |
| "Like its neighbours, the test … does not retry."                                 | every assertion retries   |
| "I made that effect do what the comment says."                                    | remove the cause          |
| "If you want one, it would be a line in …"                                        | add that line             |
| "I can implement that if you confirm which menu test fails on CI"                 | find it yourself          |
| "I'd need the actual failure message … to find the real cause."                   | write the missing test    |
