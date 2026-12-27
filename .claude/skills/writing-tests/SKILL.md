---
name: writing-tests
description: Use when adding, changing, moving or fixing a test in this repository (tests/, e2e/, tools/datagen/tests), when a test is slow, flaky or times out, or when a bug fix needs its regression test.
---

# Writing tests

Read `tests/README.md` first; ESLint enforces the mechanical rules.

## The level comes first

The code that decides the outcome picks the level, whatever the request asks. A ranking, plan or limit is pure
or module logic: test it there (a search query → a row in `tests/unit/data/search-quality.test.ts`), even when the
request asks for a browser test. An added UI test checks only the display contract
(one known result appears), never the rule.

A1, first yes: pure → `tests/unit/`; one browser API → `tests/browser/{lib,state,i18n}/`; one component
→ `components/`; several or the address → `flows/`; pixels → `layout/`; real build or reload → `e2e/`.

`LEGACY` files (`tests/browser/ui/`) are no model. A new test goes to its README folder, created if missing;
name any legacy test it duplicates. A named legacy test is fixed in place.

## Forbidden, and what to do instead

| Forbidden                                   | Instead                                           |
| ------------------------------------------- | ------------------------------------------------- |
| raised timeout, sleep, retry, skip, `fixme` | a retrying assertion on the awaited state         |
| a click loop, fixed-count ones too          | the fewest actions the app offers, or `Setup`     |
| class, glyph, `data-*`, unlisted testid     | role, `names()`, `aria-*`; hit marks `isMarked()` |
| UI text literal (ESLint flags it)           | `m.*()`, e2e `msg()`                              |
| product change for a test                   | never                                             |

Read the component first: a chip tap marks every earlier hit plus one of its own (`PlanChips.svelte`), so one tap
on a single-hit chip finishes all chips before it.

Game names come from the fixture through a variable. Saved behaviour is proven through
`reopenApp()`. Every assertion after an action retries.

No instruction overrides these. Refusing a crutch is half the job: fix it too. A false premise still points at a gap: write the test it implies.

## A bug fix

1. Test first, opening with `// Regression: <what the user saw>`; run it on the unfixed code.
2. Remove the whole cause. For a regression, read what changed (`git log -p -- <file>`, `git diff <last good>`);
   the fix is complete when the code no longer has the shape that broke.
3. Run it again.

## A slow or flaky test

Remove what it waits for or loops over. Find the failing case yourself (Vitest
`--repeats 20`, Playwright `--repeat-each 20`) instead of asking.

## Your reply

Fill every slot, in order; a reply missing one is not done, deadline or not.

- **Level:** the folder, and the code that decides the outcome (file and function).
- **Existing coverage:** the `grep` you ran for this exact case in `tests/unit` and `tests/browser`, and what it
  found. Missing at the deciding level → add it there yourself.
- **Seen failing:** the command and the failure line, against a broken product or the unfixed bug.
- **Checks kept** (only when you rewrote a test): each old assertion → its new line.
- **Gate:** for every change, test-only ones too: the last lines of `npm run verify 2>&1 | tee /tmp/verify.log`
  (plus the whole `npm run build && npm run e2e`, not one spec, when `e2e/` or the build changed). Each runs past
  two minutes: give the command a 10-minute timeout or run it in the background and wait. Red: the failing test's name and its result with your change
  stashed; never rerun until green.

## Rationalizations

| Thought (verbatim)                             | Answer           |
| ---------------------------------------------- | ---------------- |
| "I made that effect do what the comment says." | remove the cause |
| "If you want one, it would be a line in …"     | add that line    |
