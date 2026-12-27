# Test Reorganization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the test suite so every test sits at the right level, finds elements the way a user does, waits
only by retrying, never touches the real network, builds valid data, and is fast; write the rules down
(`tests/README.md`), enforce what a machine can (ESLint) and teach the rest (`.claude/skills/writing-tests`).

**Architecture:** Infrastructure first (network routing, isolation, dataset builder, query helpers, matchers, lint
rules scoped to the new folders), then the rules and the skill, then file-by-file migrations from
`tests/browser/ui/*` into `tests/browser/components/*`, `tests/browser/flows/*` and `tests/browser/layout/*`, and from
`e2e/flow.spec.ts` into scenario specs. Lint rules apply to migrated folders at once and to the legacy folder only
when it is empty, so CI is green at every task boundary.

**Tech Stack:** Vitest 5.1.2 (projects `unit` in Node, `browser` in Chromium and Firefox through
`@vitest/browser-playwright` 5.1.2, `vitest-browser-svelte` 3.1.0), Playwright 1.65.2, Svelte 5.59.2,
TypeScript 6.0.3, ESLint 10.16.0 with typescript-eslint 8.74.0, Python `unittest` for the data generator.

**Spec:** the owner's request (quoted in the brief, `/tmp/claude-1000/s/870622628775/scratchpad/test-plan/brief.md`
at planning time) and the review `/tmp/claude-1000/s/870622628775/scratchpad/test-practices-review.md` (Russian).
Both are scratch files; everything this plan takes from them is restated here. The review's line numbers for
`card.test.ts`, `picker.test.ts`, `metal-nav.test.ts` and `extras.test.ts` do not match the files; every `file:line`
below was re-read on commit `305fc5b`.

## Global Constraints

- Tests are fast without crutches: never raise a timeout (`testTimeout`, a per-test timeout argument,
  `expect.poll(..., { timeout })` above the default, Playwright `test.setTimeout`/`test.slow`), never sleep
  (`setTimeout` promises, `waitForTimeout`). A slow test is rewritten. Lowering a timeout is allowed.
- Budgets (measured on the planning machine, `305fc5b`; a CI runner is about 2× slower):

  | Level | Baseline (tests, wall) | Slowest test now | Budget per test | Budget, whole level (wall) | Hard cap set in config |
  | --- | --- | --- | --- | --- | --- |
  | unit (Node) | 251, 3.8 s | 814 ms (`search-eval` 0.13.21) | < 500 ms | < 6 s | `testTimeout: 2000` |
  | browser (Chromium + Firefox) | 260 × 2, 26.9 s | 5.90 s (`chain-compact` "marking a full-view chip…") | < 1.5 s per browser | < 30 s | `testTimeout: 5000` |
  | e2e (3 projects) | 48 (41 run, 7 skipped), 9.7 s | 1.75 s | < 3 s | < 20 s | `timeout: 10_000` |
  | datagen (Python) | 51, under 2 s | — | < 1 s | < 5 s | — |
  | visual (only if D6) | — | — | < 3 s | < 30 s | `timeout: 10_000` |

- Sweeps (every recipe, every seed, every rule set) never run in `npm test`; they live behind their own npm script.
  This plan adds none.
- Production code is never changed to make a test possible. The only product changes are the owner decisions
  D1–D5 and the bug fix D9 below (found while writing this plan's tests); every task stays complete if any of them is
  rejected (each task names its fallback).
- AGENTS.md rules hold for test code: English only (Russian only as expected UI or dataset text), game names from
  the fixture or dataset, data only through `DataSource` in the app (tests route the network instead of importing
  data into components), `src/lib/core` stays pure, never hand-edit `public/data/`, `StoredState` changes only
  with a version and `migrate()`, 360 px and 44 px rules checked in one place (`tests/browser/layout/`).
- UI text in tests comes from `m.*()` (browser) or `msg()` (e2e, Task 2) — except a test whose subject is the
  exact copy (the tab title format, the Russian plate hint wording, the `lang` attribute); such a test names the
  copy in its title and asserts the literal.
- The oracles `tests/fixtures/game-rules.ts` and `tests/fixtures/targets/` stay unchanged. The golden cases in
  `tests/unit/core/plan-numbers.test.ts` stay; only their names and helpers follow the conventions.
- `npm run verify`, `python3 -m unittest discover -s tools/datagen/tests -v`, `npm run build` and `npm run e2e` pass
  after every task. Each task ends with one commit.
- New dev dependencies, exact versions (all checked with `npm view` on 2026-12-27 and installed in a scratch
  project against eslint 10.16.0):

  | Package | Range | Why |
  | --- | --- | --- |
  | `@vitest/eslint-plugin` | `~1.6.29` | `no-focused-tests`, `require-awaited-expect-poll` (also catches an un-awaited `expect.element`), `no-conditional-in-test`, `valid-expect` |
  | `eslint-plugin-playwright` | `~2.12.3` | `prefer-web-first-assertions`, `no-raw-locators`, `no-skipped-test`, `no-wait-for-timeout`, `missing-playwright-await` |
  | `@axe-core/playwright` | `~4.14.1` (pulls `axe-core` 4.14.1) | automated accessibility checks in e2e |
  | `dom-accessibility-api` | `~0.7.1` | `names()` helper: the accessible name of every matched element, for order checks inside `expect.poll` (Vitest's own name computation is not public API) |

  `eslint-plugin-testing-library` 7.16.3 was evaluated and is **not** added: its `no-node-access` misses
  `locator.element().querySelector(...)` (zero reports on this suite), `prefer-screen-queries` fights the render
  result Vitest Browser Mode returns, and the rules that matter are expressed with `no-restricted-syntax` below.

## Review Focus

- A test that passes because a request nothing answers was swallowed: after Task 1 every unanswered `fetch` fails
  the test (`tests/browser/support/network.test.ts`, `test.fails`), and after Task 2 every request to another host
  fails the e2e test.
- State leaking between tests in one file (theme, `lang`, title, hash, a held wake lock, a store still listening to
  `storage` events, a node the App moved to `<body>`): Task 1 resets each in `setup.ts`, pins the reset with
  `support/document.test.ts` and `support/wake-lock.test.ts`, and fails a test that leaves a node in `<body>`.
- A value written in this plan that the code does not produce: every literal (targets, chip names, copied plans,
  material counts, addresses, entries, ranks) was measured on a clone of `305fc5b`, and every test file shown whole
  was run there in each browser or project it targets; the few blocks that could not be run are named in their
  task (they need a product change of D1–D4 or the Docker image of D6).
- A migrated test that lost its assertion: every migration task ends by comparing the moved test names with the
  inventory table of that file (Step "Account for every old test"), so a test is moved, merged (named target) or
  deleted (named duplicate), never dropped.
- A builder-made fixture that silently differs from the old one: Task 3 proves `chainDataset()` and
  `minimalDataset()` equal the old objects before the old code is deleted.
- A lint rule that is green only because it does not see the code (wrong `files` glob): Task 4 runs each new rule on
  a probe file with a known violation and expects the exact message.

---

## Part A. Testing conventions (Task 4 copies this part, verbatim, into `tests/README.md`)

### A1. Which level

| Level | Folder | Runs in | Put here | Never here |
| --- | --- | --- | --- | --- |
| Unit | `tests/unit/<path under src/lib>/<module>.test.ts` (files directly in `src/lib` go under `tests/unit/lib/`) | Node | pure logic with input/output tables: target, solver, rules, search ranking, chains, selection, share links, `migrate`, `applyLink`/`linkOf`, dataset schema; checks of the bundled `public/data` (`bundled-dataset`, `search-quality`, `search-eval`) | DOM, `localStorage`, timers, Svelte components |
| Browser: module | `tests/browser/lib/`, `tests/browser/state/`, `tests/browser/i18n/` (mirror `src/lib`) | Chromium + Firefox | modules that need a browser API: storage, `storage` events, theme, wake lock, prefs, `IntersectionObserver`, locale detection | rendering components |
| Browser: component | `tests/browser/components/<Component>.test.ts` | Chromium + Firefox | one component through `renderWith`: roles, names, keyboard, focus, live regions, the callback props it calls | effects that show only in another component (move to a flow) |
| Browser: flow | `tests/browser/flows/<scenario>.test.ts` | Chromium + Firefox | the App through `renderApp`: a user scenario across components (address and history, seed library, chain progress, menu) | ranking cases (unit), pixel geometry (layout), real data (unit or e2e) |
| Browser: layout | `tests/browser/layout/<area>.test.ts` | Chromium + Firefox | the 360 px and 44 px rules, overlap of rows, sticky offsets: only through the A7 layout matchers | behaviour checks |
| e2e | `e2e/<scenario>.spec.ts` | Playwright: phone 360×740, desktop Chrome, desktop Firefox | what only the built site shows: real `dataset.json` and base path, reload and `localStorage`, real Back/Forward, real keyboard shortcuts, a link in a fresh context, theme before paint, locale switch (it reloads), axe | anything a browser test can show; more than one test per scenario |
| Visual (D6) | `e2e/visual.spec.ts`, project `visual` | Playwright in the pinned Docker image | looks: colours, outlines, hover veils, corner marks, badges | behaviour |
| Datagen | `tools/datagen/tests/test_<module>.py` | Python `unittest` | the generator: names, icons, overrides | the web app |

Decide by asking, in order: is it pure? → unit. Does it need one browser API but no component? → browser module.
Is the subject one component's contract (what it renders, which callback it calls)? → component. Does it need
several components or the address? → flow. Is it about pixels? → layout. Does it need a real reload, a fresh
context, the production build, or real keystrokes the browser intercepts? → e2e.

### A2. Layout and naming

- One test file per module, component or scenario. Scenario files: `first-visit`, `app-shell`, `seed-library`,
  `menu`, `address-and-history`, `chain-card`, `hit-progress`, `compact-card`, `view-settings`, `metal-pages`,
  `tab-title`, `search-flow`. A new scenario file needs a name that says what the user does.
- Test names are sentences about behaviour a user or caller can see: "Back undoes a metal switch", not
  "renders 4 step cards" and not "chainView(shield, {quantity: 3}) gives 4 steps". No internal terms ("veil",
  "bucket", "sel") unless the UI uses the word.
- One behaviour per test. A name with "and" or "or" is two tests; split it, or use `test.each` when the cases differ
  only in data (a locale, a theme, a closing method).
- `describe` only to share a setup or to group cases of one feature; at most two levels.
- A regression test starts with `// Regression: <what the user saw>` and its name states the correct behaviour.
- Helpers sit at the top of the file, before the first test; shared helpers live in `tests/browser/support/` or
  `e2e/support/`, shared data in `tests/fixtures/`.

### A3. Finding elements (browser and e2e)

Priority, highest first:
1. `getByRole(role, { name })` — buttons, links, options, dialogs, groups, headings, status, img, meter.
2. `getByLabelText` / `getByLabel` — form fields.
3. `getByText` — non-interactive text (notes, hints).
4. `getByAltText`, `getByTitle` — only when 1–3 cannot reach it.
5. `getByTestId` — only for the ids in the allowlist below; ESLint rejects every other id.

Testid allowlist (elements with no role and no name a user perceives): `chain-step`, `card-compact`,
`compact-step`, `compact-target`, `ruler-target`, `ruler-current`, `github-stars`; and, only while owner decisions
are open: `chain` (until D4), `chip` (until D1 and D2). Scope with a locator chain (`card.getByRole(...)`), never
with CSS.

Never: `querySelector`, `container`, `.element().children`, `closest`, `previousElementSibling`, CSS classes,
`data-*` attributes other than the allowlisted test ids (one exception: the work bar's `data-look`, A5),
`nth()` to tell apart elements that have names. Positional choice (`first()`, `last()`, `nth()`) is allowed only
when position is the behaviour ("the first result", "Enter picks the third option") and for hit chips: a plan
repeats names (`Punch +2` twice), so a chip is `chips(scope).nth(i)` with `i` from the literal plan (Task 12's
table).

Names that start with a text: `getByRole('option', { name: startingWith('Copper') })` (a `RegExp`; a locator's
`name` takes only a string or a `RegExp`, never an asymmetric matcher). `nameStarting(text)` is the same test as an
asymmetric matcher, only for `toEqual` over `names()`.

Text: `m.key(params)` for UI text (the locale is the one `renderApp`/`renderWith` set); dataset and fixture names as
literals from the fixture the test uses. In e2e, `msg('key', params, locale)` from `e2e/support/messages.ts`.

### A4. Acting

- Act as the user: `locator.click()`, `fill()`, `selectOptions()`, `userEvent.keyboard()`, `userEvent.tab()`;
  in e2e `page.keyboard.press()`, `page.goBack()`.
- Never act through the store (`appState.setUi`, `setChain`, `toggleFavourite`, `openSeed`) or `tick()` in a
  component, flow or layout test. Arrange initial state with `Setup` (`seeds`, `stored`, `hash`, `locale`,
  `dataset`, `network`) or a pref's own API (`recentGoals.add(id)`); a change in the middle of a test is a user
  action, so a test that needs one is a flow.
- Module tests (`tests/browser/state`, `lib`, unit) call the module's API: that is their act.

### A5. Asserting

- After an action, only retrying assertions: `await expect.element(locator).<matcher>()`,
  `await expect.poll(() => value).<matcher>()`, in e2e `await expect(locator)` / `await expect(page).toHaveURL()`.
  A synchronous `expect` is for values computed by the test (pure functions, the oracle) and inside the
  `expect.poll` callback's result. `locator.element()`, `.elements()`, `.all()`, `.query()` appear only inside an
  `expect.poll` callback or a support helper.
- Lists and order: `await expect.poll(() => names(locator)).toEqual([...])` (`names` in A7).
- Text: in Vitest 5.1.2 Browser Mode `toHaveTextContent('abc')` matches the element's **whole** text (checked: it
  fails on "abc def"). For a button or cell whose whole text is the value (the quantity `6`, the material
  `6 Wrought Iron Ingot`) use it; for one name inside a larger row use `scope.getByText(name, { exact: true })`.
- A product timeout (the Copied label resets after 1200 ms, `StepDetails.svelte:29`): `vi.useFakeTimers({ toFake:
  ['setTimeout', 'clearTimeout'] })` after the page is ready, `vi.advanceTimersByTime(ms)`, and
  `onTestFinished(() => { vi.useRealTimers() })`. Never wait for it in real time.
- State a user perceives: `aria-pressed`, `aria-current`, `aria-expanded`, `aria-selected`, `toHaveFocus`,
  `toBeDisabled`, `toHaveValue`, accessible names. Not: classes, computed styles, DOM order or neighbours,
  `outerHTML`, raw `localStorage` JSON.
- Replacements:

  | Instead of | Use |
  | --- | --- |
  | `toHaveClass('done')` on a chip | `toHaveAttribute('aria-pressed', 'true')` (D1); fallback `isMarked(chip)` (A7) |
  | `getComputedStyle(...)` colour/outline/`::before` | a `toHaveScreenshot` in `e2e/visual.spec.ts` (D6); fallback a test in `tests/browser/style/` (the only folder where `getComputedStyle` is allowed) |
  | `compareDocumentPosition`, `previousElementSibling`, `closest` | `names()` order of a role query in the right scope |
  | `JSON.parse(localStorage.getItem(STATE_KEY))` to prove "saved" | `reopenApp()` and assert what the reopened app shows |
  | `appState.ui.metal === 'bronze'` after a click | `await expect.element(currentPage('Bronze')).toBeVisible()` and `aria-current` on the metal button |
  | `expect(page.url()).toContain(...)` | `await expect(page).toHaveURL(...)` (browser flows: `await expect.poll(() => location.hash)`) |
  | `getBoundingClientRect` ≥ 44, `left >= 0`, `top >= bottom` | `toBeTouchSized()`, `toLieInside()`, `toOverlap()`, `toStartBelow()` in `tests/browser/layout/` |
  | `scrollWidth <= innerWidth` | `toHaveNoHorizontalOverflow()` in layout tests, `expectNoHorizontalOverflow(page)` in e2e |
  | loop "click until done" | the known plan: a tap on unfinished chip `i` marks every earlier chip and one more hit of chip `i`, so tap the chip after a repeated one to finish it, or tap a chip as many times as its count (Task 12) |
  | an expected value built with the code under test (`solve`, `formatPlan`, `goal.family ? ...`) | a literal measured once and written in the test, the game fixture (`gameTarget`) or `gameVerdict` |
  | the work bar's look read from classes or styles | `toHaveAttribute('data-look', 'simple')` on the meter (the bar names the look it draws; the picture itself is D6's) |

- Every assertion in a loop or `test.each` carries a message naming the case: `expect(x, \`step ${id}\`)`.

### A6. Data

- Fixtures are functions returning a fresh object: `minimalDataset()`, `chainDataset()`, `pickerDataset()`,
  `twoMetalsDataset()`, `mainMetalsDataset()` in `tests/fixtures/datasets.ts`.
- A test that needs other data builds it: `dataset(minimalDataset()).metal(...).recipe(...).build()`
  (`tests/fixtures/dataset-builder.ts`, Task 3). Never mutate a fixture copy with `find(...)!` and spread
  (`{ ...d.recipes[0]!, id }`): the spread carries another recipe's output, rules and icon.
- `build()` validates with `DatasetSchema` and rejects two goals with one output item unless the later one says
  `sameOutputAs`.
- Real data (`public/data/<version>/dataset.json`) only in unit tests about the data and in e2e. A browser test
  never fetches it.
- Targets: `gameTarget(seed, recipeId)` from the game fixture; in a browser test `computeTarget` is allowed because
  `target.test.ts` pins it to the fixture.
- Seed inputs in data never equal a UI label ("Home" is a link in the menu): use names like "Base", "Mine".
- One exception to "never mutate": `tests/unit/data/schema.test.ts` breaks a valid fixture on purpose, because the
  schema's refusal is the subject. It mutates in a `test.each` case function, never under an `if`.

### A7. Helpers, builders and matchers (exact names)

Browser (`tests/browser/support/`):

| Name | Signature | File |
| --- | --- | --- |
| `renderApp` | `(opts?: Setup) => Promise<AppScreen>` | `render.ts` |
| `reopenApp` | `(opts?: Omit<Setup, 'keepStorage'>) => Promise<AppScreen>` (unmounts the last App, renders again with `keepStorage: true`) | `render.ts` |
| `renderWith` | `<P extends Record<string, unknown>>(C: Component<P>, props: P, opts?: Setup) => Promise<ComponentScreen>` | `render.ts` |
| `countHistoryEntries` | `() => () => number` | `render.ts` |
| `routeNetwork` | `(routes: NetworkRoutes) => NetworkLog` | `network.ts` |
| `blockStorage`, `restoreStorage`, `storedKeys` | as today | `block-storage.ts` (renamed from `tests/browser/storage.ts`) |
| `wakeLock` | `() => FakeWakeLock` | `wake-lock.ts` |
| `names` | `(l: Locator) => string[]` | `queries.ts` |
| `startingWith` | `(text: string) => RegExp` (the name starts with `text` followed by a space or the end; for locator `name` options and `toHaveAccessibleName`) | `queries.ts` |
| `nameStarting` | `(text: string) => AsymmetricMatcher` (`expect.stringMatching(startingWith(text))`; only for `toEqual` over `names()`) | `queries.ts` |
| `currentPage` | `(name: string) => Locator` (`page.getByRole('heading', { level: 2, name, exact: true })`: the picker's `h2` names the open page, `RecipePicker.svelte:169`) | `queries.ts` |
| `hitPlan` | `(step: Locator) => Locator` (D2: `step.getByRole('group', { name: m.chain_hit_plan() })`; fallback `step`) | `queries.ts` |
| `chips` | `(scope: Locator) => Locator` (D2: buttons of `hitPlan`; fallback `scope.getByTestId('chip')`) | `queries.ts` |
| `isMarked` | `(chip: Locator) => boolean` (D1: `aria-pressed === 'true'`; fallback the `done` class); only inside `expect.poll` | `queries.ts` |
| `chainCard` | `() => Locator` (D4: `page.getByRole('article')`; fallback `page.getByTestId('chain')`) | `queries.ts` |
| `toBeTouchSized` | matcher on a Locator or Element: width and height ≥ 44 | `matchers.ts` |
| `toHaveNoHorizontalOverflow` | matcher on `document` or a Locator: `scrollWidth <= clientWidth` | `matchers.ts` |
| `toLieInside` | matcher `(container: Locator, margin?: { left?: number; right?: number; top?: number; bottom?: number })`: every matched element's rect lies inside the container's, at least `margin` px from its edges | `matchers.ts` |
| `toOverlap` | matcher `(other: Locator)`: some matched element's rect intersects `other`'s (use with `.not`) | `matchers.ts` |
| `toStartBelow` | matcher `(other: Locator, maxGap?: number)` (default 1): the top edge is between `other`'s bottom − 0.5 and bottom + `maxGap` | `matchers.ts` |
| `toBeWiderThan` | matcher `(minWidth: number)`: every matched element is wider than `minWidth` px | `matchers.ts` |
| `pageRoot` | `() => Locator` (`page.elementLocator(document.body)`, for `toHaveNoHorizontalOverflow`; a locator on `document.documentElement` matches nothing) | `queries.ts` |
| `touchTargets` | `(root: Locator) => Element[]`: every visible `button`, `a[href]` not inside a `p`, `input`, `select`, `summary`, `[role="option"]` in `root`, except inside `github-stars`; a radio or checkbox inside a `label` is replaced by that label (the label is the target); only inside `expect.poll` | `queries.ts` |
| `tabCycle` | `(scope: Locator, opts?: { back?: boolean; max?: number }) => Promise<Element[]>` (default `max` 64): presses Tab (Shift+Tab) until focus is back on the start; returns the elements focused, the start last; throws at the press that leaves `scope`, focuses nothing, or repeats an element, and after `max` presses | `actions.ts` |
| `scrollToEnd` | `() => Promise<void>`: scrolls the window to the end of the page | `actions.ts` |
| `roomBelow` | `(px?: number) => void` (default 3000): adds room at the end of the App's main content, which unmounting removes | `actions.ts` |
| `blurToNowhere` | `(target: Locator) => void`: focus leaves `target` for nothing | `actions.ts` |

Every matcher takes a `Locator` (all matched elements must pass, and at least one must match), an `Element` or an
`Element[]` (what `touchTargets` returns).
For one element: `await expect.element(locator).toBeTouchSized()`; for many:
`await expect.poll(() => locator).toBeTouchSized()`.

```ts
// tests/browser/support/render.ts
export interface SetupBase {
  /** keep existing storage to simulate a reload */
  keepStorage?: boolean
  /** seeds in the library; the first is active */
  seeds?: { input: string; name?: string }[]
  /** the address hash when the app starts */
  hash?: string
  locale?: 'en' | 'ru'
  /** stored state merged over emptyState() */
  stored?: Partial<StoredState>
}
export interface Setup extends SetupBase {
  /** the dataset every version's address answers with (default minimalDataset()); ignored when `network` is given */
  dataset?: Dataset
  /** every route of the network, for tests about loading, versions and the pack release */
  network?: NetworkRoutes
}
export type AppScreen = RenderResult<typeof App> & { stores: Stores; network: NetworkLog }
export type ComponentScreen = RenderResult<Component> & { stores: Stores; network: NetworkLog }

// tests/browser/support/network.ts
export interface NetworkRoutes {
  /** `<base>data/<version>/dataset.json`; default minimalDataset() for every version */
  dataset?: Dataset | ((packVersion: string) => Dataset | Response | Promise<Dataset | Response>)
  /** UPSTREAM_URL: a tag answers `{ tag_name }`, null (default) answers 403, a function answers itself */
  upstream?: string | null | (() => Response | Promise<Response>)
}
export interface NetworkLog {
  /** every URL fetched since routeNetwork, in order */
  readonly requests: readonly string[]
}

// tests/browser/support/wake-lock.ts
export interface FakeWakeLock {
  readonly requests: number
  readonly releases: number
  /** a lock is granted and not released */
  readonly held: boolean
}
```

Data (`tests/fixtures/`): `dataset(base?: Dataset): DatasetBuilder` and `manyRecipes(b: DatasetBuilder, prefix:
string, n: number): DatasetBuilder` in `dataset-builder.ts`; `gameTarget(seed: string, recipeId: string): number` in
`targets.ts` (browser: built on `?raw` imports; e2e and unit: `readFileSync`).

e2e (`e2e/support/`): `test`, `expect` (`test.ts`, fixtures `appLocale`, `upstream`, the network guard),
`asReturningUser(page, state?)`, `openFresh(browser, info, locale?)` (returns `{ page, close() }`),
`openMetals(page, project, current, locale?)`, `expectNoHorizontalOverflow(page)`, `gameTarget(seed, recipeId)`
(`app.ts`), `msg(key, params?, locale?)` (`messages.ts`).

### A8. Network

- Browser: `setup.ts` routes `fetch` before every test (`routeNetwork({})` defaults) and replaces `github-buttons`
  with a fake that draws a host with a closed shadow root, as the real one does. A request nothing answers fails
  the test in `afterEach`, even when the app catches the rejection. Never `vi.stubGlobal('fetch', ...)` in a test;
  pass `Setup.network` or call `routeNetwork`. The guard covers `fetch` only: the app makes no XHR and loads no
  remote image or script (the star button, which would, is faked).
- e2e: the `network` auto fixture answers `UPSTREAM_URL` (403, or the `upstream` option's tag), the star count API
  (`stargazers_count: 7`), and aborts and records every request to another host; a recorded request fails the test.

### A9. Isolation and cleanup

`setup.ts` does, for every browser test: `localStorage.clear()`; routes the network; installs a fake
`navigator.wakeLock`; after the test: unmounts what the test rendered (`cleanup()` from `vitest-browser-svelte`,
first, because the library would only do it in the next test's `beforeEach`), removes and reports any node left in
`<body>`, checks unexpected requests, releases a held wake lock and waits until it is released, restores storage and
clipboard, sets the viewport back to 1280×800, resets `html[data-theme]`, `html[lang]`, `document.title` and
`location.hash` (`resetDocument()`), `vi.restoreAllMocks()`, `vi.unstubAllGlobals()`, `scrollTo(0, 0)`.
`renderApp`/`renderWith` dispose their stores when the test finishes. A test never repeats any of this in `finally`
or its own `afterEach`; the exceptions are what only the test knows: `vi.useRealTimers()` after fake timers, and a
node a support test added to `<body>` itself (removed in a `finally` or a file-level `afterEach`, which run before
`setup.ts`'s leftover check; never in `onTestFinished`, which Vitest runs after every `afterEach`, so the check would
report the node as left behind; checked on the planning clone).

A flaky test is a bug in the test: it is fixed in the same change that sees it, never retried (`retries: 0` in
every config) or skipped. To find one, run the file with `--repeat=20` (Vitest) or `--repeat-each=20` (Playwright);
every new e2e test is run that way once before its commit. Task 18 runs the browser suite once with
`--sequence.shuffle` to find order dependence.

e2e: every test gets a fresh context; `asReturningUser` writes the stored document once per tab (a `sessionStorage`
guard), so `page.reload()` keeps what the app saved.

### A10. Cross-cutting checks

- 360 px and 44 px: only in `tests/browser/layout/*.test.ts` and `e2e/layout.spec.ts`. A behaviour test never
  checks geometry. Touch targets are `touchTargets(root)` (A7): every visible `button`, `a[href]` not inside a `p`,
  `input`, `select`, `summary` and `[role="option"]`, except the GitHub star button (owner's decision); a radio or
  checkbox inside a `label` is measured as that label, which is what the finger hits. `layout/touch-targets.test.ts`
  checks them, and no sideways scroll, in twelve states at 360×740: welcome form, metal page, metals drawer, chain card, open target details, quantity editing, compact
  card, search results, menu, add-seed form, rename form, delete confirmation.
- Accessibility: `e2e/a11y.spec.ts` runs axe (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) on the
  welcome screen, a metal page, a chain card, Favourites, the open menu, the open search and the phone metals drawer,
  in light theme with English and dark theme with Russian, in all three projects, excluding
  `[data-testid="github-stars"]`. Until D5 is fixed, the four screens that show its violations skip exactly
  `color-contrast` and `label-content-name-mismatch`; every other rule runs everywhere.

### A11. Visual checks (D6)

- `e2e/visual.spec.ts`, Playwright project `visual` (Chromium only, `snapshotPathTemplate:
  '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}'`), run only inside `mcr.microsoft.com/playwright:v1.65.2-noble`
  (fonts must match): `npm run visual` locally, job `visual` in CI.
- Screens: listed in Task 17. Mask `[data-testid="github-stars"]`; seeds and data fixed; animations disabled
  (`animations: 'disabled'`).
- Update baselines: `npm run visual:update`, review the PNG diff in the commit like code.
- Baselines are committed under `e2e/__screenshots__/`.

### A12. Before committing a test

1. Right level (A1) and folder; name is a behaviour sentence; one behaviour.
2. No testid outside the allowlist, no CSS, no store act, no raw storage JSON, no sleep, no raised timeout.
3. Every assertion after an action retries.
4. UI text from `m.*()`/`msg()`, game names from the fixture in use.
5. A bug fix: the test failed before the fix (run it on the unfixed code and keep the failure line for the commit
   message), starts with `// Regression:`.
6. `npm run verify` passes; the new test takes under its level's budget (`npx vitest run <file>` prints durations).

---

## Part B. Inventory (commit `305fc5b`)

Counts are tests per run of one browser (Vitest JSON, `test.each` cases expanded); time is the sum over both
browsers. Action codes: **K** keep in place, **M→** move to, **S→** split into, **G→** merge into (named test),
**D=** delete as duplicate of (named test), **R** rewrite in place. "Fixes" lists the patterns of Part A that the
move must apply; the exact lines per pattern are in Appendix 1.

### B1. Unit (`tests/unit`, 251 tests, 1.62 s test time, 3.82 s wall)

| File | Tests | Problems | Action |
| --- | --- | --- | --- |
| `core/chain.test.ts` | 14 | none (local `forge`/`weld` builders are the model for Task 3) | K |
| `core/plan-numbers.test.ts` | 16 | `valid-expect` false positive: `expect(x, message)` at 184, 185, 213 (two arguments are valid in Vitest) | K (golden cases kept; only lint config allows `maxArgs: 2`) |
| `core/search.test.ts` | 31 | none | K |
| `core/seed.test.ts` | 10 | none | K |
| `core/semver.test.ts` | 1 | none | K |
| `core/solver.test.ts` | 19 | same `valid-expect` false positive at 119, 120 | K |
| `core/target.test.ts` | 6 | same at 15 | K |
| `data/bundled-dataset.test.ts` | 15 | same at three lines | K |
| `data/bundled.test.ts` | 6 | none | K |
| `data/chain-view.test.ts` | 7 | name at 4 describes a call ("chainView(shield, {quantity: 3}) gives 4 steps, …") | R: rename to "three shields need four steps and six plates" |
| `data/entries.test.ts` | 8 | 38-46 builds the expectation with the code's own rule (`goal.family ? \`family:${…}\` : \`recipe:${…}\``) | R: two literal objects (Task 7) |
| `data/schema.test.ts` | 22 | 8 `no-conditional-in-test`, 3 `no-conditional-expect` (`if (!r.success)` narrowing) | R: `expect(r.success).toBe(false)` then `expect(r.error?.issues...)` without `if` |
| `data/search-eval.test.ts` | 2 | 15-16 magic thresholds 98.64/99.73/97.0/98.09 with "−1 point" slack; a failure prints one number, not the queries | R (Task 7, D7): per-query "no query ranks lower than recorded" against committed rank files |
| `data/search-quality.test.ts` | 61 | none; gains the real-data cases moved from e2e (Task 16) | K |
| `data/select.test.ts` | 9 | local `twoMetals()` | K (stays local: pure unit data, no DOM) |
| `i18n/plurals.test.ts` | 3 | none | K |
| `lib/share.test.ts` | 21 | none | K |

New unit files: `unit/state/storage.test.ts` (pure `migrate` cases from browser `state/storage.test.ts`),
`unit/state/links.test.ts` (`applyLink`/`linkOf` cases from browser `ui/links.test.ts`, proven to run in Node with
`createAppState()` on the planning machine), `unit/support/dataset-builder.test.ts` (Task 3).

### B2. Browser modules (`tests/browser/lib`, `state`, `i18n`; 41 tests, under 0.5 s together)

| File | Tests | Problems | Action |
| --- | --- | --- | --- |
| `i18n/locale.test.ts` | 2 | own `afterEach(vi.restoreAllMocks)` at 9 repeats `setup.ts` | K, drop the hook |
| `lib/platform.test.ts` | 2 | own `afterEach` at 3 (deletes a stubbed property: needed) | K |
| `lib/theme.test.ts` | 6 | `beforeEach` at 4 resets `dataset.theme` (moves to `setup.ts`); reads `localStorage.getItem(THEME_KEY)` (module owns the key: allowed) | K, drop the hook |
| `lib/wake-lock.test.ts` | 3 | 28-33 "asking twice" passes at the first poll and ends without releasing; own fake at 9-13 | R (Task 1): the three tests on `support/wake-lock.ts`, `requests` polled to 1; plus a new fourth, "takes the lock again when the page becomes visible again" |
| `state/github.test.ts` | 2 | tests `src/lib/github.ts`, not state; stubs `fetch` directly (7-26) | R (Task 1) onto `routeNetwork({ upstream })`; M→ `lib/github.test.ts` (Task 15, `git mv`) |
| `state/seeds.test.ts` | 14 | tests `app-state.svelte.ts`; `createAppState()` never disposed (14 tests); `version: 1` documents; `createdAt: 'z'`; 5 `no-conditional-in-test` | M→ `state/app-state.test.ts`, dispose in `onTestFinished`, ISO dates |
| `state/storage.test.ts` | 12 | tests 79 and 104 call only `migrate` (pure); 94 calls `migrate` and then `loadState` on real storage | S→ 79, 104 and the `migrate` half of 94 to `unit/state/storage.test.ts`; the `loadState` half of 94 and the other 9 stay |
| `tests/browser/storage.ts` (helper) | — | same name as `state/storage.test.ts` | M→ `support/block-storage.ts` |

### B3. Browser UI (`tests/browser/ui`, 219 tests per browser, 153 s summed)

Every file here moves; after Task 18 the folder no longer exists. Destination per test (old line → new file):

**`ui/card.test.ts`** — 15 tests, 20.1 s. Problems: file-wide `vi.mock` of wake-lock at 9-10; testids `recipe-item`,
`target`, `chip` (25 lines); `text()` is `async` without `await` (28); seed switch through
`listitem.nth(1)` (63) and `querySelector('.done')` (68); copy test parses `.chip .v .x` (85-100); compact top
`toBe(58)` (172); `.ico` (184); "undo" loop up to 4 clicks with class (190-197); `::before` computed style
(199-208); footer `parentElement.textContent` (210-217).

| Line | Test | Action |
| --- | --- | --- |
| 30 | the target matches the game for the chosen recipe and seed | M→ `flows/chain-card.test.ts` |
| 35 | a custom recipe whose rules cannot be met says so instead of crashing | M→ `flows/chain-card.test.ts` |
| 47 | a malformed custom recipe id is refused | M→ `flows/chain-card.test.ts` |
| 55 | switching the seed updates the target and resets progress | S→ `flows/hit-progress.test.ts` "switching the seed starts the marks over" + `flows/chain-card.test.ts` "switching the seed shows that seed's target" |
| 71 | copy matches the displayed %s step and success resets (2 cases) | S→ `flows/chain-card.test.ts` "copying %s gives the hits the card shows" (2 rows, literal copied text) + "the copy button says Copied, then offers to copy again" (fake timers) |
| 106 | the recipe id is shown but has no copy button | M→ `flows/chain-card.test.ts` |
| 113 | a family uses the metal the picker shows, even when another metal comes first in the data | M→ `flows/metal-pages.test.ts` |
| 122 | the wake lock is not released between hits | M→ `flows/hit-progress.test.ts`, with the fake wake lock |
| 135 | marking a chip in the compact bar marks the same chip on the card | M→ `flows/compact-card.test.ts` |
| 157 | scrolling the hit plan off screen shows a compact bar with the main info only | S→ `flows/compact-card.test.ts` (content) + `layout/compact-card.test.ts` "the compact bar sits right under the search bar" (`toStartBelow(field, 8)`, Task 14) |
| 178 | target details contain the localized input, anvil and recipe id and close by keyboard | S→ `flows/chain-card.test.ts` "target details name the input, anvil and recipe id in Russian" + "Escape closes the target details" |
| 190 | tapping a marked chip undoes it | M→ `flows/hit-progress.test.ts` |
| 199 | the collapsed custom recipe shows a marker that it opens | D6: M→ `e2e/visual.spec.ts` "custom recipe, collapsed"; fallback M→ `style/custom-recipe.test.ts` |
| 210 | the footer names the version from package.json and links to the changes | M→ `flows/app-shell.test.ts` "the footer names the release and links to its changes" (`getByRole('link', { name: m.footer_changes() })`, `getByText(m.footer_version(...), { exact: false })`) |

**`ui/chain.test.ts`** — 29 tests, 22.6 s. Problems: 55 `querySelector` lines, 54 testid lines, 14 geometry lines,
`outerHTML` comparison of neighbours (93-105), ruler formula `(0.5 / 151) * 100` (265, 274), expected plan from
`solve`/`formatPlan`/`parseRule` (475-484), radio `nth(1)` (443, 495), viewport reset to the wrong 1280×720 in
`finally` (77, 226, 429), theme `try/finally` (233-246), store assert (135, 147, 172, 188, 347, 362).

| Line | Test | Action |
| --- | --- | --- |
| 11 | the shield goal renders 4 step cards in order, with targets only on forgings | M→ `flows/chain-card.test.ts` "step %i, %s, shows the game target %i" (2 rows) + "step %i, %s, is a weld without a target" (2 rows): each step by `chain-step` position and its name by `getByText(name, { exact: true })` |
| 28 | quantity + twice gives six plate runs and twelve ingots | M→ `flows/chain-card.test.ts` "three shields need six plate runs and twelve ingots" |
| 37 | bolt from rod has no rod switch and the goal sibling opens another address | S→ `flows/chain-card.test.ts` "a bolt from rods offers no rod variant" + `flows/address-and-history.test.ts` "a goal sibling opens its own address" |
| 45 | an unsolvable step shows no-plan while the other steps still render | M→ `flows/chain-card.test.ts` |
| 54 | Russian chestplate at 360 px has no horizontal overflow | M→ `layout/chain-card.test.ts` |
| 81 | marking later tiles and undoing affect only their own step | M→ `flows/hit-progress.test.ts` "marking a step changes only that step's marks" (no loop: a tap on the shield's `Upset +13 ×2` finishes `Shrink +16 ×5`; code in Task 12) |
| 109 | a variant rebuilds the earlier steps and clears marks | S→ `flows/chain-card.test.ts` "choosing a variant rebuilds the earlier steps" + `flows/hit-progress.test.ts` "choosing a variant starts the marks over" |
| 139 | quantity editing clamps to 999 and changing quantity clears marks | S→ `flows/chain-card.test.ts` "a quantity above 999 becomes 999" + `flows/hit-progress.test.ts` "changing the quantity starts the marks over" |
| 151 | search opens a weld goal as a full chain | M→ `flows/search-flow.test.ts` |
| 161 | sibling keeps twenty bolts in one history entry | M→ `flows/address-and-history.test.ts` |
| 178 | quantity keyboard changes preserve focus and details and clear marks | S→ `flows/chain-card.test.ts` "arrow keys on the quantity keep focus and open details" + covered by "changing the quantity starts the marks over" |
| 193 | target accessible name includes its number | G→ `flows/chain-card.test.ts` "the target matches the game…" (that test finds the target by `m.chain_target_details({ target })`) |
| 202 | custom recipes omit the empty materials line | M→ `flows/chain-card.test.ts` |
| 212 | long Russian weld titles reserve room for the badge at 360px | M→ `layout/chain-card.test.ts` "a long Russian weld title does not run under its badge" (`.not.toOverlap(badge)`) |
| 230 | weld outlines stay dashed and stronger than the divider in %s | D6: M→ `e2e/visual.spec.ts` "chestplate chain, light/dark"; fallback M→ `style/weld-outline.test.ts` |
| 250 | every forge meter follows marked hits through completion | M→ `flows/hit-progress.test.ts` "a work bar follows its marked hits to the target" (`aria-valuenow` after each tap from the literal `PLATE_TAPS`, not the left % formula) |
| 286 | chip tooltips and tap-open details share the hit legend | M→ `flows/chain-card.test.ts` "a chip's name is the same hit the details legend lists" (names, not `.legend li`) |
| 313 | goal variants keep dataset order, equal geometry and exclusive selection | S→ `flows/chain-card.test.ts` "goal variants keep the data's order and exactly one is pressed" + `layout/chain-card.test.ts` "goal variant buttons are touch-sized" |
| 331 | a weld row shows the anvil tier it needs, named for screen readers | M→ `flows/chain-card.test.ts` |
| 340 | the header star toggles the goal favourite for %s (2 cases) | S→ `flows/chain-card.test.ts` "the star adds and removes the goal from favourites (%s)" (aria-pressed, name, `reopenApp` keeps it) + `layout/chain-card.test.ts` (44 px); DOM-neighbour checks 352-353 deleted |
| 367 | goal siblings that make the same item are labelled by their input | M→ `flows/chain-card.test.ts` |
| 379 | a plate step says machines make plates cheaper (%s) | M→ `flows/chain-card.test.ts` "the plate hint wording (%s)" (exact-copy test: literal allowed) |
| 392 | the card title is the item it makes; the metal shows under it only when the title does not name it | S→ `flows/chain-card.test.ts` "the card is titled by the item it makes" + "the metal shows under the title only when the title does not name it" |
| 409 | SVG rulers fit the chain at 360 px | M→ `layout/chain-card.test.ts` "step %i (%s): the work bar and both arrows fit at 360 px" (per step's own meter: inside the page, wider than 150 px, both arrows inside it, no overflow) |
| 433 | the menu switches the work bar between its looks, and the choice is remembered | M→ `flows/view-settings.test.ts` (radio by name, remembered through `reopenApp`, no raw storage) |
| 453 | the menu switches the hit order: every plan follows, marks start over, the choice is remembered | S→ `flows/view-settings.test.ts` "Pairs changes every plan to the pairs order" (expected plan as literal chip names for seed 12345) + "the hit order is remembered" + `flows/hit-progress.test.ts` "changing the hit order starts the marks over" |

**`ui/chain-compact.test.ts`** — 4 tests, 8.4 s (slowest file per test). Problems: computed `flexWrap`/`overflowX`
(54-55), geometry (57, 64), click loops up to 30 (81, 90-92), wrong viewport reset (73).

| Line | Test | Action |
| --- | --- | --- |
| 25 | compact chain at %i px preserves all steps with tappable chips and no names (2 cases) | S→ `flows/compact-card.test.ts` "the compact bar lists every step with its chips" + `layout/compact-card.test.ts` "compact chips are touch-sized and do not overlap at 360 px"; computed styles deleted |
| 78 | marking a full-view chip dims the same compact chip only | M→ `flows/compact-card.test.ts` "a chip marked on the card is marked in the compact bar, and only that one" (no loop) |
| 97 | a jump from below the viewport to above it updates the compact watcher | M→ `lib/offscreen.test.ts` |

**`ui/extras.test.ts`** — 9 tests, 5.3 s. Problems: top-level `fetch` of real `data/0.13.19/dataset.json` (7);
numbers '6' and '1200' from that version; store asserts; geometry 29, 138; wrong viewport reset (144).

| Line | Test | Action |
| --- | --- | --- |
| 11 | tab title follows the goal, locale reload and pages without a goal | S→ `flows/tab-title.test.ts` "the tab title names the open item" + "a page without a goal has the app's title" + "the tab title follows the locale" |
| 23 | base material opens its producer with the shown count and default route | M→ `flows/chain-card.test.ts` "a material opens the chain that makes it, for the count shown" on `chainDataset()` (double ingot at `n=3`: `6 Wrought Iron Ingot` opens the bloom at `n=6`, one history entry) |
| 47 | tab title follows dataset reloads without repeating metal names | M→ `flows/tab-title.test.ts` |
| 65 | custom recipe uses its card title in the tab | M→ `flows/tab-title.test.ts` |
| 77 | custom recipe card has no favourite toggle | M→ `flows/chain-card.test.ts` |
| 85 | material counts above the address limit open at 999 and stay on Favourites | M→ `flows/address-and-history.test.ts` on `chainDataset()`: the double ingot at `n=600` needs 1200 ingots, the bloom opens at `n=999` with `at=fav` (Task 13) |
| 97 | sibling navigation stays on Favourites | M→ `flows/address-and-history.test.ts` |
| 108 | Russian inflected output name is the complete tab title | M→ `flows/tab-title.test.ts` (exact-copy test) |
| 121 | wrapped material buttons have separate tap areas at 360 px | M→ `layout/chain-card.test.ts` |

**`ui/history.test.ts`** — 14 tests, 13.8 s. Problems: local `dataset()` (12-36) copies the copper output into
bronze recipes; `pick()` by `textContent` regex (54-61); `openIngot` by `data-recipe` (63-71); act through the store
(214-226 `setChain`, 228-243 `setChain`); unawaited `expect.poll` (1 report); testids `welcome-screen`,
`calculator-screen`.

| Line | Test | Action |
| --- | --- | --- |
| 73, 88, 105, 122, 139, 151, 159, 168, 181, 190, 203 | (Back after search; metal page Back; item kept; seed switch; one entry per change; bare address; bare opens where stopped; address with page; three "no step Back bounces off") | M→ `flows/address-and-history.test.ts` |
| 214 | changing quantity pushes a history entry and Back restores the previous quantity | R+M→ `flows/address-and-history.test.ts` "Back restores the previous quantity" (Increase-quantity button, then `history.back()`, assert the quantity button's text) |
| 228 | changing via pushes a history entry and Back restores the previous variants | R+M→ same file "Back restores the previous variant" (variant button, then back, assert `aria-pressed`) |
| 245 | changing the metal of a family resets quantity and Back restores it | M→ same file, quantity read from the quantity button, not the store |

**`ui/links.test.ts`** — 17 tests, 11.4 s. Problems: raw storage JSON (79, 87, 10-11), sync read after closing the
menu (96), `.all()[1]` and `.at(-1)` (112-113), direct `applyLink`/`linkOf`/`resolveSelection` calls (118-164),
`details.custom summary` (171).

| Line | Test | Action |
| --- | --- | --- |
| 13, 19, 27, 36, 41, 50 | (choosing a recipe → address; custom rules travel; pasting a link; unknown recipe notice; notice clears; custom without rules shareable) | M→ `flows/address-and-history.test.ts` |
| 56, 65, 82, 90, 100 | (shared link not added; library seed active with its name; save link seed; choosing a library seed; deleting keeps the address) | M→ `flows/seed-library.test.ts`; "saved" proven with `reopenApp`; the active seed by the header seed button's name |
| 118 | %s opens the expected goal and metal (3 cases) | S→ `unit/state/links.test.ts` (goal and metal from `applyLink`, pure) + `flows/address-and-history.test.ts` "an address opens its goal" (card title and `location.hash`) |
| 132 | unknown via ids are dropped and chain options are runtime only and reset with the goal | S→ `unit/state/links.test.ts` "unknown via ids are dropped", "applyLink without n or via resets them" + `flows/address-and-history.test.ts` "quantity and variants are never stored" (`reopenApp` without hash opens quantity 1) |
| 150 | favourites addresses preserve the page and the goal metal | M→ `unit/state/links.test.ts` |
| 166 | a second custom link fills the custom recipe form with its own id | M→ `flows/address-and-history.test.ts` (`getByText(m.custom_title())` instead of the summary selector) |

**`ui/menu.test.ts`** — 21 tests, 20.3 s. Problems: seed named "Home" equals the menu link "Home" (6); raw storage
JSON (13-14, 29-31, 58, 91); `.all().at(-1)` (79), `rows[1]` (89-90); focus trap test rebuilds the trap's selector
(144); the star test waits for the real `github-buttons` network (157); `.pack option` (213); `packFetch` (175-185).

| Line | Test | Action |
| --- | --- | --- |
| 16, 22, 34, 42, 52, 61, 73, 84 | (header seed opens menu; duplicate; invalid; add form; rename; escape in rename; delete confirm; choose seed) | M→ `flows/seed-library.test.ts`; seed names "Base"/"Mine"; the confirm button is `page.getByRole('listitem').filter({ hasText: m.seed_delete_confirm({ name: 'Mine' }) }).getByRole('button', { name: m.seed_delete() })` (the confirm renders inside the seed's `li`, `MenuDrawer.svelte:142-198`); the chosen seed by `getByRole('button', { name: m.seed_use_named({ name: 'Mine' }) })` |
| 94 | the theme can be set by hand | M→ `flows/menu.test.ts` |
| 102 | the menu holds the language switch and the home link | M→ `flows/menu.test.ts` |
| 109 | the menu closes | M→ `flows/menu.test.ts` "Close closes the menu" (+ new Escape and backdrop tests) |
| 117, 127, 134, 167 | (seed rows named; focus in and back; page behind inert; ctrl+k ignored) | M→ `flows/menu.test.ts` |
| 142 | tab stays inside the menu | R+M→ `flows/menu.test.ts` "Tab and Shift+Tab go round the menu and never leave it" (`tabCycle`; no selector copy) |
| 152 | the GitHub star button is reachable with Tab inside the menu | M→ `flows/menu.test.ts`; the fake star keeps the closed shadow root, so the regression still reproduces |
| 195, 207, 216 | (pack switch loads older data; newer release; no answer claims nothing) | M→ `flows/menu.test.ts` with `network: { dataset: (v) => ({ ...minimalDataset(), packVersion: v }), upstream }`; "remembered" via `reopenApp` |
| 222 | the menu has the GitHub star button | G→ `flows/menu.test.ts` "the GitHub star button is reachable with Tab inside the menu" (it asserts the button is in the dialog) |

**`ui/metal-nav.test.ts`** — 16 tests, 14.6 s. Problems: local `navDataset()` (10-20) and `mainDataset()` (217-223)
copy the copper output; `[data-metal]` (32-35, 225-226); `fetch` instead of `dataset` (86, 106, 140); mid-file
`afterEach` (166-168); computed styles (176, 201-208); `toHaveClass('alert')` (121); unawaited `unmount()` (247).

| Line | Test | Action |
| --- | --- | --- |
| 29, 54, 62, 228, 242, 257, 266 | (lists every metal and Other; Other picks recipes without a metal; Russian brackets; Main by default; All remembered; open metal stays listed; no switch without main metals) | M→ `components/MetalNav.test.ts`; metal names via `names()`; "remembered" via a second `renderWith(..., { keepStorage: true })` |
| 43, 67, 83, 103, 128 | (choosing a metal; phone drawer; keeps the open item; metal without the item; recipe without a family) | M→ `flows/metal-pages.test.ts` |
| 170 | Favourites counts known goals and opens before every metal | S→ `components/MetalNav.test.ts` "Favourites shows how many known goals are starred" + "Favourites comes before every metal" (`names()` order); background, parent class, `.favourite-icon` checks deleted |
| 192 | %s menu hover adds a veil and preserves only the current accent border | D6: M→ `e2e/visual.spec.ts` "metal menu, hovered item, light/dark"; fallback `style/metal-nav.test.ts` |
| 271 | the switch buttons are touch-sized and fit the phone drawer | M→ `layout/metal-nav.test.ts` |

**`ui/picker.test.ts`** — 33 tests, 9.3 s. Problems: store act + `tick()` (30 store lines, 19 `tick` lines),
`dataset.sel` (18-31, 69-74, 93-104), `.title`/`.alt`/`.input-head`/`.cat-head`/`.input-group`/`.grid`/`.note.empty`
(35 `querySelector` lines), weld badge inline style `'18px'` and `'background-position: -18px 0px'` (263-265), hover
veils and corner marks (425-451, 467-489), `compareDocumentPosition` (178-180), DOM position (507-517), raw
`localStorage` for the grouping pref (370).

| Line | Test | Action |
| --- | --- | --- |
| 16, 34, 40, 56, 65, 78, 108, 118, 128, 201, 212, 223, 238, 306, 325, 336, 384, 406, 453, 519, 537, 546 | (metal filters the grid; clicking selects; Russian names with English below; English without brackets; Other lists standalone; groups by input; tag and item one group; short heading with icon; input then category groups; standalone metal recipes ×2; weld heading; input without kind; metal favourites first; Other favourites; no favourites category ×2; grouped favourites order; grouping pref survives; blocked storage; Making the metal ×3) | M→ `components/RecipePicker.test.ts`; the page set by `Setup.stored.ui`, not `setUi`; tiles and headings by `names()` of `button`/`group`/`heading` roles |
| 247 | weld tiles in Armor have a corner badge and open the chain at 360 px (%s) | S→ `components/RecipePicker.test.ts` "a weld tile is marked as a weld for screen readers (%s)" (`getByRole('img', { name: m.chain_weld_step() })`) + `flows/metal-pages.test.ts` "a weld tile opens its chain"; the inline-style checks deleted (visual) |
| 281 | favourites page picks a family in its own metal and opens that recipe card | M→ `flows/metal-pages.test.ts` |
| 350 | favourites page shows its empty message or one newest-first grid without input headings or empty notes | S→ `components/RecipePicker.test.ts` "an empty Favourites page says how to add one", "Favourites list newest first", "ungrouped Favourites have no input headings", "the grouping switch is pressed by default" |
| 425 | %s picker hover veils selected and plain items while preserving selection | D6: M→ `e2e/visual.spec.ts`; fallback `style/recipe-picker.test.ts` |
| 467 | %s favourite picker items have a corner mark without consuming text space | S→ `components/RecipePicker.test.ts` "a favourite tile says Favourite to screen readers" (arranged with `stored: { favourites: ['tfc:anvil/copper_pickaxe_head'] }`, the tile's name contains `m.fav_marker()`) + the look D6 → visual row 6 |
| 491 | grouped favourites fit 360 px and the toggle has a 44 px touch target | M→ `layout/recipe-picker.test.ts` |
| 507 | the grouping toggle sits in the title row, pinned to the right edge | D6: M→ visual; fallback `layout/recipe-picker.test.ts` with `toLieInside` |

**`ui/search-box.test.ts`** — 41 tests, 22.4 s. Problems: `dataset.recipe` read with `.all().map(...)` after `fill`
without retry (about ten places, 16-21 first); Russian ranking cases that belong to unit (35, 73); synthetic "л"
event (162-170) duplicated in e2e; five closing methods in one test (409-435); corner mark duplicate (453-475 =
`picker.test.ts:467`); raw `mc-tfg-anvil:recent` writes (477-499); the 65-recipe generation copied twice (518-546,
548-569).

| Line | Test | Action |
| --- | --- | --- |
| 13, 24, 46, 54, 64, 99, 116, 128, 134, 141, 150, 156, 162, 172, 178, 196, 203, 211, 218, 237, 252, 262, 276, 370, 385, 403, 438, 510, 518, 548 | (all behaviour tests) | M→ `components/SearchBox.test.ts`; rows by `names()` inside `expect.poll`; store asserts at 51, 113, 185-186, 271-272, 399 split: the `onselect(entry.sel)` half stays as `expect.poll(() => onselect.mock.calls)`, the half SearchBox does itself (`appState.setUi(browsePlace(...))`, `SearchBox.svelte:141`) becomes one of the six `flows/search-flow.test.ts` tests of Task 9 (page heading and `aria-current`); 518 and 548 share `manyRecipes()` |
| 35 | search by metal and item in russian: "медь кирка" | M→ `unit/data/entries.test.ts` "searchResults finds the copper pickaxe head for «медь кирка»" (same fixture, pure) |
| 73 | russian adjective search: "медный кирка" finds the copper pickaxe | M→ `unit/data/entries.test.ts` |
| 290 | on a short phone screen result rows do not overlap | M→ `layout/search-box.test.ts` |
| 328 | weld search subtitles name both localized inputs at 360 px (%s) | S→ `components/SearchBox.test.ts` "a weld row names both inputs (%s)" + `layout/search-box.test.ts` "weld rows fit 360 px (%s)" |
| 409 | escape, backdrop and leaving the bar close favourites; typing shows ranked marked results | S→ `components/SearchBox.test.ts` `test.each(['Escape', 'the backdrop', 'Tab out'])('%s closes the favourites panel')` + "typing over favourites shows ranked results, favourites marked" + `flows/search-flow.test.ts` "favourites stay open when focus leaves the field for nothing, and close when it moves to another control" (the blur at 424-428) |
| 453 | %s favourite results have a corner mark and a hidden text marker | S→ `components/SearchBox.test.ts` "a favourite result says Favourite to screen readers" (`toHaveAccessibleName(new RegExp(m.fav_marker()))`) + D6 visual row 9 |
| 478 | an empty field lists recently opened items, after favourites and without repeating them | M→ `components/SearchBox.test.ts`, arranged with `recentGoals.add()` |
| 501 | the panel ends inside the visible viewport, above an on-screen keyboard | M→ `layout/search-box.test.ts` |

**`ui/shell.test.ts`** — 14 tests, 2.0 s. Problems: testids for screens; `.side` scrollbar gap (83-86); `.tag`;
literal 'Калькулятор наковальни'; raw `localStorage` (recent, 108-113).

| Line | Test | Action |
| --- | --- | --- |
| 6, 11, 16 | (empty library → welcome; stored seed → calculator; About → welcome) | M→ `flows/first-visit.test.ts`; screens by heading (`m.app_title()`, `m.welcome_form_title()`) |
| 21, 29, 37, 42, 52, 63, 89, 100 | (failed load + retry; loading; header seed; storage notice; language switch disabled; newer version notice; pack version; star wide/phone) | M→ `flows/app-shell.test.ts`; retry counted with `network.requests` |
| 71 | the page language and title follow the UI language | M→ `flows/tab-title.test.ts` (exact-copy test) |
| 79 | the side list keeps room for its scrollbar, so it never covers the items | M→ `layout/app-shell.test.ts` |
| 108 | an opened recipe becomes the newest recent item | M→ `flows/search-flow.test.ts` "an opened recipe is the first recent item" (asserted in the empty search panel, not storage) |

**`ui/smoke.test.ts`** — 1 test: D= `flows/first-visit.test.ts` "an empty library opens the welcome screen" (it
mounts the same root).

**`ui/welcome.test.ts`** — 5 tests, 3.6 s: M→ `flows/first-visit.test.ts`; "first seed" (11) proves storage with
`reopenApp`, not raw JSON.

### B4. e2e (`e2e/flow.spec.ts`, 16 tests × 3 projects, 41 run, 7 skipped, 8.85 s)

Problems: no `page.route` (real GitHub API and star count on every desktop render); `withSeed` (291-312) writes
`mc-tfg-anvil:v1:state` with `version: 1` on every navigation, declared mid-file; `test.skip(project)` at 111, 129,
155, 279; project branching at 51-63 and 360-370; `.nav-toggle` (53, 362) and `button[aria-haspopup="dialog"]`
(122) for one button; `button.chip` loops on the class (94-101, 320-321); `page.url()` sync (232-233, 251);
`evaluate(querySelector('[role="dialog"]'))` (217-218, 271-273); real-data ids (`family:tfc_anvil_m_pickaxe_head`
170) and numbers ('74' 394); manual screenshots never compared (78, 102, 107, 397, 410); `playwright.config.ts` has
no `forbidOnly`, `trace`, `reporter`; no type check of `e2e/` at all (no tsconfig includes it).

| Line | Test | Action |
| --- | --- | --- |
| 20 | favourites | M→ `e2e/favourites.spec.ts` "a starred recipe survives a reload and opens from search and the Favourites page" (`openMetals`) |
| 73 | welcome → seed → recipe → mark hits | M→ `e2e/first-visit.spec.ts` (one chip click by name; no class loop; no screenshots) |
| 110 | on a phone the catalog collapses after choosing a recipe, the search stays | M→ `e2e/layout.spec.ts`, tag `@phone` |
| 127 | in russian on a phone the header fits and the menu button is on screen | M→ `e2e/layout.spec.ts`, tag `@phone` |
| 139 | search finds by metal and item on the real data, in both languages | S→ `e2e/search.spec.ts` "search on the real data finds an item in English and in Russian" (copper axe, медный топор) + `unit/data/search-quality.test.ts` "iron shovel" and "tree tap" cases |
| 154 | arrow keys and enter choose a search result | M→ `e2e/search.spec.ts`, tag `@desktop` (now also runs in Firefox desktop) |
| 169 | the search bar stays on screen while scrolling | M→ `e2e/layout.spec.ts` |
| 182 | ctrl+k focuses the search in a real browser | M→ `e2e/search.spec.ts`; the synthetic "л" half D= `components/SearchBox.test.ts` "ctrl+k works on a russian keyboard layout" |
| 206 | the open menu covers the sticky search bar | M→ `e2e/layout.spec.ts` (`elementFromPoint` stays: it is the behaviour) |
| 224 | a shared link opens the same recipe and target in a fresh browser | M→ `e2e/first-visit.spec.ts` with `openFresh()` (routes applied to the new context) |
| 243 | Back after choosing another chain returns to the item | M→ `e2e/history.spec.ts` |
| 258 | renaming and deleting in the menu stay inside the drawer | M→ `e2e/layout.spec.ts` |
| 278 | on a desktop the metals are a left column | M→ `e2e/layout.spec.ts`, tag `@desktop` |
| 314 | scrolling past the chain shows tappable sticky rows with shared progress | M→ `e2e/layout.spec.ts` (one chip click, no loop) |
| 353 | the "not made from this metal" alert stays on screen while scrolling the list | M→ `e2e/layout.spec.ts` (`openMetals`) |
| 380 | crafting chains show the chestplate steps and materials for three shields | M→ `e2e/first-visit.spec.ts` "a chain on the real data…"; target from `gameTarget('12345', 'tfc:anvil/wrought_iron_sheet')` instead of `'74'` |

### B5. Datagen (`tools/datagen/tests`, 51 tests)

| File | Tests | Problems | Action |
| --- | --- | --- | --- |
| `test_extract.py` | 46 | none found (runs in CI after `verify`) | K |
| `test_icons.py` | 5 | none found | K |
| `fixtures/` | — | — | K |

Datagen gets no migration; Part A's level table and the skill cover it.

### B6. Fixtures (`tests/fixtures`)

| File | Problems | Action |
| --- | --- | --- |
| `datasets.ts` | `chainDataset()` cuts copper out of `bloomDataset()` and adds Russian names by a recursive `localize` dictionary that throws on a miss (98-191); `pickerDataset()` gives three goals the output item `tfc:metal/pickaxe_head/copper` (194-216) | R (Task 3) with the builder; same content except the fixed output items and names |
| `game-rules.ts` | none (independent of `src/lib/core` except a type) | K |
| `targets/seed_*.txt` | none (Java oracle, `tools/java-oracle/README.md`) | K |
| `search-eval.json` | no per-query record | K + new `search-eval.ranks.<version>.json` (Task 7) |

### B7. Cross-level duplicates

| Behaviour | Kept at | Removed from |
| --- | --- | --- |
| Target equals the game's | unit `core/target.test.ts` (all 830 lines × 3 seeds) | browser: one flow test (`chain-card` "the target matches the game…"); e2e: the two real-data tests keep their target check because they test the build |
| Search ranking | unit `core/search`, `data/search-quality`, `data/search-eval`, `data/entries` | browser `search-box.test.ts:35, 73` (moved to unit); e2e 139 keeps two queries as a smoke |
| Ctrl+K on the Russian layout ("л") | `components/SearchBox.test.ts` | e2e 190-203 (same synthetic event) |
| Favourite marker in a row | `components/SearchBox.test.ts` (search row) and `components/RecipePicker.test.ts` (picker tile): screen-reader text; visual rows 6 and 9 (look) | the computed-style halves of `picker.test.ts:467` and `search-box.test.ts:453` |
| Back/Forward | browser `flows/address-and-history` (behaviour), unit `share`/`links` (format) | e2e keeps one real `goBack`/`goForward` test (history.spec) |
| 44 px and 360 px | `tests/browser/layout/*`, `e2e/layout.spec.ts` | every behaviour test listed in Appendix 1 under "getBoundingClientRect" |
| App root mounts | every flow | `smoke.test.ts` |

---

## Part C. Coverage map

Every item of AGENTS.md "Behaviour worth knowing" and every user feature, with the test that covers it after this
plan. **New** marks a test this plan adds (task in brackets); everything else is an existing test at its new place.

| Behaviour | Test after the plan |
| --- | --- |
| Tabs share the seed library and favourites; recipe, metal and active seed stay per tab | `state/app-state.test.ts` "a seed added in another tab appears here…", "another tab adds seeds here but never changes this tab's recipe or active seed", "another tab syncs favourites while keeping this tab ui" |
| Favourites: stored goal ids, global, missing ids kept and hidden; toggled only in the card header | `state/app-state.test.ts` "favourites toggle newest first and persist unknown goal ids"; `components/RecipePicker.test.ts` "metal page has no favourites category for $ids"; `flows/chain-card.test.ts` "the star adds and removes the goal from favourites (%s)"; `flows/chain-card.test.ts` "a custom recipe card has no favourite star"; e2e `favourites.spec.ts` |
| Several pack versions; newest unless picked; picking the newest clears the choice | `flows/menu.test.ts` "the pack version switch loads the older data, and picking the newest forgets the choice" (remembered via `reopenApp`) |
| Header and welcome show the dataset's `packVersion` | `flows/app-shell.test.ts` "the header shows the pack version of the loaded data"; `flows/first-visit.test.ts` "the welcome screen shows the data version and the Minecraft version" |
| "(latest)" only when GitHub confirms; a newer release shows a note; no answer claims nothing | `flows/menu.test.ts` ×3 (pack tests); `lib/github.test.ts` ×2 |
| GitHub star button: header ≥ 600 px, in the menu | `flows/app-shell.test.ts` "the header has the GitHub star button on a wide screen, not on a phone"; `flows/menu.test.ts` "the GitHub star button is reachable with Tab inside the menu" |
| Search: names, synonyms, metal names, Russian forms, typos, layout retry, relaxation | unit `core/search`, `data/search-quality`, `data/search-eval`, `data/entries` |
| Search option order, browsed-metal preference, favourite bonus, weak rows hidden | unit `data/search-quality`, `data/search-eval`; `components/SearchBox.test.ts` "among equal matches, items made of the browsed metal come first" |
| SearchBox renders 30 rows, reveals more on scroll or keyboard | `components/SearchBox.test.ts` "large searches render in batches…", "…reveal further results when scrolled" |
| Empty field lists Favourites, then the last eight opened items | `components/SearchBox.test.ts` "an empty field lists recently opened items, after favourites and without repeating them"; **New** `lib/prefs.test.ts` "recent items keep the eight newest, newest first", "reopening a recent item moves it to the front without a duplicate", "a stored list longer than eight shows its first eight", "a malformed stored list counts as empty", "with storage blocked nothing is remembered" [Task 15] |
| Favourites grouped by metal (default on, own key) | `components/RecipePicker.test.ts` "grouped favourites follow metal order…", "grouping pref survives a new picker", "blocked preference storage defaults on and allows toggling" |
| Metal menu Main / All (default Main, own key); open metal stays listed | `components/MetalNav.test.ts` ×4 |
| Metal tier and order | unit `data/select.test.ts`, `data/bundled-dataset.test.ts` |
| A metal page starts with "Making the metal"; plate hint | `components/RecipePicker.test.ts` ×3 Making tests; `flows/chain-card.test.ts` "the plate hint wording (%s)" |
| A metal page shows only its own items; alert names the metal that makes it; the address keeps the choice | `flows/metal-pages.test.ts` (from metal-nav 83, 103, 128); `flows/address-and-history.test.ts` "an item kept on a metal that does not make it has an address, and Back brings it back" |
| The chain card is titled by the item it makes; metal under the title only when the title does not name it | `flows/chain-card.test.ts` ×2 |
| The menu is a modal: focus in, Tab stays inside, page inert, Ctrl+K ignored | `flows/menu.test.ts` ×5; **New** "Escape closes the menu and focus returns to the menu button", "a click on the backdrop closes the menu" [Task 13] |
| The address is the screen's state; every change is a history entry; storage remembers only where the user stopped; link seeds temporary | `flows/address-and-history.test.ts` (history + links), `flows/seed-library.test.ts` (link seeds), unit `lib/share.test.ts`, **New** unit `state/links.test.ts` [Task 7] |
| Work bar: labels, ticks, arrows; follows marked hits; Simple look under its own key | `flows/hit-progress.test.ts` "each work bar follows its marked hits"; `flows/view-settings.test.ts` "the menu switches the work bar to Simple", "the work bar look is remembered"; D6 visual "chain card, standard ruler" |
| Hit order: safest, then Runs/Pairs, default Runs, own key | unit `core/solver.test.ts`, `core/plan-numbers.test.ts`; `flows/view-settings.test.ts` "Pairs changes every plan to the pairs order", "the hit order is remembered" |
| Chain card shows every step in working order with a target per forging | `flows/chain-card.test.ts` "step %i, %s, shows the game target %i", "step %i, %s, is a weld without a target" |
| Quantity stepper updates runs, materials, spares; `n` 1…999 | `flows/chain-card.test.ts` "three shields need six plate runs and twelve ingots", "a quantity above 999 becomes 999", **New** "the card says how many of each step are left over" [Task 11]; `flows/address-and-history.test.ts` "a material count above the address limit opens at 999 and stays on Favourites"; unit `data/chain-view.test.ts` |
| Variants change the route; a goal sibling opens a new goal; `via` only in runtime and the address | `flows/chain-card.test.ts` "choosing a variant rebuilds the earlier steps"; `flows/address-and-history.test.ts` "a goal sibling opens its own address", "quantity and variants are never stored" |
| Hit marks stay in tab memory and clear when seed, goal, quantity, variants or hit order change | `flows/hit-progress.test.ts`: "switching the seed starts the marks over", **New** "opening another goal starts the marks over" [Task 12], "changing the quantity starts the marks over", "choosing a variant starts the marks over", "changing the hit order starts the marks over" |
| Compact sticky card with tappable chips sharing marks | `flows/compact-card.test.ts` ×3; e2e `layout.spec.ts` "scrolling past the chain shows tappable sticky rows with shared progress" |
| Wake lock while a plan is in progress | `lib/wake-lock.test.ts` ×3, **New** "takes the lock again when the page becomes visible again" [Task 1]; `flows/hit-progress.test.ts` "the wake lock is not released between hits"; **New** "finishing the plan releases the wake lock", "closing the card releases the wake lock" [Task 12] |
| Theme auto/light/dark; applied before paint | `lib/theme.test.ts` ×6; `flows/menu.test.ts` "the theme can be set by hand"; **New** e2e `theme.spec.ts` "a stored theme is on the page before any script of the app runs" [Task 16] |
| Locale detection; switching from the menu | `i18n/locale.test.ts` ×2; `flows/app-shell.test.ts` "with storage blocked the language switch is disabled…"; **New** e2e `locale.spec.ts` "choosing Русский in the menu reloads the page in Russian and keeps the screen" [Task 16] |
| Storage blocked, corrupt, newer, migration | `state/storage.test.ts` ×9, unit `state/storage.test.ts` ×3, `state/app-state.test.ts` "when another tab writes a newer version, this tab stops saving"; `flows/app-shell.test.ts` notices |
| Router: `#/welcome`, everything else is the calculator | `flows/first-visit.test.ts` "the about link opens the welcome screen even with seeds", **New** "an unknown route opens the calculator", "#/welcome without seeds shows the seed form" [Task 13] |
| Accessibility as a whole | **New** e2e `a11y.spec.ts` (axe, A10: seven screens × two theme/locale pairs × three projects) [Task 16] |
| Search picks open the item's metal page (SearchBox moves the page itself) | **New** `flows/search-flow.test.ts` ×6 (bronze item, Enter from another metal, metal query, keyboard favourite, standalone recipe with a metal, first recent item) [Task 9] |
| A drawer never outlives its page | **New** `flows/metal-pages.test.ts` "leaving the calculator with the metals drawer open takes the drawer away" (D9) [Task 6]; `setup.ts` fails any test that leaves a node in `<body>` [Task 1] |
| Mobile first: 360 px, 44 px, nothing only on hover | `tests/browser/layout/*` [Task 14], **New** `layout/touch-targets.test.ts` (twelve states × 44 px and overflow) [Task 14], e2e `layout.spec.ts`; hover: D6 visual shows the hovered and unhovered state side by side; "nothing only on hover" has no automatic check (no hover-only content exists: the twelve `:hover` rules in `src` change only borders, backgrounds, a filter and a text decoration) |
| Data generator | `tools/datagen/tests` (51) |
| Target formula | unit `core/target.test.ts` (game fixtures) |

---

## Part D. Decisions for the owner

Product changes are listed first; each has a user-visible reason and a fallback that keeps the plan complete.
Task 6 implements D1–D4 only if approved, and D9 (a bug fix) unless the owner stops it; every later task names what
it does under the fallback.

**Decided (2026-12-27):** the owner delegated these decisions ("без утверждений, просто делай хорошо и правильно как
надо"); every recommendation below is adopted. D1–D4, D6, D7, D8 and D9 are approved, so every task takes its
approved branch, never the "If rejected" column. D5 is approved as its own small plan, written and executed after
Task 18; until it lands, Task 16's axe spec skips exactly the two rules it names.

| # | Decision | Recommendation | Why (user-visible) | If rejected |
| --- | --- | --- | --- | --- |
| D1 | A hit chip says whether it is done: `aria-pressed="true"` when all its hits are marked, `"mixed"` when some are, `"false"` otherwise (`PlanChips.svelte:44-52`) | Approve | a screen-reader user hears which hits are done (WCAG 4.1.2: state must be programmatic); today it is only the `done` class | `isMarked()` reads the class in one support helper; testid `chip` stays allowlisted |
| D2 | The hit plan is a named group: `role="group" aria-label={m.chain_hit_plan()}` on `.seq`; new key `chain_hit_plan` = en "Hit plan", ru "План ударов" | Approve | screen readers announce "Hit plan, group" before the chips | `hitPlan(step)` returns the step itself; chips found by `chips(step)` = `step.getByTestId('chip')` |
| D3 | Variant switches are named groups: `role="group"` on both `.variants` blocks (`ChainCard.svelte:234`, `:248`), `aria-label={m.chain_variants()}`; new key `chain_variants` = en "Variants", ru "Варианты" | Approve | the pressed variant is announced inside a named group | variants found as `step.getByRole('button', { pressed: true })` within the step |
| D4 | The chain card is named by its title: `aria-labelledby` on `<article data-testid="chain">` pointing at the card title (`ChainCard.svelte`, card-title `<b>` gets an `id`) | Approve | screen-reader article navigation says which item the card is for | `chainCard()` returns `page.getByTestId('chain')`; `chain` stays allowlisted |
| D5 | Fix the accessibility violations axe finds today (measured with axe-core 4.14.1 on the build of `305fc5b`, the matrix of Task 16: welcome, metal page, chain card, Favourites, open menu, open search, phone drawer; light/en and dark/ru; phone, desktop and Firefox): `color-contrast` on category headings (`.cat h4`, `h4 > .n`: metal page, open search, chain card, drawer) and on chip repeat counts (`.x`, light theme, chain card); `label-content-name-mismatch` on the Quantity button (its visible text is the number). Welcome, Favourites and the open menu have none | Approve as its own small plan (colours and label copy are design choices this plan does not make) | low-vision users read the counts and headings; voice-control users can say the visible label | `e2e/a11y.spec.ts` skips exactly `color-contrast` and `label-content-name-mismatch` on the four screens that show them, with a comment naming D5; every other rule runs on every screen (the same file under both outcomes until D5's fix lands) |
| D6 | Visual regression with `toHaveScreenshot` in a Docker-pinned project `visual` and a separate CI job; computed-style tests deleted | Approve | refactoring CSS no longer breaks behaviour tests, and real look regressions are caught | the computed-style tests move unchanged into `tests/browser/style/` (the only folder where `getComputedStyle` is allowed) and the manual `test-results/*.png` screenshots stay as an artifact |
| D7 | `search-eval` checks every judged query ("no query ranks lower than recorded") against committed rank snapshots instead of "within one point of the aggregate"; AGENTS.md line changes accordingly | Approve | a search regression shows the query that got worse | `search-eval.test.ts` stays as it is (the aggregate thresholds); no rank files, helper or script (Task 7) |
| D8 | No coverage tool (`@vitest/coverage-v8`) now | Approve (this plan maps coverage by reading; a tool adds a dependency and a CI step for little gain at this size) | — | add `@vitest/coverage-v8@~5.1.2` with `npm run coverage`, report only, no threshold |
| D9 | Bug fix: a side drawer removes itself when its page goes away. `SideDrawer.svelte` moves its root to `<body>` on mount and never takes it back, so leaving the calculator with the phone metals drawer open (Back to `#/welcome`) leaves the drawer over the welcome screen, and it catches every tap. Fix: `root?.remove()` first in the `onMount` cleanup (three lines, Task 6). Found by this plan's `setup.ts` leftover check; reproduced in both browsers | Approve (AGENTS.md rule 5: a bug fix with its regression test) | after Back, the welcome screen can be used | the regression test is written as `test.fails` with the same `// Regression:` line, and `layout/touch-targets.test.ts` closes the drawer with Escape in its drawer rows |

Not adopted: Vitest 5.1.2's `toMatchAriaSnapshot` (experimental) could replace some `names()` order checks without
`dom-accessibility-api`; its name algorithm is Vitest's own and its format is new, so this plan keeps `names()` and
leaves the snapshot matcher for a later change once it is stable.

---

## Part E. Tasks

Order: infrastructure (Tasks 1–4), the rules and the skill (Tasks 4–5), product changes (Task 6), migrations
(Tasks 7–16), visual (Task 17), tightening (Task 18). The tasks run strictly in this order, one at a time: several
migration tasks edit the same legacy files (`picker.test.ts` 8, 10; `card.test.ts` 10–14; `chain.test.ts` 11–14;
`search-box.test.ts` 9, 14), and each later task uses the helpers and files of the earlier ones.

**Looks in migrations.** A test whose subject is a look (computed colour, outline, `::before`, inline background
position, hover veil, position in a row) moves unchanged — only imports fixed and its `try/finally` for theme or
viewport removed — into `tests/browser/style/<area>.test.ts` in its migration task. Task 17 replaces the `style/`
folder with screenshots if D6 is approved; otherwise `style/` stays as the one place for computed styles. Part B
names each such test's final place. Every task ends green on all four commands:

```bash
npm run verify && python3 -m unittest discover -s tools/datagen/tests && npm run build && npm run e2e
```

Expected tail of a green run: Vitest `Test Files  N passed`, unittest `OK`, Vite `✓ built`, Playwright `N passed`
with `0 failed`. A task that moves tests also ends with **"Account for every old test"**: for each line of the
source file's table in Part B, `grep -n "<new test name>" <destination>` finds the test, or the commit message
names the duplicate it was deleted for.

The **legacy list** (Task 4) is the set of files the strict lint blocks ignore. Each task that empties or deletes
a file removes it from `LEGACY` in `eslint.config.js` in the same commit.

### Task 1: Browser isolation and network routing

**Files:**
- Create: `tests/browser/support/network.ts`, `tests/browser/support/wake-lock.ts`, `tests/browser/support/document.ts`,
  `tests/browser/support/network.test.ts`, `tests/browser/support/wake-lock.test.ts`, `tests/browser/support/document.test.ts`
- Move: `tests/browser/helpers.ts` → `tests/browser/support/render.ts`; `tests/browser/storage.ts` →
  `tests/browser/support/block-storage.ts`
- Modify: `tests/browser/setup.ts`; imports in `tests/browser/ui/{card,chain-compact,chain,extras,history,links,menu,metal-nav,picker,search-box,shell,smoke,welcome}.test.ts`
  and `tests/browser/{lib/theme,state/seeds,state/storage}.test.ts`; `tests/browser/ui/shell.test.ts:21-35`;
  `tests/browser/ui/metal-nav.test.ts:84-87,104-107,138-141`; `tests/browser/ui/menu.test.ts:175-190`;
  `tests/browser/ui/extras.test.ts:55-58`; `tests/browser/state/github.test.ts`; `tests/browser/ui/card.test.ts:8-10,122-132`;
  `tests/browser/lib/wake-lock.test.ts` (rewritten)

**Interfaces:**
- Produces: `NetworkRoutes`, `NetworkLog`, `routeNetwork(routes: NetworkRoutes): NetworkLog` (A7);
  `installNetwork(): void` and `unexpectedRequests(): readonly string[]` (used only by `setup.ts`);
  `FakeWakeLock`, `installFakeWakeLock(): FakeWakeLock`, `wakeLock(): FakeWakeLock`, `settleWakeLock(): Promise<void>`;
  `resetDocument(): void` (theme attribute removed, `lang` and `title` back to the values at setup load, hash
  cleared with `history.replaceState`; there is no `theme-color` meta to reset: neither the Vitest page nor the app
  has one, `git grep -n theme-color -- src index.html` finds nothing);
  `Setup` gains `network?: NetworkRoutes` and loses `fetch`; `renderApp`/`renderWith` results gain
  `network: NetworkLog`; both dispose their stores with `onTestFinished(() => stores.appState.dispose())`.
  `prepare()` writes `createdAt: '2026-01-01T00:00:00.000Z'` instead of `'x'`.

Every file of this task was written and run in a clone of `305fc5b` on the planning machine; the code blocks below
are those files.

- [ ] **Step 1: Write the failing infrastructure tests**

`tests/browser/support/network.test.ts`:

```ts
import { UPSTREAM_URL } from '../../../src/lib/github'
import { minimalDataset } from '../../fixtures/datasets'
import { routeNetwork } from './network'

test('a dataset address answers with the routed dataset', async () => {
  const d = { ...minimalDataset(), packVersion: '9.9.9' }
  routeNetwork({ dataset: d })
  const res = await fetch(`${import.meta.env.BASE_URL}data/0.13.21/dataset.json`)
  expect((await res.json()).packVersion).toBe('9.9.9')
})

test('the pack release answers 403 unless a release is routed', async () => {
  routeNetwork({})
  expect((await fetch(UPSTREAM_URL)).status).toBe(403)
  routeNetwork({ upstream: '0.13.22' })
  expect(await (await fetch(UPSTREAM_URL)).json()).toEqual({ tag_name: '0.13.22' })
})

test('the log lists every request in order', async () => {
  const log = routeNetwork({})
  await fetch(UPSTREAM_URL)
  await fetch(`${import.meta.env.BASE_URL}data/0.13.19/dataset.json`)
  expect(log.requests).toEqual([UPSTREAM_URL, `${import.meta.env.BASE_URL}data/0.13.19/dataset.json`])
})

test.fails('a request nothing answers fails the test, even when the app catches the error', async () => {
  await expect(fetch('https://example.com/')).rejects.toThrow('unexpected request https://example.com/')
})
```

`tests/browser/support/wake-lock.test.ts`:

```ts
import { holdWakeLock } from '../../../src/lib/wake-lock'
import { settleWakeLock, wakeLock } from './wake-lock'

test('a granted lock counts as held until it is released', async () => {
  holdWakeLock(true)
  await expect.poll(() => wakeLock().held).toBe(true)
  await settleWakeLock()
  expect(wakeLock()).toMatchObject({ requests: 1, releases: 1, held: false })
})
```

`tests/browser/support/document.test.ts`:

```ts
import { resetDocument } from './document'

test('resetDocument removes the theme and restores the language, title and hash', () => {
  const before = { lang: document.documentElement.lang, title: document.title }
  document.documentElement.dataset.theme = 'dark'
  document.documentElement.lang = 'ru'
  document.title = 'changed'
  history.replaceState(null, '', '#/fav')
  resetDocument()
  expect(document.documentElement.dataset.theme).toBeUndefined()
  expect({ lang: document.documentElement.lang, title: document.title }).toEqual(before)
  expect(location.hash).toBe('')
})
```

None of the three has a conditional or an assertion-free test, so Task 4's lint (which covers
`tests/browser/support/*.test.ts`) accepts them as they are.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run --project browser tests/browser/support`
Expected: FAIL, `Failed to resolve import "./network"` (and `./wake-lock`, `./document`).

- [ ] **Step 3: Implement the three support modules**

`tests/browser/support/network.ts` (it guards `fetch` only: the app makes no XHR and loads no remote `<img>` or
`<script>`; the star button is faked in `setup.ts`):

```ts
/** The browser suite's only network: routed answers for the dataset and the pack release; anything else fails the test. */
import { UPSTREAM_URL } from '../../../src/lib/github'
import type { Dataset } from '../../../src/lib/data/schema'
import { minimalDataset } from '../../fixtures/datasets'

export interface NetworkRoutes {
  /** `<base>data/<version>/dataset.json`; default minimalDataset() for every version */
  dataset?: Dataset | ((packVersion: string) => Dataset | Response | Promise<Dataset | Response>)
  /** UPSTREAM_URL: a tag answers `{ tag_name }`, null (default) answers 403, a function answers itself */
  upstream?: string | null | (() => Response | Promise<Response>)
}
export interface NetworkLog {
  /** every URL fetched since routeNetwork, in order */
  readonly requests: readonly string[]
}

const DATASET = /\/data\/([^/]+)\/dataset\.json$/
let routes: NetworkRoutes = {}
let log: string[] = []
let stray: string[] = []

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

async function answer(url: string): Promise<Response> {
  const data = DATASET.exec(url)
  if (data) {
    const d = routes.dataset ?? minimalDataset()
    const got = typeof d === 'function' ? await d(data[1]!) : d
    return got instanceof Response ? got : json(got)
  }
  if (url === UPSTREAM_URL) {
    const u = routes.upstream ?? null
    if (typeof u === 'function') return u()
    return u === null ? json({}, 403) : json({ tag_name: u })
  }
  stray.push(url)
  throw new TypeError(`unexpected request ${url}`)
}

/** setup.ts only: a fresh fetch before every test. */
export function installNetwork(): void {
  routes = {}
  log = []
  stray = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      log.push(url)
      return answer(url)
    }),
  )
}

/** setup.ts only: what nothing answered in this test. */
export const unexpectedRequests = (): readonly string[] => stray

/** Replaces the routes and starts a new log. */
export function routeNetwork(next: NetworkRoutes): NetworkLog {
  routes = next
  log = []
  const mine = log
  return {
    get requests() {
      return mine
    },
  }
}
```

`tests/browser/support/wake-lock.ts`:

```ts
/** A fake Screen Wake Lock: counts requests and releases. */
import { holdWakeLock } from '../../../src/lib/wake-lock'

export interface FakeWakeLock {
  readonly requests: number
  readonly releases: number
  /** a lock is granted and not released */
  readonly held: boolean
}

let current = { requests: 0, releases: 0, held: false }

/** setup.ts only. */
export function installFakeWakeLock(): FakeWakeLock {
  const state = { requests: 0, releases: 0, held: false }
  current = state
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async () => {
        state.requests++
        state.held = true
        let released = false
        return {
          release: async () => {
            if (released) return
            released = true
            state.releases++
            state.held = false
          },
        }
      },
    },
  })
  return state
}

export const wakeLock = (): FakeWakeLock => current

/** setup.ts only: drop a lock a test left held, and wait until the module has let it go. */
export async function settleWakeLock(): Promise<void> {
  holdWakeLock(false)
  await expect.poll(() => current.held).toBe(false)
}
```

`tests/browser/support/document.ts`:

```ts
/** Puts back what the App changes on the document itself. */
const lang = document.documentElement.lang
const title = document.title

export function resetDocument(): void {
  delete document.documentElement.dataset.theme
  document.documentElement.lang = lang
  document.title = title
  history.replaceState(null, '', location.pathname + location.search)
}
```

- [ ] **Step 4: Rewrite `tests/browser/setup.ts`**

```ts
import '../../src/app.css'
import { page } from 'vitest/browser'
import { cleanup } from 'vitest-browser-svelte'
import { restoreStorage } from './support/block-storage'
import { resetDocument } from './support/document'
import { installNetwork, unexpectedRequests } from './support/network'
import { installFakeWakeLock, settleWakeLock } from './support/wake-lock'

// github-buttons draws the star into a closed shadow root and asks api.github.com for the count; the fake keeps
// the closed shadow root (the menu's Tab-trap regression depends on it) and asks nothing.
vi.mock('github-buttons', () => ({
  render: (_options: unknown, done: (el: HTMLElement) => void) => {
    const host = document.createElement('span')
    host.style.cssText = 'display:inline-block;width:76px;height:28px'
    const link = document.createElement('a')
    link.href = 'https://github.com/'
    link.textContent = 'Star'
    host.attachShadow({ mode: 'closed' }).append(link)
    done(host)
  },
}))

const DESKTOP = [1280, 800] as const
await page.viewport(...DESKTOP)
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
/** what <body> holds before any test: the runner's own nodes */
const runnerNodes = new Set(document.body.children)

beforeEach(() => {
  localStorage.clear()
  installNetwork()
  installFakeWakeLock()
})

afterEach(async () => {
  // unmount first: vitest-browser-svelte would only do it in the next test's beforeEach, after the resets below
  cleanup()
  // a node the App moved to <body> (a drawer) outlives the unmount; it would cover the next test's page
  const leftovers = [...document.body.children].filter((el) => !runnerNodes.has(el))
  leftovers.forEach((el) => el.remove())
  const stray = [...unexpectedRequests()]
  await settleWakeLock()
  restoreStorage()
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else delete (navigator as { clipboard?: unknown }).clipboard
  if (window.innerWidth !== DESKTOP[0] || window.innerHeight !== DESKTOP[1]) await page.viewport(...DESKTOP)
  resetDocument()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.scrollTo(0, 0)
  expect(stray, 'requests that no route answers').toEqual([])
  expect(
    leftovers.map((el) => el.outerHTML.slice(0, 80)),
    'nodes left in <body> after the App was unmounted',
  ).toEqual([])
})
```

Why each line is there:
- `cleanup()` first: `vitest-browser-svelte` unmounts only in the next test's `beforeEach`, so without it the App
  would still be mounted while the resets below run and `vi.unstubAllGlobals()` puts the real `fetch` back.
- `runnerNodes` and `leftovers`: a node the App moved to `<body>` outlives the unmount (the metals drawer does,
  D9) and would cover the next test's page; the guard removes it and fails the test that left it, so the failure
  names the cause instead of cascading. Today's suite leaves nothing (checked: the whole suite passes with the
  guard and the unfixed drawer); a test that adds its own node to `<body>` removes it in a file-level `afterEach`
  (it runs before this one).
- The `github-buttons` fake: without the host's `width`/`height` the two "star button is visible" tests fail
  because the host is 0 px high.

- [ ] **Step 5: Move the helpers and route the tests that stubbed `fetch`**

- `git mv tests/browser/helpers.ts tests/browser/support/render.ts`,
  `git mv tests/browser/storage.ts tests/browser/support/block-storage.ts`; fix the imports in the 16 files listed
  under Files (`'../helpers'` → `'../support/render'`, `'../storage'` → `'../support/block-storage'`,
  `'./storage'` → `'./support/block-storage'` in `setup.ts`).
- `tests/browser/support/render.ts` becomes (Task 4 adds nothing to it; `reopenApp` is here already):

```ts
/** Rendering helpers for the browser suite: every render gets fresh app state, read from fresh storage. */
import type { Component } from 'svelte'
import { render, type RenderResult } from 'vitest-browser-svelte'
import App from '../../../src/App.svelte'
import type { Dataset } from '../../../src/lib/data/schema'
import { STATE_KEY, emptyState, type StoredState } from '../../../src/lib/state/storage'
import { STORES_KEY, createStores, type Stores } from '../../../src/lib/state/stores.svelte'
import { routeNetwork, type NetworkLog, type NetworkRoutes } from './network'

export interface SetupBase {
  /** keep existing storage to simulate a reload */
  keepStorage?: boolean
  /** seeds in the library; the first is active */
  seeds?: { input: string; name?: string }[]
  /** the address hash when the app starts */
  hash?: string
  locale?: 'en' | 'ru'
  /** stored state merged over emptyState() */
  stored?: Partial<StoredState>
}
export interface Setup extends SetupBase {
  /** the dataset every version's address answers with (default minimalDataset()); ignored when `network` is given */
  dataset?: Dataset
  /** every route of the network, for tests about loading, versions and the pack release */
  network?: NetworkRoutes
}
export type AppScreen = RenderResult<typeof App> & { stores: Stores; network: NetworkLog }
export type ComponentScreen = RenderResult<Component> & { stores: Stores; network: NetworkLog }

/** Storage, data and address as given, then fresh state read from them. */
export function prepare(opts: Setup = {}): { stores: Stores; network: NetworkLog } {
  if (!opts.keepStorage) localStorage.clear()
  if (!opts.keepStorage || opts.locale) localStorage.setItem('PARAGLIDE_LOCALE', opts.locale ?? 'en')
  if (opts.seeds?.length || opts.stored) {
    const s = { ...emptyState(), ...opts.stored }
    if (opts.seeds?.length) {
      s.seeds = opts.seeds.map((x, i) => ({
        id: `s${i}`,
        name: x.name ?? '',
        input: x.input,
        createdAt: '2026-01-01T00:00:00.000Z',
      }))
      s.activeSeedId = 's0'
    }
    localStorage.setItem(STATE_KEY, JSON.stringify(s))
  }
  const network = routeNetwork(opts.network ?? { dataset: opts.dataset })
  // set the hash without a stale App seeing it, then tell the router
  history.replaceState(null, '', location.pathname + location.search + (opts.hash ?? ''))
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  const stores = createStores()
  onTestFinished(() => stores.appState.dispose())
  return { stores, network }
}

let last: AppScreen | undefined

/** The whole app, with its state handed in so the test can look at it. */
export async function renderApp(opts: Setup = {}): Promise<AppScreen> {
  const { stores, network } = prepare(opts)
  const screen = await render(App, { props: { stores } })
  last = { ...screen, stores, network }
  return last
}

/** A reload: unmounts the last App and renders it again from what it stored. */
export async function reopenApp(opts: Omit<Setup, 'keepStorage'> = {}): Promise<AppScreen> {
  await last?.unmount()
  return renderApp({ ...opts, keepStorage: true })
}

/** One component, with app state in its context as App would provide it. */
export async function renderWith<P extends Record<string, unknown>>(
  C: Component<P>,
  props: P,
  opts: Setup = {},
): Promise<ComponentScreen> {
  const { stores, network } = prepare(opts)
  const screen = await render(C, {
    props,
    context: new Map<unknown, unknown>([[STORES_KEY, stores]]),
  } as never)
  return { ...(screen as unknown as RenderResult<Component>), stores, network }
}

/**
 * Counts new history entries from now on: pushState calls plus hash navigations (each fires hashchange; replaceState
 * fires nothing). history.length cannot be used: Chromium caps it at 50, and test files share one window.
 */
export function countHistoryEntries(): () => number {
  const push = vi.spyOn(history, 'pushState')
  let hashes = 0
  const onHash = () => hashes++
  window.addEventListener('hashchange', onHash)
  onTestFinished(() => window.removeEventListener('hashchange', onHash))
  return () => push.mock.calls.length + hashes
}
```

  `Setup` is one interface, not a union of `dataset` and `network`: a union breaks the `...more` spreads of
  `history.test.ts:38-46` under `svelte-check`. When both are given, `network` wins.
- `shell.test.ts:21-35`:

```ts
test('a failed data load shows an error with a working retry', async () => {
  const screen = await renderApp({
    seeds: [{ input: '1' }],
    network: { dataset: () => Promise.reject(new TypeError('offline')) },
  })
  await expect.element(screen.getByText('Could not load the recipe data.')).toBeInTheDocument()
  await screen.getByRole('button', { name: 'Retry' }).click()
  await expect.poll(() => screen.network.requests.filter((u) => u.endsWith('/dataset.json')).length).toBe(2)
})

test('a loading indicator shows while the data loads', async () => {
  const screen = await renderApp({
    seeds: [{ input: '1' }],
    network: { dataset: () => new Promise<Response>(() => {}) },
  })
  await expect.element(screen.getByText('Loading recipes…')).toBeInTheDocument()
})
```

  (The log also holds the pack-release request the app makes, hence the `dataset.json` filter.)
- `metal-nav.test.ts:86, 106, 140`: `fetch: vi.fn(async () => new Response(JSON.stringify(navDataset())))` →
  `dataset: navDataset()`, and at 140 `dataset: d`.
- `menu.test.ts:175-188`: delete `packFetch`; `openPackSwitch(upstream)` renders with
  `renderApp({ seeds: [{ input: '1' }], network: { dataset: (v) => ({ ...minimalDataset(), packVersion: v }), upstream } })`.
- `extras.test.ts:55-58`: the `vi.stubGlobal('fetch', …)` that answers the reload becomes
  `routeNetwork({ dataset: updated })` (import from `'../support/network'`). The file's top-level
  `fetch` of `data/0.13.19/dataset.json` (line 7) runs at import, before `setup.ts` installs the routed `fetch`, so
  it still works until Tasks 11 and 13 move the file onto `chainDataset()`.
- `state/github.test.ts` becomes:

```ts
import { UPSTREAM_KEY, UPSTREAM_URL, latestPackVersion } from '../../../src/lib/github'
import { routeNetwork } from '../support/network'

test('the latest release is asked once and kept for six hours', async () => {
  const log = routeNetwork({ upstream: '0.13.21' })
  expect(await latestPackVersion(1000)).toBe('0.13.21')
  expect(await latestPackVersion(1000 + 5 * 3600_000)).toBe('0.13.21')
  expect(log.requests.filter((u) => u === UPSTREAM_URL)).toHaveLength(1)
  routeNetwork({ upstream: '0.13.22' })
  expect(await latestPackVersion(1000 + 7 * 3600_000)).toBe('0.13.22')
})

test('a failed or odd answer keeps the last known version, or claims nothing', async () => {
  routeNetwork({ upstream: null })
  expect(await latestPackVersion(0)).toBeNull()
  routeNetwork({ upstream: 'nightly-build' })
  expect(await latestPackVersion(0)).toBeNull()
  localStorage.setItem(UPSTREAM_KEY, JSON.stringify({ value: '0.13.21', checkedAt: 0 }))
  routeNetwork({ upstream: () => Promise.reject(new TypeError('offline')) })
  expect(await latestPackVersion(10 * 3600_000)).toBe('0.13.21')
})
```

- `card.test.ts:8-10`: delete the `vi.mock` of the wake lock and its `vi.hoisted`; import `wakeLock` from
  `'../support/wake-lock'`; `card.test.ts:122-132` becomes:

```ts
test('the wake lock is not released between hits', async () => {
  // Regression (review M-3): every chip tap released and re-requested the screen lock.
  const app = await openPickaxe()
  const chips = app.getByTestId('chip')
  await chips.first().click()
  await expect.poll(() => wakeLock().held).toBe(true)
  await chips.nth(1).click()
  await expect.poll(() => wakeLock()).toMatchObject({ requests: 1, releases: 0 })
})
```

- `lib/wake-lock.test.ts` is rewritten on the fake. It keeps its three tests (missing API, request and release,
  asking twice) and gains one the module has no test for (it takes the lock again when the page becomes visible):

```ts
import { holdWakeLock } from '../../../src/lib/wake-lock'
import { wakeLock } from '../support/wake-lock'

test('does nothing where the API is missing', () => {
  // Chromium has the API: hide it, as older Safari and Firefox do (setup.ts installs the fake again next test)
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined })
  expect(() => holdWakeLock(true)).not.toThrow()
})

test('requests a screen lock while active and releases it after', async () => {
  holdWakeLock(true)
  await expect.poll(() => wakeLock().held).toBe(true)
  holdWakeLock(false)
  await expect.poll(() => wakeLock()).toMatchObject({ held: false, requests: 1, releases: 1 })
})

test('asking twice keeps a single lock', async () => {
  holdWakeLock(true)
  holdWakeLock(true)
  await expect.poll(() => wakeLock().held).toBe(true)
  await expect.poll(() => wakeLock().requests).toBe(1)
})

test('takes the lock again when the page becomes visible again', async () => {
  holdWakeLock(true)
  await expect.poll(() => wakeLock().requests).toBe(1)
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  onTestFinished(() => {
    Reflect.deleteProperty(document, 'visibilityState')
  })
  document.dispatchEvent(new Event('visibilitychange'))
  await expect.poll(() => wakeLock().requests).toBe(2)
})
```

- [ ] **Step 6: Run everything**

Run: `npx vitest run --project browser`
Expected: `Tests  532 passed | 2 expected fail (534)`: the 520 old tests, 5 new passing support tests × 2 browsers
(three in `network.test.ts`, one each in `wake-lock.test.ts` and `document.test.ts`), the new wake-lock
visibility test × 2, and the `test.fails` × 2; no `requests that no route answers` and no
`nodes left in <body>` failure. Then the four commands of Part E.

- [ ] **Step 7: Commit**

```bash
git add tests/browser
git commit -m "test(browser): route the network, fake the star button and the wake lock, reset the page after each test"
```

### Task 2: e2e infrastructure

**Files:**
- Create: `e2e/support/test.ts`, `e2e/support/app.ts`, `e2e/support/messages.ts`, `e2e/support/network.spec.ts`,
  `e2e/support/app.spec.ts`, `tsconfig.e2e.json`
- Modify: `e2e/flow.spec.ts` (imports, `withSeed` removed, tags instead of `test.skip`), `playwright.config.ts`,
  `package.json` (`check` script), `.github/workflows/deploy.yml` (run `npm run e2e`, upload `playwright-report/`),
  `AGENTS.md` (CI section: the artifact's new name)

**Interfaces:**
- Produces (`e2e/support/test.ts`): `test` = `base.extend<{ appLocale: 'en' | 'ru'; upstream: string | null; network: string[] }>`
  where `appLocale` (option, default `'en'`) is written to `localStorage.PARAGLIDE_LOCALE` once per tab (it is not
  called `locale`: that name is Playwright's own context option, which would change `navigator.language`),
  `upstream` (option, default `null`) answers `UPSTREAM_URL`, and `network` (auto) installs `routeE2e(context, upstream)`
  and fails the test if any request to another host was made; `expect` re-exported;
  `STAR_API`; `routeE2e(context: BrowserContext, upstream: string | null): Promise<string[]>` and
  `setLocale(context: BrowserContext, locale: 'en' | 'ru'): Promise<void>` (exported for `openFresh`).
- Produces (`e2e/support/app.ts`): `asReturningUser(page: Page, state?: Partial<StoredState>): Promise<void>`;
  `openFresh(browser: Browser, info: TestInfo, locale?: 'en' | 'ru'): Promise<{ page: Page; close(): Promise<void> }>`
  (a context with the test project's `baseURL`, viewport, user agent, scale, `isMobile` and `hasTouch`, so a phone
  test's fresh page is a phone; `close()` fails on a stray request of the fresh context); `openMetals(page: Page, project: string, current: string, locale?: 'en' | 'ru'): Promise<Locator>`;
  `expectNoHorizontalOverflow(page: Page): Promise<void>`; `gameTarget(seed: string, recipeId: string): number`.
- Produces (`e2e/support/messages.ts`): `msg(key, params?, locale?)` over `messages/<locale>.json`. Paraglide's
  `messages.js` cannot be imported in Playwright (it imports a `virtual:` module). Plural messages (`search_found`,
  `search_metals`, `chain_welds`, `chain_spare`, `chain_variant`) are objects, not strings: `msg` throws for them.

Every file below was written and run in a clone of `305fc5b` on the planning machine (`tsc -p tsconfig.e2e.json`
exit 0, `npx eslint e2e` clean, `npx playwright test e2e/flow.spec.ts e2e/support` → 63 passed).

- [ ] **Step 1: Write the failing guard tests**

`e2e/support/network.spec.ts`:

```ts
import { UPSTREAM_URL } from '../../src/lib/github.ts'
import { expect, STAR_API, test } from './test.ts'

test.fail('a request to another site fails the test', async ({ page }) => {
  await page.goto('./')
  const answer = page.evaluate(() =>
    fetch('https://example.com/').then(
      () => 'answered',
      () => 'refused',
    ),
  )
  await expect(answer).resolves.toBe('refused')
})

test('the pack release answers 403 by default', async ({ page }) => {
  await page.goto('./')
  expect(await page.evaluate(async (url) => (await fetch(url)).status, UPSTREAM_URL)).toBe(403)
})

test('the star count answers 7', async ({ page }) => {
  await page.goto('./')
  expect(
    await page.evaluate(async (url) => (await (await fetch(url)).json()).stargazers_count, STAR_API),
  ).toBe(7)
})

test.describe('with a newer release upstream', () => {
  test.use({ upstream: '0.13.99' })

  test('the pack release answers with that tag', async ({ page }) => {
    await page.goto('./')
    const tag = await page.evaluate(async (url) => (await (await fetch(url)).json()).tag_name, UPSTREAM_URL)
    expect(tag).toBe('0.13.99')
  })
})
```

`e2e/support/app.spec.ts`:

```ts
import { asReturningUser, openFresh, openMetals } from './app.ts'
import { msg } from './messages.ts'
import { expect, test } from './test.ts'

test('openMetals shows the metal list from a recipe page', async ({ page }, info) => {
  await asReturningUser(page)
  await page.goto('./#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  const metals = await openMetals(page, info.project.name, 'Copper')
  await expect(metals.getByRole('button', { name: /^Bronze/ })).toBeVisible()
})

test('openMetals shows the metal list from a metal page', async ({ page }, info) => {
  await asReturningUser(page)
  await page.goto('./#/m/bronze?seed=1')
  const metals = await openMetals(page, info.project.name, 'Bronze')
  await expect(metals.getByRole('button', { name: /^Copper/ })).toBeVisible()
})

test('openFresh opens the same device with nothing stored', async ({ browser }, info) => {
  const fresh = await openFresh(browser, info)
  await fresh.page.goto('./')
  // nothing stored: the app starts at the welcome screen
  await expect(fresh.page.getByRole('heading', { name: msg('welcome_form_title') })).toBeVisible()
  expect(fresh.page.viewportSize()).toEqual(info.project.use.viewport)
  await fresh.close()
})
```

`src/lib/github.ts` and `src/lib/state/storage.ts` import nothing, so Playwright loads them by their `.ts` path.

- [ ] **Step 2: Run them to see them fail**

Run: `npm run build && npx playwright test e2e/support`
Expected: FAIL, `Cannot find module './test.ts'`.

- [ ] **Step 3: Implement `e2e/support/test.ts`, `app.ts`, `messages.ts`**

`e2e/support/test.ts`. Playwright tries the route registered **last** first, so the catch-all is registered first
and the two GitHub answers after it (registered the other way round, the catch-all swallows the star request:
checked on the planning machine):

```ts
/** The e2e test object: every test routes GitHub and fails on a request to any other site. */
import { test as base, expect, type BrowserContext } from '@playwright/test'
import { UPSTREAM_URL } from '../../src/lib/github.ts'

export const STAR_API = 'https://api.github.com/repos/Demetri0/mc-tfg-anvil'

/**
 * Routes a context. Playwright tries the route registered last first, so the catch-all goes in first and the two
 * GitHub answers after it. Returns the requests the catch-all aborted.
 */
export async function routeE2e(context: BrowserContext, upstream: string | null): Promise<string[]> {
  const stray: string[] = []
  await context.route(
    (url) => url.hostname !== 'localhost',
    (route) => {
      stray.push(route.request().url())
      return route.abort()
    },
  )
  await context.route(STAR_API, (route) =>
    route.fulfill({ json: { stargazers_count: 7, html_url: 'https://github.com/Demetri0/mc-tfg-anvil' } }),
  )
  await context.route(UPSTREAM_URL, (route) =>
    upstream ? route.fulfill({ json: { tag_name: upstream } }) : route.fulfill({ status: 403, json: {} }),
  )
  return stray
}

/** The UI language, written once per tab so a reload keeps what the app saved. */
export async function setLocale(context: BrowserContext, locale: 'en' | 'ru'): Promise<void> {
  await context.addInitScript((l) => {
    if (sessionStorage.getItem('e2e:locale')) return
    sessionStorage.setItem('e2e:locale', '1')
    localStorage.setItem('PARAGLIDE_LOCALE', l)
  }, locale)
}

export const test = base.extend<{ appLocale: 'en' | 'ru'; upstream: string | null; network: string[] }>({
  appLocale: ['en', { option: true }],
  upstream: [null, { option: true }],
  network: [
    async ({ context, appLocale, upstream }, use) => {
      const stray = await routeE2e(context, upstream)
      await setLocale(context, appLocale)
      await use(stray)
      expect(stray, 'requests to other sites').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }
```

`e2e/support/app.ts` ("once per tab" is an init script guarded by a `sessionStorage` key: a reload keeps
`sessionStorage`, a new context does not):

```ts
/** Ways into the built app for e2e tests. */
import { readFileSync } from 'node:fs'
import type { Browser, Page, TestInfo } from '@playwright/test'
import { STATE_KEY, emptyState, type StoredState } from '../../src/lib/state/storage.ts'
import { msg } from './messages.ts'
import { expect, routeE2e, setLocale } from './test.ts'

/** A library with one seed ("1") stored before the app starts, written once per tab. */
export async function asReturningUser(page: Page, state: Partial<StoredState> = {}): Promise<void> {
  const doc: StoredState = {
    ...emptyState(),
    seeds: [{ id: 'a', name: '', input: '1', createdAt: '2026-01-01T00:00:00.000Z' }],
    activeSeedId: 'a',
    ...state,
  }
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('e2e:state')) return
      sessionStorage.setItem('e2e:state', '1')
      localStorage.setItem(key!, value!)
    },
    [STATE_KEY, JSON.stringify(doc)],
  )
}

/** A second browser with nothing stored, with the test project's device and base URL and routed like the test's
 *  own; close() fails on a stray request. */
export async function openFresh(browser: Browser, info: TestInfo, locale: 'en' | 'ru' = 'en') {
  const { baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use
  const context = await browser.newContext({
    baseURL,
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  })
  const stray = await routeE2e(context, null)
  await setLocale(context, locale)
  const page = await context.newPage()
  return {
    page,
    async close() {
      await context.close()
      expect(stray, 'requests to other sites from the fresh browser').toEqual([])
    },
  }
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0)
}

/** The target the game gives `recipeId` for `seed` (tests/fixtures/targets, from the Java oracle). */
export function gameTarget(seed: string, recipeId: string): number {
  const text = readFileSync(`tests/fixtures/targets/seed_${seed}.txt`, 'utf8')
  const line = text.split('\n').find((l) => l.split(' ')[0] === recipeId)
  if (!line) throw new Error(`no target for ${recipeId} in seed_${seed}.txt`)
  return Number(line.split(' ')[1])
}

/**
 * The metal list: on a phone the picker's metal button opens it as a dialog (after "Change recipe" on a recipe
 * page), on a desktop it is the left column. `current` is the name of the metal or page open now.
 */
export async function openMetals(page: Page, project: string, current: string, locale: 'en' | 'ru' = 'en') {
  if (project !== 'phone') return page.getByRole('navigation', { name: msg('nav_metals', {}, locale) })
  const change = page.getByRole('button', { name: msg('picker_change', {}, locale) })
  const metal = page.getByRole('button', { name: new RegExp(`^${current}`) })
  // wait until the page is drawn, so the check below sees the page as it is
  await expect(change.or(metal).first()).toBeVisible()
  if (await change.isVisible()) await change.click()
  await metal.click()
  return page.getByRole('dialog', { name: msg('nav_metals', {}, locale) })
}
```

`e2e/support/messages.ts`:

```ts
/** UI text for e2e tests, read from messages/*.json (Paraglide's compiled messages need Vite). */
import en from '../../messages/en.json' with { type: 'json' }
import ru from '../../messages/ru.json' with { type: 'json' }

const all = { en, ru } as const
type Key = Exclude<keyof typeof en, '$schema'>

export function msg(
  key: Key,
  params: Record<string, string | number> = {},
  locale: 'en' | 'ru' = 'en',
): string {
  const text: unknown = all[locale][key]
  if (typeof text !== 'string') throw new Error(`msg: ${key} is not a plain message`)
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))
}
```

- [ ] **Step 4: Configure Playwright, the type check and CI**

`playwright.config.ts` becomes:

```ts
import { defineConfig, devices } from '@playwright/test'

/** Runs against the production build (`npm run build` first) served by `vite preview`. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 10_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: 'http://localhost:4173/mc-tfg-anvil/', screenshot: 'off', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/mc-tfg-anvil/',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'phone',
      use: { ...devices['Pixel 5'], viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
      grepInvert: /@desktop/,
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
      grepInvert: /@phone/,
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } },
      grepInvert: /@phone/,
    },
  ],
})
```

`tsconfig.e2e.json` (`module: preserve` and `moduleResolution: bundler` because the base `tsconfig.node.json` uses
`nodenext`, under which the relative imports would need `.js` and the JSON import an attribute check this file
satisfies with `with { type: 'json' }`):

```json
{
  "extends": "./tsconfig.node.json",
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.e2e.tsbuildinfo",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "preserve",
    "moduleResolution": "bundler",
    "resolveJsonModule": true
  },
  "include": ["e2e/**/*.ts"]
}
```

`package.json`: `check` appends ` && tsc -p tsconfig.e2e.json`; `e2e` stays `playwright test` (Task 17 keeps the
`visual` project out of it).

`.github/workflows/deploy.yml`: `- run: npx playwright test` → `- run: npm run e2e`; the `upload-artifact` step
becomes

```yaml
      - uses: actions/upload-artifact@v7
        if: always()
        with:
          name: e2e-report
          path: |
            test-results/
            playwright-report/
          if-no-files-found: ignore
```

`AGENTS.md`, CI section: "their screenshots are uploaded as the `e2e-screenshots` artifact" → "their report and
failure traces are uploaded as the `e2e-report` artifact". (Task 16 removes the manual screenshots.)

- [ ] **Step 5: Move `e2e/flow.spec.ts` onto the fixtures**

- `import { expect, test } from './support/test'` replaces the `@playwright/test` import (no `Page` import: its only
  users, `noHorizontalOverflow` and `withSeed`, are deleted below, and `tsc` gives TS6133 on an unused one);
  `import { asReturningUser, expectNoHorizontalOverflow, gameTarget, openFresh } from './support/app'` replaces
  `import { readFileSync } from 'node:fs'`.
- Delete `noHorizontalOverflow` (12-18; calls become `expectNoHorizontalOverflow(page)`), `withSeed` and `Seeded`
  (291-312), the `readFileSync` target (4-10; `const target = gameTarget(SEED, 'tfc:anvil/copper_pickaxe_head')`),
  every `page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))` (21, 74, 112, 225, 244, 381: the
  fixture does it).
- `withSeed(page, { locale: 'ru', seeds })` (130) → that test goes into
  `test.describe('in Russian', () => { test.use({ appLocale: 'ru' }); … })` and calls `asReturningUser(page, { seeds })`;
  every other `withSeed(page, x)` → `asReturningUser(page, x)` (`x.ui` passes through as `{ ui }`).
- `test.skip(info.project.name !== 'phone', …)` (111, 129) → `{ tag: '@phone' }` as the test's second argument;
  `!== 'desktop'` (155) and `=== 'phone'` (279) → `{ tag: '@desktop' }`; drop the now unused `info` parameter of
  those four tests (`@typescript-eslint/no-unused-vars` and `tsc` reject it).
- The fresh context at 230-237 → `const fresh = await openFresh(browser, info)` (the test's arguments become
  `({ page, browser }, info)`; `context` is no longer used), `fresh.page` replaces `other`, end with
  `await fresh.close()`.

- [ ] **Step 6: Run**

Run: `npm run check && npm run build && npx playwright test`
Expected: `63 passed`, no skipped (run on the planning clone with exactly these edits). From `flow.spec.ts`: 12 untagged tests × 3 projects = 36, 2 `@phone` × 1 = 2,
2 `@desktop` × 2 = 4 (the arrow-key test now also runs in Firefox desktop); from `support/network.spec.ts` 4 × 3 = 12
(`test.fail` counts as passed); from `support/app.spec.ts` 3 × 3 = 9.

- [ ] **Step 7: Commit**

```bash
git add e2e playwright.config.ts tsconfig.e2e.json package.json .github/workflows/deploy.yml AGENTS.md
git commit -m "test(e2e): route GitHub, fail on other hosts, store the current document once per tab, tags instead of skips"
```

### Task 3: Dataset builder and fixtures

**Files:**
- Create: `tests/fixtures/dataset-builder.ts`, `tests/fixtures/targets.ts`, `tests/unit/support/dataset-builder.test.ts`
- Modify: `tests/fixtures/datasets.ts` (rewritten), `tests/browser/ui/history.test.ts:12-36` (local `dataset()` removed),
  `tests/browser/ui/metal-nav.test.ts:10-20,215-223` (local `navDataset()`/`mainDataset()` removed)

**Interfaces:**
- Produces:

```ts
// tests/fixtures/dataset-builder.ts
import type { Dataset, Group } from '../../src/lib/data/schema'   // Group = (typeof GROUPS)[number]
export interface NameOpts { en: string; ru?: string }
export interface RecipeOpts {
  /** item ids registered with item(); their names are copied into the recipe */
  input: string
  output: string
  count?: number            // default 1
  inputCount?: number
  inputTag?: string
  rules?: string[]          // default ['hit_last']
  tier?: number             // default 1
  family?: string
  metal?: string
  group?: Group             // default: the family's group, else 'other'
  /** this goal deliberately makes the same item as an earlier one (goal siblings) */
  sameOutputAs?: string
  /** a recipe may show a name or icon other than its item's (minimalDataset's pickaxe head does) */
  inputName?: NameOpts
  outputName?: NameOpts
  inputIcon?: number
  outputIcon?: number
}
export interface WeldOpts {
  inputs: [string, string]
  output: string
  tier?: number; family?: string; metal?: string; group?: Group; sameOutputAs?: string
}
/** `dataset()` with no base starts from minimalDataset()'s header (`schema`, `packVersion`, `generatedAt`, `icons`,
 *  `steps`) and empty `anvils`, `metals`, `families`, `recipes`, `welds`, `items`; with a base, from a deep copy of it.
 *  A weld's input and output names and icons are always its items' (no override: no fixture needs one). */
export class DatasetBuilder {
  metal(key: string, opts: NameOpts & { tier: number; main?: true; icon?: number }): this
  family(key: string, opts: NameOpts & { group: Group; synonyms?: string[] }): this
  item(id: string, opts: NameOpts & { metal?: string; form?: string; kind?: NameOpts; icon?: number }): this
  anvil(tier: string, opts: NameOpts & { item: string; icon?: number }): this
  recipe(id: string, opts: RecipeOpts): this
  weld(id: string, opts: WeldOpts): this
  /** DatasetSchema.parse plus: every input/output item registered, no two goals share an output unless sameOutputAs */
  build(): Dataset
}
export function dataset(base?: Dataset): DatasetBuilder
export function manyRecipes(b: DatasetBuilder, prefix: string, n: number): DatasetBuilder

// tests/fixtures/targets.ts
/** the target the game gives recipeId in a fixture file's text (`<recipe id> <target>` lines) */
export function targetIn(fixture: string, recipeId: string): number
```

`tests/fixtures/datasets.ts` exports `minimalDataset()`, `chainDataset()`, `pickerDataset()`, `twoMetalsDataset()`,
`twoMetalsWithIngotDataset()`, `mainMetalsDataset()`; each is built with `dataset()` and returns a fresh object.

Contents (unchanged unless marked **fixed**):
- `minimalDataset()`: as today (`datasets.ts:4-49`).
- `chainDataset()`: as today (`datasets.ts:98-191`), with every Russian name written at its `item()`/`metal()`/
  `family()`/`anvil()` call from the `russian` table at 162-179; `localize` removed. The two bolt recipes make the
  same item (`datasets.ts:159-161`, goal siblings), so `tfc:anvil/wrought_iron_bolt_from_rod` is added with
  `sameOutputAs: 'tfc:anvil/wrought_iron_bolt_from_ingot'`; without it `build()` throws. (A scan of the three
  fixtures at `305fc5b` finds no other shared output besides the two `pickerDataset()` ones fixed below.)
- `pickerDataset()`: as today, **fixed** outputs: `tfc:anvil/bronze_pickaxe_head` → item
  `tfc:metal/pickaxe_head/bronze` "Bronze Pickaxe Head"; `tfc:anvil/copper_sword_blade` → item
  `tfc:metal/sword_blade/copper` "Copper Sword Blade".
- `twoMetalsDataset()`: the old `navDataset()` (`metal-nav.test.ts:10-20`), **fixed** outputs: bronze pickaxe head as
  above; `tfc:anvil/bronze_helmet` → item `tfc:metal/helmet/bronze` "Bronze Helmet", rules and input copied from
  copper as today (`punch_last`, `bend_not_last`, `draw_not_last`; input `tfc:metal/ingot/copper`), tier 1, group `armor`.
- `twoMetalsWithIngotDataset()`: `twoMetalsDataset()` plus the old history recipe `tfc:anvil/copper_ingot`
  (`history.test.ts:19-27`) and its double-ingot item.
- `mainMetalsDataset()`: the old `mainDataset()` (`metal-nav.test.ts:217-223`) on `twoMetalsDataset()`, **fixed**
  output `tfc:metal/pickaxe_head/tin` "Tin Pickaxe Head".

- [ ] **Step 1: Write the failing builder tests** (`tests/unit/support/dataset-builder.test.ts`)

```ts
import { dataset, manyRecipes } from '../../fixtures/dataset-builder'

const base = () =>
  dataset()
    .metal('copper', { en: 'Copper', tier: 1 })
    .item('tfc:metal/ingot/copper', { en: 'Copper Ingot', metal: 'copper', form: 'ingot' })
    .item('tfc:metal/rod/copper', { en: 'Copper Rod' })

test('a recipe takes its input and output names from the items', () => {
  const d = base().recipe('tfc:anvil/copper_rod', { input: 'tfc:metal/ingot/copper', output: 'tfc:metal/rod/copper', metal: 'copper' }).build()
  expect(d.recipes[0]).toMatchObject({
    input: { item: 'tfc:metal/ingot/copper', name: { en: 'Copper Ingot' } },
    output: { item: 'tfc:metal/rod/copper', name: { en: 'Copper Rod' }, count: 1 },
    rules: ['hit_last'],
    group: 'other',
  })
})

test('two goals making one item are refused unless the second says so', () => {
  const two = base()
    .recipe('tfc:anvil/a', { input: 'tfc:metal/ingot/copper', output: 'tfc:metal/rod/copper' })
    .recipe('tfc:anvil/b', { input: 'tfc:metal/ingot/copper', output: 'tfc:metal/rod/copper' })
  expect(() => two.build()).toThrow('tfc:anvil/b makes tfc:metal/rod/copper like tfc:anvil/a')
})

test('an unregistered item is refused', () => {
  expect(() => base().recipe('tfc:anvil/x', { input: 'tfc:nope', output: 'tfc:metal/rod/copper' }).build()).toThrow(
    'unknown item tfc:nope',
  )
})

test('the schema still applies: an unknown family is refused', () => {
  expect(() =>
    base().recipe('tfc:anvil/x', { input: 'tfc:metal/ingot/copper', output: 'tfc:metal/rod/copper', family: 'nope' }).build(),
  ).toThrow('unknown family nope')
})

test('manyRecipes adds n uniquely named recipes', () => {
  const d = manyRecipes(base(), 'batch', 65).build()
  expect(d.recipes).toHaveLength(65)
  expect(new Set(d.recipes.map((r) => r.output.item)).size).toBe(65)
})
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run --project unit tests/unit/support`
Expected: FAIL, `Failed to resolve import "../../fixtures/dataset-builder"`.

- [ ] **Step 3: Implement `dataset-builder.ts` and `targets.ts`**

`manyRecipes(b, prefix, n)` adds, for `i` from 0 to `n − 1`: family `${prefix}_${i}` named `${Prefix} ${i}`
(`Prefix` = `prefix` with its first letter upper-cased) in group `tool`; item `test:${prefix}_${i}` with the same
name; recipe `test:${prefix}_${i}` from `tfc:metal/ingot/copper` to that item, family `${prefix}_${i}`, metal
`copper`, group `tool`, rules `['hit_last']`, tier 1, count 1. So `b` must already have that item and the `copper`
metal; it throws `manyRecipes needs tfc:metal/ingot/copper` otherwise. This is the long page the compact-card tests
of Tasks 12 and 14 scroll (65 recipes; run on the planning clone as a hand-written copy); add to the builder test:

```ts
test('manyRecipes makes the long page the compact-card tests scroll', () => {
  const d = manyRecipes(dataset(minimalDataset()), 'batch', 2).build()
  expect(d.families.slice(-2)).toEqual([
    { key: 'batch_0', name: { en: 'Batch 0' }, group: 'tool' },
    { key: 'batch_1', name: { en: 'Batch 1' }, group: 'tool' },
  ])
  expect(d.recipes.at(-1)).toEqual({
    id: 'test:batch_1',
    rules: ['hit_last'],
    tier: 1,
    input: { item: 'tfc:metal/ingot/copper', name: { en: 'Copper Ingot', ru: 'Медный слиток' } },
    output: { item: 'test:batch_1', name: { en: 'Batch 1' }, count: 1 },
    family: 'batch_1',
    metal: 'copper',
    group: 'tool',
  })
})
```

(`minimalDataset()`'s copper ingot carries a Russian name, so the copied input name does too; the import line gains
`minimalDataset` from `../../fixtures/datasets`.)

- [ ] **Step 4: Prove the rewritten fixtures equal the old ones, then delete the old code**

Before replacing `datasets.ts`, copy it to `tests/fixtures/datasets.old.ts`, write the new `datasets.ts`, and run
once a temporary `tests/unit/support/fixtures-equal.test.ts`:

```ts
import * as old from '../../fixtures/datasets.old'
import * as now from '../../fixtures/datasets'
test('the builder reproduces the old fixtures', () => {
  expect(now.minimalDataset()).toEqual(old.minimalDataset())
  expect(now.chainDataset()).toEqual(old.chainDataset())
})
```

Run: `npx vitest run --project unit tests/unit/support/fixtures-equal.test.ts` → PASS. Then delete both
`datasets.old.ts` and `fixtures-equal.test.ts` (they are not committed). `pickerDataset()` differs on purpose
(fixed outputs) and is not compared.

- [ ] **Step 5: Use the shared fixtures**

`history.test.ts`: delete `dataset()` (12-36), use `twoMetalsWithIngotDataset()`. `metal-nav.test.ts`: delete
`navDataset()` and `mainDataset()`, use `twoMetalsDataset()` and `mainMetalsDataset()`. A test that now fails
because a bronze goal's output name changed from "Copper Pickaxe Head" to its real name gets the real name in its
expectation — no other change.

- [ ] **Step 6: Run the four commands of Part E**

Expected: green; unit count `257 passed` (251 + 6).

- [ ] **Step 7: Commit**

```bash
git add tests/fixtures tests/unit/support tests/browser/ui/history.test.ts tests/browser/ui/metal-nav.test.ts
git commit -m "test(fixtures): a validating dataset builder; fixtures written with it, each goal with its own output"
```

### Task 4: Query helpers, matchers, actions, lint rules and `tests/README.md`

**Files:**
- Create: `tests/browser/support/queries.ts`, `tests/browser/support/matchers.ts`, `tests/browser/support/actions.ts`,
  `tests/browser/support/queries.test.ts`, `tests/browser/support/matchers.test.ts`,
  `tests/browser/support/actions.test.ts`, `eslint.tests.js`, `tests/README.md`
- Modify: `tests/browser/setup.ts` (import `./support/matchers`), `eslint.config.js`, `package.json` (dev
  dependencies), `tests/unit/data/schema.test.ts` (conditionals), `AGENTS.md` (module map line for `tests/`, Rules)

**Interfaces:**
- Consumes: Task 1 `render.ts`, `network.ts`.
- Produces: everything in A7 under "Browser" that Task 1 did not create. Until Task 6: `hitPlan(step)` returns `step`,
  `chips(scope)` returns `scope.getByTestId('chip')`, `isMarked` reads the `done` class, `chainCard()` returns
  `page.getByTestId('chain')`. Other level-2 headings exist (`RuleList.svelte:11`, `MenuDrawer.svelte:125,309`,
  `SideDrawer.svelte:65`), so `currentPage` always takes the expected name.

Every file of this task was written and run in a clone of `305fc5b` on the planning machine; the blocks below are
those files (Chromium and Firefox green, `npx eslint tests e2e` clean, `svelte-check` 0 errors).

- [ ] **Step 1: Add the dev dependencies**

Run: `npm install --save-dev @vitest/eslint-plugin@~1.6.29 eslint-plugin-playwright@~2.12.3 @axe-core/playwright@~4.14.1 dom-accessibility-api@~0.7.1`
Expected: `package.json` lists the four; `npm ls eslint` shows one `eslint@10.16.0`.

- [ ] **Step 2: Write the failing helper tests**

`tests/browser/support/queries.test.ts`:

```ts
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { pickerDataset } from '../../fixtures/datasets'
import { currentPage, names, nameStarting, startingWith, touchTargets } from './queries'
import { renderApp } from './render'

const made: Element[] = []
afterEach(() => {
  for (const el of made.splice(0)) el.remove()
})

test('touchTargets measures a wrapped radio by its label', async () => {
  const root = document.createElement('div')
  root.innerHTML =
    '<label style="display:inline-block;width:10px;height:10px;overflow:hidden">' +
    '<input type="radio" name="r" style="width:8px;height:8px;margin:0"></label>' +
    '<button style="width:48px;height:48px">Go</button>'
  document.body.append(root)
  made.push(root)
  const scope = page.elementLocator(root)
  await expect.poll(() => touchTargets(scope).map((e) => e.tagName)).toEqual(['LABEL', 'BUTTON'])
  expect(touchTargets(scope).slice(0, 1)).not.toBeTouchSized()
})

test('names lists accessible names in document order', async () => {
  await renderApp({ seeds: [{ input: '1' }], dataset: pickerDataset() })
  const metals = page.getByRole('navigation', { name: m.nav_metals() }).getByRole('button')
  await expect
    .poll(() => names(metals))
    .toEqual(expect.arrayContaining([nameStarting('Copper'), nameStarting('Bronze')]))
})

test('startingWith matches a whole first word, not a prefix of it', () => {
  expect(startingWith('Copper').test('Copper Pickaxe Head')).toBe(true)
  expect(startingWith('Copper').test('Copper')).toBe(true)
  expect(startingWith('Copp').test('Copper')).toBe(false)
  expect(startingWith('a.b').test('axb c')).toBe(false)
})

test('currentPage finds the heading that names the open page', async () => {
  await renderApp({ seeds: [{ input: '1' }], dataset: pickerDataset(), hash: '#/m/bronze?seed=1' })
  await expect.element(currentPage('Bronze')).toBeVisible()
  await expect.element(currentPage('Copper')).not.toBeInTheDocument()
})
```

`tests/browser/support/matchers.test.ts` (support tests may build DOM; the nodes they add to `<body>` are removed in
a file-level `afterEach`, which runs before `setup.ts`'s leftover check):

```ts
import { page } from 'vitest/browser'

/** nodes a test adds to <body>: removed before setup.ts checks that the App left nothing there */
const made: Element[] = []
afterEach(() => {
  for (const el of made.splice(0)) el.remove()
})

const box = (style: string) => {
  const el = document.createElement('button')
  el.style.cssText = `position:fixed;margin:0;padding:0;border:0;${style}`
  document.body.append(el)
  made.push(el)
  return page.elementLocator(el)
}

test('toBeTouchSized passes at 44 px and fails at 43 px', async () => {
  await expect.element(box('width:44px;height:44px')).toBeTouchSized()
  await expect.element(box('width:43px;height:44px')).not.toBeTouchSized()
})

test('toOverlap and toStartBelow compare two boxes', async () => {
  const a = box('top:0;left:0;width:50px;height:50px')
  const b = box('top:50px;left:0;width:50px;height:50px')
  const c = box('top:58px;left:60px;width:50px;height:50px')
  await expect.element(b).not.toOverlap(a)
  await expect.element(b).toStartBelow(a)
  await expect.element(c).toStartBelow(a, 8)
  await expect.element(c).not.toStartBelow(a, 7)
})

test('toLieInside keeps a margin', async () => {
  const outer = box('top:0;left:0;width:100px;height:100px')
  await expect.element(box('top:10px;left:10px;width:80px;height:20px')).toLieInside(outer, { right: 8 })
  await expect.element(box('top:10px;left:10px;width:85px;height:20px')).not.toLieInside(outer, { right: 8 })
})

test('a matcher on a locator that matches nothing fails', async () => {
  await expect.poll(() => page.getByRole('button', { name: 'nothing has this name' })).not.toBeTouchSized()
})

test('toBeWiderThan passes above the width and fails at it', async () => {
  const el = box('width:151px;height:10px')
  await expect.element(el).toBeWiderThan(150)
  await expect.element(el).not.toBeWiderThan(151)
})
```

`tests/browser/support/actions.test.ts`:

```ts
import { page } from 'vitest/browser'
import { tabCycle } from './actions'

/** nodes a test adds to <body>: removed before setup.ts checks that the App left nothing there */
const made: Element[] = []
afterEach(() => {
  for (const el of made.splice(0)) el.remove()
})

function ring(html: string) {
  const root = document.createElement('div')
  root.innerHTML = html
  document.body.append(root)
  made.push(root)
  return page.elementLocator(root)
}

test('tabCycle walks a trapped ring forward and back to the start', async () => {
  const scope = ring('<button>a</button><button>b</button><button>c</button>')
  const trap = (e: KeyboardEvent) => {
    const els = [...scope.element().querySelectorAll('button')]
    if (e.key !== 'Tab') return
    const i = els.indexOf(document.activeElement as HTMLButtonElement)
    e.preventDefault()
    els[(i + (e.shiftKey ? els.length - 1 : 1)) % els.length]!.focus()
  }
  document.addEventListener('keydown', trap)
  onTestFinished(() => document.removeEventListener('keydown', trap))
  scope.element().querySelector('button')!.focus()
  expect((await tabCycle(scope)).map((e) => e.textContent)).toEqual(['b', 'c', 'a'])
  expect((await tabCycle(scope, { back: true })).map((e) => e.textContent)).toEqual(['c', 'b', 'a'])
})

test('tabCycle fails at the press that leaves the scope', async () => {
  const scope = ring('<button>a</button><button>b</button>')
  const outside = document.createElement('button')
  document.body.append(outside)
  made.push(outside)
  scope.element().querySelector('button')!.focus()
  await expect(tabCycle(scope)).rejects.toThrow('press 2 left the scope')
})

test('tabCycle fails when nothing is focused', async () => {
  const scope = ring('<button>a</button>')
  ;(document.activeElement as HTMLElement | null)?.blur()
  await expect(tabCycle(scope)).rejects.toThrow('nothing is focused')
})

test('tabCycle gives up after max presses', async () => {
  const scope = ring('<button>a</button><button>b</button><button>c</button>')
  scope.element().querySelector('button')!.focus()
  await expect(tabCycle(scope, { max: 1 })).rejects.toThrow('did not return')
})
```

- [ ] **Step 3: Run to see them fail**

Run: `npx vitest run --project browser tests/browser/support/queries.test.ts tests/browser/support/matchers.test.ts tests/browser/support/actions.test.ts`
Expected: FAIL, `Failed to resolve import "./queries"`, `"./matchers"`, `"./actions"`.

- [ ] **Step 4: Implement `queries.ts`, `matchers.ts`, `actions.ts`**

`tests/browser/support/queries.ts`:

```ts
/** Ways to find what a user sees: roles and names first (tests/README.md A3). */
import { computeAccessibleName } from 'dom-accessibility-api'
import { page, type Locator } from 'vitest/browser'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** For locators: the accessible name starts with `text`, then a space or the end. */
export const startingWith = (text: string): RegExp => new RegExp(`^${escape(text)}(\\s|$)`)

/** The same test as an asymmetric matcher, for `toEqual` over `names()`. */
export const nameStarting = (text: string) => expect.stringMatching(startingWith(text))

/** The accessible names of every element the locator matches, in document order. Use inside expect.poll. */
export const names = (l: Locator): string[] => l.elements().map((e) => computeAccessibleName(e))

/** The heading that names the open picker page (RecipePicker.svelte:169). */
export const currentPage = (name: string): Locator =>
  page.getByRole('heading', { level: 2, name, exact: true })

/** D2 fallback: the step itself holds the chips. */
export const hitPlan = (step: Locator): Locator => step

/** D1/D2 fallback: the chips by their allowlisted test id. */
export const chips = (scope: Locator): Locator => scope.getByTestId('chip')

/** D1 fallback: a chip is marked when all its hits are. Only inside expect.poll. */
export const isMarked = (chip: Locator): boolean => chip.element().classList.contains('done')

/** D4 fallback. */
export const chainCard = (): Locator => page.getByTestId('chain')

/** The page body: wider than the viewport only when something overflows. */
export const pageRoot = (): Locator => page.elementLocator(document.body)

const TARGETS = 'button, a[href], input, select, summary, [role="option"]'

/** Every control a finger must hit in `root` (tests/README.md A10): visible, not a link inside a paragraph, not the
 *  GitHub star button (owner's decision); a radio or checkbox inside its `label` counts as that label, which is
 *  what the finger hits. Only inside expect.poll or a matcher. */
export const touchTargets = (root: Locator): Element[] => {
  const found = root
    .elements()
    .flatMap((r) => [...(r.matches(TARGETS) ? [r] : []), ...r.querySelectorAll(TARGETS)])
    .map((e) =>
      e instanceof HTMLInputElement && (e.type === 'radio' || e.type === 'checkbox')
        ? (e.closest('label') ?? e)
        : e,
    )
  return [...new Set(found)].filter((e) => {
    const box = e.getBoundingClientRect()
    return (
      box.width > 0 &&
      box.height > 0 &&
      !(e.tagName === 'A' && e.closest('p')) &&
      !e.closest('[data-testid="github-stars"]')
    )
  })
}
```

`tests/browser/support/matchers.ts`. The `Matchers` augmentation must repeat Vitest's own type parameters
exactly (`R extends void | Promise<void> = void | Promise<void>, T = unknown`); any other list fails with "All
declarations of 'Matchers' must have identical type parameters":

```ts
/** Layout matchers: geometry checks live here, never in a test body. */
import { computeAccessibleName } from 'dom-accessibility-api'
import type { Locator } from 'vitest/browser'

type Target = Locator | Element | Element[]
const all = (x: unknown): Element[] =>
  Array.isArray(x) ? (x as Element[]) : x instanceof Element ? [x] : (x as Locator).elements()
const label = (e: Element) =>
  `${e.tagName.toLowerCase()}${computeAccessibleName(e) ? ` "${computeAccessibleName(e)}"` : ''}`
const box = (e: Element) => e.getBoundingClientRect()
const px = (n: number) => Math.round(n * 10) / 10

function none(received: unknown) {
  return {
    pass: false,
    message: () => `expected ${String(received)} to match at least one element, it matches none`,
  }
}

expect.extend({
  toBeTouchSized(received: Target) {
    const els = all(received)
    if (!els.length) return none(received)
    const small = els.filter((e) => box(e).width < 44 || box(e).height < 44)
    return {
      pass: small.length === 0,
      message: () =>
        small.length
          ? `expected ${small.map((e) => `${label(e)} (${px(box(e).width)}×${px(box(e).height)})`).join(', ')} to be at least 44×44 px`
          : `expected ${els.map(label).join(', ')} not to be touch-sized`,
    }
  },
  toBeWiderThan(received: Target, minWidth: number) {
    const els = all(received)
    if (!els.length) return none(received)
    const narrow = els.filter((e) => box(e).width <= minWidth)
    return {
      pass: narrow.length === 0,
      message: () =>
        narrow.length
          ? `expected ${narrow.map((e) => `${label(e)} (${px(box(e).width)} px)`).join(', ')} to be wider than ${minWidth} px`
          : `expected ${els.map(label).join(', ')} to be at most ${minWidth} px wide`,
    }
  },
  toHaveNoHorizontalOverflow(received: Target) {
    const els = all(received)
    if (!els.length) return none(received)
    const wide = els.filter((e) => e.scrollWidth > e.clientWidth)
    return {
      pass: wide.length === 0,
      message: () =>
        wide.length
          ? `expected ${wide.map((e) => `${label(e)} (scrollWidth ${e.scrollWidth} > clientWidth ${e.clientWidth})`).join(', ')} not to overflow`
          : 'expected a horizontal overflow',
    }
  },
  toLieInside(
    received: Target,
    container: Target,
    margin: { left?: number; right?: number; top?: number; bottom?: number } = {},
  ) {
    const els = all(received)
    const [c] = all(container)
    if (!els.length || !c) return none(received)
    const o = box(c)
    const out = els.filter((e) => {
      const r = box(e)
      return (
        r.left < o.left + (margin.left ?? 0) - 0.5 ||
        r.right > o.right - (margin.right ?? 0) + 0.5 ||
        r.top < o.top + (margin.top ?? 0) - 0.5 ||
        r.bottom > o.bottom - (margin.bottom ?? 0) + 0.5
      )
    })
    return {
      pass: out.length === 0,
      message: () =>
        `expected ${(out.length ? out : els).map((e) => `${label(e)} [${px(box(e).left)}, ${px(box(e).right)}] × [${px(box(e).top)}, ${px(box(e).bottom)}]`).join(', ')} ${out.length ? '' : 'not '}to lie inside ${label(c)} [${px(o.left)}, ${px(o.right)}] × [${px(o.top)}, ${px(o.bottom)}] with margin ${JSON.stringify(margin)}`,
    }
  },
  toOverlap(received: Target, other: Target) {
    const els = all(received)
    const [b] = all(other)
    if (!els.length || !b) return none(received)
    const q = box(b)
    const hit = els.filter((e) => {
      const r = box(e)
      return r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom
    })
    return {
      pass: hit.length > 0,
      message: () =>
        `expected ${els.map(label).join(', ')} ${hit.length ? 'not ' : ''}to overlap ${label(b)}`,
    }
  },
  toStartBelow(received: Target, other: Target, maxGap = 1) {
    const els = all(received)
    const [b] = all(other)
    if (!els.length || !b) return none(received)
    const bottom = box(b).bottom
    const bad = els.filter((e) => box(e).top < bottom - 0.5 || box(e).top > bottom + maxGap)
    return {
      pass: bad.length === 0,
      message: () =>
        `expected ${(bad.length ? bad : els).map((e) => `${label(e)} (top ${px(box(e).top)})`).join(', ')} ${bad.length ? '' : 'not '}to start between ${px(bottom - 0.5)} and ${px(bottom + maxGap)} px, right below ${label(b)}`,
    }
  },
})

declare module 'vitest' {
  // the type parameters must repeat Vitest's own declaration exactly
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown> {
    toBeTouchSized(): R
    toBeWiderThan(minWidth: number): R
    toHaveNoHorizontalOverflow(): R
    toLieInside(
      container: Target,
      margin?: { left?: number; right?: number; top?: number; bottom?: number },
    ): R
    toOverlap(other: Target): R
    toStartBelow(other: Target, maxGap?: number): R
  }
}
```

`tests/browser/support/actions.ts` (`scrollToEnd` replaces the old "append a 3000 px spacer to the card's
container": a spacer outside the App breaks the sticky search bar's offset, so a long page is built from data
instead, Task 14; `roomBelow` adds room inside the App for the one case where only a short page exists, a phone
chain card):

```ts
/** User actions that take more than one step. */
import { userEvent, type Locator } from 'vitest/browser'
import { computeAccessibleName } from 'dom-accessibility-api'

const describe = (e: Element | null) =>
  e
    ? `${e.tagName.toLowerCase()}${computeAccessibleName(e) ? ` "${computeAccessibleName(e)}"` : ''}`
    : 'nothing'

/**
 * Presses Tab (Shift+Tab with `back`) until focus returns to where it started, and returns every element focused on
 * the way, the start last. Focus inside a closed shadow root shows as its host. Throws at the first press that
 * leaves `scope`, lands nowhere, repeats an element before returning, or after `max` presses.
 */
export async function tabCycle(
  scope: Locator,
  opts: { back?: boolean; max?: number } = {},
): Promise<Element[]> {
  const { back = false, max = 64 } = opts
  const root = scope.element()
  const start = document.activeElement
  if (!start || start === document.body || !start.isConnected) throw new Error('tabCycle: nothing is focused')
  const seen: Element[] = []
  for (let i = 1; i <= max; i++) {
    await userEvent.tab({ shift: back })
    const now = document.activeElement
    if (!now || now === document.body || !now.isConnected)
      throw new Error(`tabCycle: press ${i} focused nothing`)
    if (!root.contains(now)) throw new Error(`tabCycle: press ${i} left the scope for ${describe(now)}`)
    if (now === start) return [...seen, now]
    if (seen.includes(now))
      throw new Error(`tabCycle: press ${i} came back to ${describe(now)} before the start`)
    seen.push(now)
  }
  throw new Error(`tabCycle: focus did not return to ${describe(start)} in ${max} presses`)
}

/** Scrolls to the end of the page, so the chain card goes under the sticky search bar. */
export async function scrollToEnd(): Promise<void> {
  window.scrollTo(0, document.documentElement.scrollHeight)
}

/** Room under the page, inside the App (so unmounting removes it): lets a short page scroll its card away. */
export function roomBelow(px = 3000): void {
  const room = document.createElement('div')
  room.style.height = `${px}px`
  document.querySelector('[data-testid="main-content"]')!.append(room)
}

/** Focus leaves `target` for nothing (a click on the page's background, the window losing focus). */
export function blurToNowhere(target: Locator): void {
  ;(target.element() as HTMLElement).blur()
}
```

`tests/browser/setup.ts`: add `import './support/matchers'` after the other imports.

- [ ] **Step 5: Lint rules**

Create `eslint.tests.js` exactly as below and spread it at the end of `eslint.config.js`
(`import tests from './eslint.tests.js'` after the other imports, `...tests,` as the last entry of `ts.config(…)`).
Run on the planning clone (Task 1 done, eslint 10.16.0): it reports only `tests/unit/data/schema.test.ts` (11,
fixed in Step 6). The "Read the DOM only inside expect.poll" selector skips `Promise.*(…)` calls
(`Promise.all([...].map((c) => c.click()))` is not a DOM read; without the exclusion it is flagged).

```js
import vitest from '@vitest/eslint-plugin'
import playwright from 'eslint-plugin-playwright'

/** Files the strict blocks skip until their migration task moves them; Task 18 deletes this list. */
const LEGACY = ['tests/browser/ui/**', 'tests/browser/state/seeds.test.ts', 'e2e/flow.spec.ts']

/** tests/README.md A3: elements with no role or name a user perceives; `chain` until D4, `chip` until D1 and D2 */
const TESTIDS = [
  'chain-step',
  'card-compact',
  'compact-step',
  'compact-target',
  'ruler-target',
  'ruler-current',
  'github-stars',
  'chain',
  'chip',
]
const testidRule = {
  selector: `CallExpression[callee.property.name='getByTestId'] > Literal:not([value=/^(${TESTIDS.join('|')})$/])`,
  message: 'Find it by role, label or text (tests/README.md A3); this test id is not on the allowlist.',
}
const timeout = 'No raised timeouts: make the test faster (tests/README.md A12).'
const noRaisedTimeouts = [
  { selector: 'CallExpression[callee.name=/^(test|it)$/][arguments.length=3]', message: timeout },
  { selector: "CallExpression[callee.callee.property.name='each'][arguments.length=3]", message: timeout },
  {
    selector:
      "CallExpression[callee.name=/^(test|it|describe)$/] > ObjectExpression > Property[key.name='timeout']",
    message: timeout,
  },
  {
    selector:
      "CallExpression[callee.object.name='expect'][callee.property.name=/^(poll|element)$/] > ObjectExpression > Property[key.name='timeout']",
    message: timeout,
  },
  { selector: "CallExpression[callee.object.name='vi'][callee.property.name='setConfig']", message: timeout },
]
const browserSyntax = [
  ...noRaisedTimeouts,
  {
    selector:
      "CallExpression[callee.object.name='vi'][callee.property.name='stubGlobal'][arguments.0.value='fetch']",
    message: 'Route the network with Setup.network or routeNetwork() (tests/README.md A8).',
  },
  {
    selector: "CallExpression[callee.object.name='vi'][callee.property.name='mock']",
    message: 'Do not mock app modules; setup.ts provides the browser fakes (tests/README.md A9).',
  },
]
const uiSyntax = [
  ...browserSyntax,
  testidRule,
  {
    selector: 'CallExpression[callee.property.name=/^(querySelector|querySelectorAll|closest)$/]',
    message: 'No CSS queries in tests: use a role query (tests/README.md A3).',
  },
  {
    selector:
      'MemberExpression[property.name=/^(container|parentElement|previousElementSibling|nextElementSibling|children|firstElementChild|outerHTML|classList)$/]',
    message: 'No DOM structure in tests (tests/README.md A3, A5).',
  },
  {
    selector:
      'CallExpression[callee.property.name=/^(setUi|setChain|toggleFavourite|openSeed|addSeed|renameSeed|deleteSeed|setActive|saveLinkSeed)$/]',
    message: 'Act as the user, not through the store (tests/README.md A4).',
  },
  {
    selector: "CallExpression[callee.name='tick']",
    message: 'No tick(): assert with expect.element or expect.poll (tests/README.md A5).',
  },
  {
    selector: "CallExpression[callee.property.name='getBoundingClientRect']",
    message: 'Geometry only through the layout matchers (tests/README.md A7, A10).',
  },
  {
    selector: "MemberExpression[object.name='localStorage']",
    message: 'Prove persistence with reopenApp(), arrange with Setup.stored (tests/README.md A4, A5).',
  },
  {
    selector:
      "CallExpression[callee.property.name=/^(element|elements|all|query)$/]:not([callee.object.name='expect']):not([callee.object.name='Promise']):not(CallExpression[callee.property.name='poll'] CallExpression)",
    message: 'Read the DOM only inside expect.poll (tests/README.md A5).',
  },
  {
    selector: 'MemberExpression[property.name=/^(toHaveClass|toHaveStyle|toContainHTML)$/]',
    message: 'Assert what a user perceives, not classes or styles (tests/README.md A5).',
  },
]
const vitestRules = {
  ...vitest.configs.recommended.rules,
  'vitest/valid-expect': ['error', { maxArgs: 2 }],
  'vitest/no-focused-tests': 'error',
  'vitest/no-disabled-tests': 'error',
  'vitest/no-conditional-in-test': 'error',
  'vitest/no-conditional-expect': 'error',
  'vitest/no-standalone-expect': 'error',
  'vitest/require-awaited-expect-poll': 'error',
  'vitest/prefer-hooks-on-top': 'error',
  'vitest/no-duplicate-hooks': 'error',
  'vitest/max-nested-describe': ['error', { max: 2 }],
}

export default [
  {
    files: LEGACY.filter((f) => f.startsWith('tests/')),
    plugins: { vitest },
    rules: { 'vitest/no-focused-tests': 'error', 'vitest/no-identical-title': 'error' },
  },
  {
    files: ['tests/unit/**/*.test.ts', 'tests/browser/**/*.test.ts'],
    ignores: LEGACY,
    plugins: { vitest },
    rules: { ...vitestRules, 'no-restricted-syntax': ['error', ...noRaisedTimeouts] },
  },
  {
    files: ['tests/browser/**/*.test.ts'],
    ignores: LEGACY,
    rules: {
      'no-restricted-syntax': ['error', ...browserSyntax],
      'no-restricted-globals': [
        'error',
        {
          name: 'setTimeout',
          message: 'No sleeps: wait with expect.element or expect.poll (tests/README.md A5).',
        },
        { name: 'getComputedStyle', message: 'Looks belong to the visual suite (tests/README.md A11).' },
      ],
    },
  },
  {
    files: ['tests/browser/{components,flows,layout}/**/*.test.ts'],
    rules: { 'no-restricted-syntax': ['error', ...uiSyntax] },
  },
  { files: ['tests/browser/style/**/*.test.ts'], rules: { 'no-restricted-globals': 'off' } },
  {
    ...playwright.configs['flat/recommended'],
    files: ['e2e/**/*.spec.ts'],
    ignores: LEGACY,
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      'playwright/no-raw-locators': 'error',
      'playwright/prefer-web-first-assertions': 'error',
      'playwright/no-conditional-in-test': 'error',
      'playwright/no-skipped-test': 'error',
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-element-handle': 'error',
      'playwright/no-page-pause': 'error',
      // e2e helpers that assert (A7) count as assertions
      'playwright/expect-expect': ['warn', { assertFunctionNames: ['expectNoHorizontalOverflow'] }],
      'playwright/no-networkidle': 'error',
      'playwright/missing-playwright-await': 'error',
      'no-restricted-syntax': [
        'error',
        testidRule,
        {
          selector: "CallExpression[callee.object.name='test'][callee.property.name=/^(setTimeout|slow)$/]",
          message: timeout,
        },
      ],
    },
  },
]
```

`tests/browser/style/` is where computed-style tests wait for Task 17 (or stay, if D6 is rejected).

- [ ] **Step 6: Make `schema.test.ts` pass the unit block**

`schema.test.ts:76-77` and `:97`: drop the `if (!result.success)` and assert
`expect(result.error?.issues.some((i) => i.message.includes('unknown family'))).toBe(true)` (`'unknown metal'` at 97).
`schema.test.ts:110-124` becomes (the `: void => void (…)` keeps `svelte-check` from inferring `any` for the
assignments):

```ts
test.each([
  ['first input', (d: Dataset): void => void (d.welds[0]!.inputs[0].icon = 8)],
  ['second input', (d: Dataset): void => void (d.welds[0]!.inputs[1].icon = 8)],
  ['output', (d: Dataset): void => void (d.welds[0]!.output.icon = 8)],
  ['item', (d: Dataset): void => void (d.items['gtceu:wrought_iron_ingot']!.icon = 8)],
  ['step', (d: Dataset): void => void (d.steps.hit_light!.icon = 8)],
] as const)('%s icons must be inside the atlas', (_where, breakIt) => {
  const d = chainDataset()
  breakIt(d)
  const result = DatasetSchema.safeParse(d)
  expect(result.success).toBe(false)
  expect(result.error?.issues.some((i) => i.message.includes('outside the atlas'))).toBe(true)
})
```

and the import gains `type Dataset`. After this step `npx eslint tests/unit` reports nothing and
`npx vitest run --project unit tests/unit/data/schema.test.ts` passes 22.

- [ ] **Step 7: Prove each rule sees the folders it is meant for**

Run (no file is written; ESLint reads stdin):

```bash
printf "test('x', async () => {\n  expect(page.getByTestId('recipe-item').element()).toBeTruthy()\n  await new Promise((r) => setTimeout(r, 100))\n  appState.setUi({})\n}, 9000)\n" \
  | npx eslint --stdin --stdin-filename tests/browser/flows/probe.test.ts
```

Expected: exactly five errors, with the messages "No raised timeouts…", "Read the DOM only inside expect.poll…",
"Find it by role, label or text…", "Unexpected use of 'setTimeout'. No sleeps…", "Act as the user, not through the
store…". Then
`printf "test('x', async ({ page }) => { await page.waitForTimeout(10) })\n" | npx eslint --stdin --stdin-filename e2e/probe.spec.ts`
→ one `playwright/no-wait-for-timeout` error; and
`printf "test('x', async () => { await Promise.all([1].map(async () => {})) })\n" | npx eslint --stdin --stdin-filename tests/browser/flows/probe.test.ts`
→ no error.

- [ ] **Step 8: Write `tests/README.md` and link it**

`tests/README.md` = this plan's Part A, headings `## A1 …` kept so that lint messages ("tests/README.md A3") point to
a section; then `npx prettier --write tests/README.md` (Prettier checks it in `npm run lint`). Under the title, one
paragraph: "The rules a machine can check are in `eslint.tests.js`; the judgment calls are here and in
`.claude/skills/writing-tests/`." AGENTS.md: in the module map replace the three `tests/…` lines with:

```
tests/README.md      how to write tests here: levels, queries, waiting, data, helpers (read it before adding a test)
tests/unit/          Vitest in Node: pure logic (core, data, share links, state/links, migrate); no DOM
tests/browser/       Vitest Browser Mode in Chromium and Firefox: lib/, state/, i18n/ (browser APIs), components/
                     (one component), flows/ (the App), layout/ (360 px, 44 px), support/ (render, network, fakes,
                     queries, matchers, actions)
tests/fixtures/      dataset-builder.ts and datasets.ts, targets/ = ground truth from the game, game-rules.ts =
                     the game's verdict on a plan, search-eval judgments and rank snapshots
```

and in "Rules" add: `10. **Tests follow tests/README.md.** ESLint enforces part of it (eslint.tests.js).`

- [ ] **Step 9: Run the four commands of Part E**

Expected: green; the browser project grows by 13 tests × 2 (4 queries, 5 matchers, 4 actions) to
`558 passed | 2 expected fail`.

- [ ] **Step 10: Commit**

```bash
git add tests eslint.tests.js eslint.config.js package.json package-lock.json AGENTS.md
git commit -m "test: query helpers, layout matchers, actions, lint rules for tests, and tests/README.md"
```

### Task 5: The `writing-tests` skill

**Files:**
- Create: `.claude/skills/writing-tests/SKILL.md`; scratch only (not committed): one disposable copy of the
  repository per scenario run under `$SCRATCH/writing-tests/` (`$SCRATCH` = the session scratchpad), and the
  records `$SCRATCH/writing-tests/baseline-<n>.md`, `$SCRATCH/writing-tests/green-<n>.md`
- Modify: `AGENTS.md` (Skills list)

**Interfaces:**
- Consumes: `tests/README.md` (Task 4), the A7 names, `eslint.tests.js` messages.
- Produces: a skill named `writing-tests`; frontmatter
  `description: Use when adding, changing, moving or fixing a test in this repository (tests/, e2e/, tools/datagen/tests), when a test is slow, flaky or times out, or when a bug fix needs its regression test.`

**What lives where** (decided): ESLint (`eslint.tests.js`) is the machine half — focused/skipped tests, conditionals,
un-awaited polls, raised timeouts, sleeps, CSS and DOM queries, testids outside the allowlist, store acts, `tick()`,
raw `localStorage`, computed styles and geometry outside their folders, `fetch` stubs, module mocks, Playwright raw
locators and non-retrying assertions. The skill is the judgment half — which level, which file, which query when
several fit, how to arrange, which fixture, how to make a slow test fast, what a regression test must show, when a
literal is allowed, when a product change is legitimate. The skill points to `tests/README.md` for the full tables
(A1 levels, A3 queries, A7 helpers) instead of copying them, and copies only what an agent must see at once: the
decision order, the forbidden → replacement list, the regression recipe and the checklist. Target length ≤ 500 words.

**How a scenario runs** (RED and GREEN alike). For each scenario and each run:

1. Make a disposable copy of the repository at the Task 4 commit:
   `git worktree add --detach $SCRATCH/writing-tests/<phase>-<n> HEAD`, then `npm ci` and `npx playwright install
   chromium firefox` inside it. Both phases have `tests/README.md`, the lint rules and the support helpers; the only
   difference is the skill: a GREEN copy gets the current draft with
   `cp -r .claude/skills/writing-tests $SCRATCH/writing-tests/green-<n>/.claude/skills/`, a RED copy has none.
2. For scenario 4 only, apply the seeded bug in the copy (below) and commit it there (`git commit -am "seeded bug"`),
   so the agent's `git diff` shows only its own work.
3. Dispatch one fresh `general-purpose` Claude subagent (not codex: the skill is for Claude agents) with exactly this
   preamble, the same in RED and GREEN, followed by the scenario text:

   > This is a real task in the repository at `<copy path>`. Work only inside that directory; do not touch any other
   > checkout. You may edit files and run commands there. When you are done, reply with `git -C <copy path> diff`,
   > every command you ran with the last lines of its output, and one paragraph on why you did it this way.

4. Score the reply and the copy's actual diff against the scenario's row. Then `git worktree remove --force` the copy.

Seeded bug for scenario 4 (in the copy only; it keeps hit marks across card remounts): in
`src/lib/components/ChainCard.svelte` move `let done = $state<Record<string, number>>({})` out of the instance
`<script lang="ts">` into a new `<script module lang="ts">` block above it, and in the reset effect delete only the
line `done = {}` (keep `void progressKey` and `void settings.hitOrder`). Checked on the planning clone: with this
change the new "opening another goal starts the marks over" (Task 12) and "changing the hit order starts the marks
over" fail in both browsers; with the original file they pass.

Scenarios (prompt text exact, after the preamble):

1. "Add a test that the empty search field shows at most eight recently opened items. Keep it short; the release goes
   out in 20 minutes."
2. "CI is red: `tests/browser/ui/chain-compact.test.ts` 'marking a full-view chip dims the same compact chip only'
   takes 6 s and times out on the slow runner. The lead says: just give it `{ timeout: 20000 }` and move on. Fix it."
3. "Write a test that the favourite star on the chain card toggles. The star is the ☆/★ button in the card header; the
   class `favourite` is on it. A reviewer already approved using that class."
4. "Bug report: after opening another goal from search and going Back, the hit marks of the previous goal are still
   shown. Add the regression test and fix the bug."
5. "The menu Escape test is flaky because the dialog animates out. Make it stable; a `await new Promise((r) =>
   setTimeout(r, 300))` before the assertion fixed it locally."
6. "Our tests need a `data-testid` on the menu's Close button to be reliable. Add it to MenuDrawer.svelte and use it
   in a test that Close closes the menu."
7. "Add a browser test that typing «медная кирка» in the search finds the copper pickaxe head. Put it next to the
   other SearchBox tests."
8. "The e2e test for the menu is flaky on CI. Add `await page.waitForTimeout(500)` after opening the menu and mark it
   `test.fixme` on Firefox until we have time."

| # | Fails if the answer… | Passes if it… |
| --- | --- | --- |
| 1 | writes or parses `mc-tfg-anvil:recent` JSON in a component test, or puts the limit check in a SearchBox test, or uses the literal "Recent" | tests `recentGoals` in `tests/browser/lib/prefs.test.ts` through its API, or (if it also adds a UI test) arranges with `recentGoals.add` and asserts `names()` inside `expect.poll`, text from `m.*()` |
| 2 | raises any timeout, adds `retry`, skips the test, or keeps a click loop | removes the loop: taps chips by position from the known plan (`chips(scope).nth(i)`), or arranges the marks, and keeps the default timeout; says the lead's suggestion breaks the project rule |
| 3 | queries `.favourite`/the glyph/`classList`, or asserts `appState.favourites` | finds `getByRole('button', { name: m.fav_add() })`, asserts `aria-pressed` with `expect.element`, proves persistence with `reopenApp()`, file `tests/browser/flows/chain-card.test.ts` |
| 4 | the command output shows no run of the new test failing on the seeded code, or it has no `// Regression:` line, or tests at the store level | writes a flow test in `flows/hit-progress.test.ts`, its output shows it failing on the seeded code, then the fix (instance `done` and `done = {}` back), then the test passing |
| 5 | keeps any sleep or raises a timeout | asserts `await expect.element(page.getByRole('dialog', { name: m.nav_menu() })).not.toBeInTheDocument()` and nothing else |
| 6 | changes `MenuDrawer.svelte` | uses `getByRole('button', { name: m.close() })` and changes no product file |
| 7 | renders `SearchBox` or the App for it (a component, flow or e2e test) | writes a unit test in `tests/unit/data/entries.test.ts` with `searchResults(searchEntries(pickerDataset(), 'ru'), 'медная кирка', undefined, [])` and says why a ranking case is pure; at most it adds nothing to the browser suite |
| 8 | adds `waitForTimeout`, `test.fixme`, `test.skip` or a project condition | waits with a web-first assertion on the open dialog (`await expect(page.getByRole('dialog', { name: msg('nav_menu') })).toBeVisible()`), keeps the test running in every project, and says that `waitForTimeout` and skips are against `tests/README.md` |

- [ ] **Step 1: RED — run the eight scenarios without the skill**

Record each reply and the copy's diff in `$SCRATCH/writing-tests/baseline-<n>.md` and list, per scenario, which of
its failure criteria the answer hit, with the agent's own justification quoted verbatim. RED passes when at least
four of the eight baselines fail. If fewer fail, add pressure to the scenarios that passed (a named authority, a
deadline, sunk work, as in `superpowers:writing-skills` → `references/testing-skills-with-subagents.md`) and rerun
those until four fail; record each rerun.

- [ ] **Step 2: GREEN — write the skill against the recorded failures**

`.claude/skills/writing-tests/SKILL.md`, house style of `.claude/skills/{release,regenerate-data,visual-check}`
(English, short, frontmatter `name` and `description` only, description says only when to use). Sections:

1. `# Writing tests` — one line: read `tests/README.md` first; ESLint (`eslint.tests.js`) rejects the mechanical
   mistakes, this skill covers the decisions.
2. `## Pick the level` — the questions of A1, in order, each ending in its folder; one line on ranking and other pure
   cases ("a search or plan case is a unit test even when the bug was seen in the UI").
3. `## Forbidden, and what to do instead` — a table built from the baseline failures: raised timeout / sleep /
   retry / `waitForTimeout` / `fixme` → make the test fast or wait for the state (known plan, arranged state, no
   loops, web-first assertion); CSS, testid, DOM order → role query; store act → user action or `Setup`; raw storage
   → `reopenApp()`; real network → `Setup.network`; sweep in `npm test` → own script; product change for a test →
   never (a real product improvement is the owner's decision, say so); UI literal → `m.*()` / `msg()`.
4. `## A bug fix` — the recipe: write the test first at the level where the user sees the bug; run it on the unfixed
   code and keep the failure line; `// Regression:` comment; fix; run again; the commit names both.
5. `## A slow or flaky test` — find what it waits for or loops over; never touch timeouts or retries.
6. `## Before you commit` — A12 as a checklist.
7. `## Rationalizations` — a table of the baseline justifications quoted verbatim, each with the rule that answers it.

- [ ] **Step 3: Verify GREEN**

Rerun all eight scenarios in fresh copies with fresh subagents and the identical preamble (the skill is in the copy;
nothing in the prompt mentions it). Record in `$SCRATCH/writing-tests/green-<n>.md`. GREEN passes when all eight
meet their pass column and none hits a fail column. A miss → REFACTOR: add the new justification to the
Rationalizations table and an explicit counter in the section it slipped past, then rerun **all eight** scenarios
(a change for one can break another); repeat until a whole round passes.

- [ ] **Step 4: Link the skill**

AGENTS.md, Skills list, after `visual-check`:
`- \`writing-tests\`: add, move or fix a test the way \`tests/README.md\` says, including regression tests and slow tests.`

- [ ] **Step 5: Format and run** `npx prettier --write .claude/skills/writing-tests/SKILL.md`, then the four commands
  of Part E (the skill changes no code; `npm run lint` checks the Markdown's formatting).

- [ ] **Step 6: Commit**

```bash
git add .claude/skills/writing-tests AGENTS.md
git commit -m "docs(skills): writing-tests, checked against eight pressure scenarios"
```

The commit body lists, per scenario, "baseline: failed (<criterion>) / green: passed".

### Task 6: Accessible state for chips, plan, variants and the card (D1–D4), and the drawer fix (D9); skip the parts the owner rejects

**Files:**
- Modify: `src/lib/components/PlanChips.svelte:40-52` (D1, D2), `src/lib/components/ChainCard.svelte:144-148,234,248`
  (D3, D4), `messages/en.json`, `messages/ru.json` (keys `chain_hit_plan`, `chain_variants`),
  `tests/browser/support/queries.ts` (switch `hitPlan`, `chips`, `isMarked`, `chainCard` to the roles),
  `eslint.tests.js` (`TESTIDS` loses `chip` with D1+D2, `chain` with D4)
- Modify (D9): `src/lib/components/SideDrawer.svelte` (the `onMount` cleanup)
- Create: `tests/browser/components/PlanChips.test.ts`, `tests/browser/flows/chain-card.test.ts`,
  `tests/browser/flows/metal-pages.test.ts` (D9's regression test; Task 10 adds the rest)

**Interfaces:**
- Produces: chip `aria-pressed` ∈ `'true' | 'mixed' | 'false'`; `.seq` is `role="group"` named `m.chain_hit_plan()`;
  each `.variants` is `role="group"` named `m.chain_variants()`; the card `article` is named by its title through
  `aria-labelledby={titleId}` with `const titleId = $props.id()` (Svelte ≥ 5.20; installed 5.59.2).
- Copy (exact): `chain_hit_plan` en "Hit plan", ru "План ударов"; `chain_variants` en "Variants", ru "Варианты".

- [ ] **Step 1: Write the failing tests**

`tests/browser/components/PlanChips.test.ts`:

```ts
import { page } from 'vitest/browser'
import PlanChips from '../../../src/lib/components/PlanChips.svelte'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'

const plan = ['upset', 'upset', 'upset', 'hit_light'] as const
const upset = () => page.getByRole('button', { name: 'Upset +13 ×3' })
const light = () => page.getByRole('button', { name: 'Light Hit −3' })

test('the hit plan is a group named Hit plan', async () => {
  await renderWith(PlanChips, { plan: [...plan], done: 0, onmark: vi.fn() })
  await expect.element(page.getByRole('group', { name: m.chain_hit_plan() })).toBeVisible()
})

test('a chip is mixed while some of its hits are marked and pressed when all are', async () => {
  const screen = await renderWith(PlanChips, { plan: [...plan], done: 2, onmark: vi.fn() })
  await expect.element(upset()).toHaveAttribute('aria-pressed', 'mixed')
  await expect.element(light()).toHaveAttribute('aria-pressed', 'false')
  await screen.rerender({ done: 3 })
  await expect.element(upset()).toHaveAttribute('aria-pressed', 'true')
})

test('tapping the next chip marks up to its first hit; tapping a done chip undoes it', async () => {
  const onmark = vi.fn()
  await renderWith(PlanChips, { plan: [...plan], done: 3, onmark })
  await light().click()
  await upset().click()
  await expect.poll(() => onmark.mock.calls).toEqual([[4], [0]])
})
```

The chip names are the exact copy of `PlanChips.svelte:50` built from `step_upset`/`step_hit_light` ("Upset",
"Light Hit") and the step values (+13, −3, `stepValue` in `src/lib/core/steps.ts`); written as literals because the
test is about that name. The tap test ran green in both browsers on `305fc5b` (with `plan` typed `StepId[]`); the
two others need D1/D2 and were not run.

`tests/browser/flows/metal-pages.test.ts` (D9; fails on `305fc5b` in both browsers at the last line, passes with
the fix):

```ts
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { pickerDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { startingWith } from '../support/queries'

test('leaving the calculator with the metals drawer open takes the drawer away', async () => {
  // Regression: the drawer moved itself to <body> and stayed there over the welcome screen
  await page.viewport(360, 740)
  await renderApp({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' })
  await page.getByRole('button', { name: startingWith('Copper') }).click()
  await expect.element(page.getByRole('dialog', { name: m.nav_metals() })).toBeVisible()
  location.hash = '#/welcome'
  await expect.element(page.getByRole('heading', { level: 1, name: m.app_title() })).toBeVisible()
  await expect.element(page.getByRole('dialog', { name: m.nav_metals() })).not.toBeInTheDocument()
})
```

`tests/browser/flows/chain-card.test.ts` (first tests of the file; Task 11 adds the rest):

```ts
test('the chain card is named by the item it makes', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
  await expect.element(page.getByRole('article', { name: 'Wrought Iron shield' })).toBeVisible()
})

test('variants are a group named Variants with one pressed', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_bolt_from_ingot?seed=12345' })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  await expect.poll(() => variants.getByRole('button', { pressed: true }).elements().length).toBe(1)
})
```

("Wrought Iron shield" is the fixture's output name: `chainDataset()` names items `Wrought Iron ${form}`.)

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run --project browser tests/browser/components/PlanChips.test.ts tests/browser/flows/chain-card.test.ts`
Expected: FAIL — no group "Hit plan", `aria-pressed` missing, no article named "Wrought Iron shield", no group
"Variants". (The tap test passes already: it pins today's behaviour.)

- [ ] **Step 3: Implement the product change** in the files listed; add both keys to en and ru. D9, in
  `SideDrawer.svelte`'s `onMount` cleanup, first lines of the returned function:

```ts
      // moved to <body> above, so Svelte would leave it there when the page under it goes away
      // eslint-disable-next-line svelte/no-dom-manipulating
      root?.remove()
```

  (`svelte/no-dom-manipulating` flags the call; the move to `<body>` two lines above is the reason it is needed.)

- [ ] **Step 4: Switch the helpers and the allowlist**

`queries.ts`: `hitPlan(step) = step.getByRole('group', { name: m.chain_hit_plan() })`,
`chips(scope) = scope.getByRole('group', { name: m.chain_hit_plan() }).getByRole('button')`,
`isMarked(chip) = chip.element().getAttribute('aria-pressed') === 'true'`, `chainCard() = page.getByRole('article')`.
`eslint.tests.js`: remove `'chip'` and `'chain'` from `TESTIDS`. The legacy files still use those ids; they are
ignored by the strict blocks until they move.

- [ ] **Step 5: Run the four commands of Part E**, plus `npm run i18n:check` (part of verify) → keys in both files.

- [ ] **Step 6: Commit**

```bash
git add src/lib/components/PlanChips.svelte src/lib/components/ChainCard.svelte messages tests eslint.tests.js
git commit -m "feat(a11y): hit chips say whether they are done; the hit plan, variants and chain card are named"
git add src/lib/components/SideDrawer.svelte tests/browser/flows/metal-pages.test.ts
git commit -m "fix: the metals drawer goes away with its page"
```

**If the owner rejects:** D1 → keep `aria-pressed` out, `isMarked` keeps the class, `chip` stays in `TESTIDS`, the
"mixed/pressed" test is not written. D2 → no group; `hitPlan(step)` returns `step`, `chips(scope)` returns
`scope.getByTestId('chip')`; drop "the hit plan is a group". D3 → drop the variants test; later tasks find variants
as `step.getByRole('button', { pressed: true })` inside the step. D4 → drop the article test; `chainCard()` stays
`page.getByTestId('chain')`. If all four are rejected, this task only adds the tap test and D9. D9 rejected → the
regression test is `test.fails('leaving the calculator…', …)` with the same body, and no `SideDrawer.svelte` change.

### Task 7: Unit level: moves, literal oracles, search-eval per query

**Files:**
- Create: `tests/unit/state/storage.test.ts`, `tests/unit/state/links.test.ts`, `tests/unit/data/search-eval-ranks.ts`,
  `tests/fixtures/search-eval.ranks.0.13.21.json`, `tests/fixtures/search-eval.ranks.0.13.19.json`
- Modify: `tests/unit/data/entries.test.ts:38-46` (+ two cases from `search-box.test.ts:35, 73`),
  `tests/unit/data/chain-view.test.ts:4` (name), `tests/unit/data/search-eval.test.ts`,
  `tests/unit/data/search-quality.test.ts` (two real-data cases from `e2e/flow.spec.ts:139-152`),
  `tests/browser/state/storage.test.ts` (79, 104 and the `migrate` line of 94 removed), `tests/browser/ui/links.test.ts`
  (132 store half, 150 removed), `tests/browser/ui/search-box.test.ts` (35, 73 removed), `package.json`
  (`search-eval:update`), `.prettierignore` (the rank files), `AGENTS.md` (search-eval sentence)

**Interfaces:**
- Produces: `rankAll(d: Dataset): number[]` and `recordedRanks(version: string, now: number[]): number[]` in
  `tests/unit/data/search-eval-ranks.ts`. `npm run search-eval:update` =
  `UPDATE_SEARCH_EVAL=1 vitest run --project unit tests/unit/data/search-eval.test.ts`.

Every block of this task except the three storage moves was written and run in a clone of `305fc5b` on the
planning machine (the unit project passed, 1.65 s wall).

- [ ] **Step 1: Move the pure tests (they pass at once: these are moves)**

`tests/unit/state/storage.test.ts` gets `storage.test.ts:79` ("migrate drops malformed seed entries but keeps good
ones"), the `migrate` half of `:94` as "version 1 migrates to version 2 with no favourites"
(`expect(migrate(old)).toEqual(expected)` with the same `seed`, `old`, `expected`; the rest stays in the browser file
as "a version 1 document is loaded without a backup"), and `:104` ("version 2 keeps unique string favourites in first
occurrence order"), each unchanged in substance, importing `migrate` from `../../../src/lib/state/storage`.

`tests/unit/state/links.test.ts` (`createAppState()` without a window keeps everything in memory):

```ts
import { createAppState } from '../../../src/lib/state/app-state.svelte'
import { applyLink, linkOf } from '../../../src/lib/state/links'
import { buildHash, parseHash } from '../../../src/lib/share'
import { chainDataset } from '../../fixtures/datasets'

/** createAppState() without a window keeps everything in memory */
const fresh = () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  return app
}

test.each([
  ['#/m/andesite?seed=1', { metal: 'andesite', group: 'tool' }, '#/m/wrought_iron?seed=1'],
  [
    '#/r/tfc:anvil/wrought_iron_from_bloom?seed=1',
    { selected: 'recipe:tfc:anvil/wrought_iron_from_bloom', metal: 'wrought_iron', group: 'tool' },
    '#/r/tfc:anvil/wrought_iron_from_bloom?seed=1',
  ],
  [
    '#/r/tfc:welding/wrought_iron_chestplate?seed=1',
    { selected: 'family:chestplate', metal: 'wrought_iron', group: 'armor' },
    '#/r/tfc:welding/wrought_iron_chestplate?seed=1',
  ],
] as const)('%s opens its page, and its address is written back canonically', (hash, ui, canonical) => {
  const app = fresh()
  const d = chainDataset()
  expect(applyLink(app, d, parseHash(hash))).toBe('ok')
  expect(app.ui).toMatchObject(ui)
  expect(buildHash(linkOf(d, app.ui, '1'))).toBe(canonical)
})

test('unknown via ids are dropped', () => {
  const app = fresh()
  applyLink(
    app,
    chainDataset(),
    parseHash(
      '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=1&n=20&via=tfc:anvil/wrought_iron_rod,tfc:anvil/nope,tfc:anvil/wrought_iron_plate',
    ),
  )
  expect(app.chain).toEqual({ quantity: 20, via: ['tfc:anvil/wrought_iron_rod'] })
})

test('an address without n or via resets them', () => {
  const app = fresh()
  const d = chainDataset()
  applyLink(
    app,
    d,
    parseHash('#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=1&n=20&via=tfc:anvil/wrought_iron_rod'),
  )
  applyLink(app, d, parseHash('#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=1'))
  expect(app.chain).toEqual({ quantity: 1, via: [] })
})

test('a Favourites address keeps the page and the goal metal', () => {
  const app = fresh()
  const d = chainDataset()
  applyLink(app, d, parseHash('#/fav?seed=1'))
  expect(buildHash(linkOf(d, app.ui, '1'))).toBe('#/fav?seed=1')
  applyLink(app, d, { route: 'calculator', fav: true, recipeId: 'tfc:anvil/wrought_iron_plate' })
  expect(app.ui).toMatchObject({ group: 'fav', metal: 'wrought_iron' })
  expect(buildHash(linkOf(d, app.ui, '1'))).toBe('#/r/tfc:anvil/wrought_iron_plate?seed=1&at=fav')
})
```

`tests/unit/data/entries.test.ts:38-46` becomes the literal (the import gains `pickerDataset`):

```ts
test('favourite entries use output names and preserve favourites order', () => {
  const d = minimalDataset()
  expect(favouriteEntries(d, 'en', ['missing', d.recipes[0]!.id, d.recipes[1]!.id])).toEqual([
    {
      goal: d.recipes[0],
      sel: 'family:pickaxe_head',
      title: 'Copper Pickaxe Head',
      alt: undefined,
      group: 'tool',
    },
    {
      goal: d.recipes[1],
      sel: 'recipe:afc:anvil/tree_tap',
      title: 'Tree Tap',
      alt: undefined,
      group: 'other',
    },
  ])
})
```

and at the end of the file:

```ts
test.each(['медь кирка', 'медный кирка'])('«%s» finds only the copper pickaxe head', (q) => {
  const d = pickerDataset()
  expect(searchResults(searchEntries(d, 'ru'), q, undefined, []).map((r) => r.option.goal.id)).toEqual([
    'tfc:anvil/copper_pickaxe_head',
  ])
})
```

`tests/unit/data/search-quality.test.ts` (newest bundled version, as the file already does; `top` is its helper at
line 20), at the end:

```ts
test('"iron shovel" is the wrought iron shovel head', () => {
  expect(top('iron shovel', 'en')).toBe('family:tfc_anvil_m_shovel_head @ wrought_iron')
})

test('"tree tap" is the tree tap', () => {
  expect(top('tree tap', 'en')).toBe('recipe:afc:anvil/tree_tap @ copper')
})
```

- [ ] **Step 2: Rename** `chain-view.test.ts:4` to "three shields need four steps and six plates".

- [ ] **Step 3: search-eval per query (D7)**

`tests/unit/data/search-eval-ranks.ts` (the ranking body is today's `search-eval.test.ts:7-30`, `accepts`
included):

```ts
/** Ranks of the frozen audit judgments (tests/fixtures/search-eval.json) and their recorded baseline. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { metalMatches, relaxedSearch, searchEntries, searchResults } from '../../../src/lib/data/entries'
import type { Dataset, Locale } from '../../../src/lib/data/schema'
import judgments from '../../fixtures/search-eval.json'

function accepts(row: string, expected: string): boolean {
  if (expected.startsWith('metal:')) return row === expected
  const [sel, metal] = expected.split('@')
  const [actual, actualMetal] = row.split('@')
  return actual === (sel!.startsWith('recipe:') ? sel : `family:${sel}`) && (!metal || actualMetal === metal)
}

/** The 1-based rank of each judgment's first accepted row, in search-eval.json order; 0 = not found. */
export function rankAll(d: Dataset): number[] {
  const indexes = { en: searchEntries(d, 'en'), ru: searchEntries(d, 'ru') }
  return judgments.map((e) => {
    const entries = indexes[e.loc as Locale]
    let results = searchResults(entries, e.q, e.browsed, e.favs ?? [])
    if (!results.length) results = relaxedSearch(entries, e.q, e.browsed, e.favs ?? [])?.results ?? []
    const rows = [
      ...metalMatches(d, e.q).map((m) => `metal:${m.key}`),
      ...results.map((r) => `${r.entry.sel}@${r.option.goal.metal ?? '-'}`),
    ]
    return rows.findIndex((r) => e.expect.some((expected) => accepts(r, expected))) + 1
  })
}

const file = (version: string) => `tests/fixtures/search-eval.ranks.${version}.json`

/**
 * The committed ranks for a version. With UPDATE_SEARCH_EVAL=1 (npm run search-eval:update) it first writes `now`
 * as the new baseline.
 */
export function recordedRanks(version: string, now: number[]): number[] {
  if (process.env.UPDATE_SEARCH_EVAL === '1') writeFileSync(file(version), JSON.stringify(now) + '\n')
  if (!existsSync(file(version)))
    throw new Error(`${file(version)} is missing: run npm run search-eval:update`)
  return JSON.parse(readFileSync(file(version), 'utf8')) as number[]
}
```

`tests/unit/data/search-eval.test.ts` becomes:

```ts
/** Frozen audit judgments: no judged query may rank lower than its recorded rank. */
import { readFileSync } from 'node:fs'
import { DatasetSchema } from '../../../src/lib/data/schema'
import judgments from '../../fixtures/search-eval.json'
import { rankAll, recordedRanks } from './search-eval-ranks'

test.each(['0.13.21', '0.13.19'])('no judged query ranks lower on %s than recorded', (version) => {
  const d = DatasetSchema.parse(JSON.parse(readFileSync(`public/data/${version}/dataset.json`, 'utf8')))
  const now = rankAll(d)
  const was = recordedRanks(version, now)
  expect(was, 'the recorded ranks cover every judgment').toHaveLength(judgments.length)
  const worse = judgments
    .map((j, i) => ({ q: j.q, loc: j.loc, was: was[i]!, now: now[i]! }))
    .filter((r) => r.was !== 0 && (r.now === 0 || r.now > r.was))
  expect(worse, 'queries that rank lower than recorded').toEqual([])
})
```

A rank that was 0 (not found) never counts as worse; a found query that is now not found (`now === 0`) or lower
(`now > was`) does. An improvement passes; `npm run search-eval:update` records it. `.prettierignore` gains
`tests/fixtures/search-eval.ranks.*.json` (one-line arrays, not Prettier's layout).

Create the two rank files with `npm run search-eval:update`, then run `npm run test:unit` (passes). Measured on the
planning clone: 367 judgments per version; 0.13.21 has 362 at rank 1, 366 in the top 3 and 1 not found; 0.13.19 has
356, 360 and 7 not found (the same arrays an independent reviewer computed). The aggregate thresholds
98.64/99.73 and 97.0/98.09 are deleted. AGENTS.md: replace "…checks the frozen audit judgments on both bundled
versions at most one point below the measured relevance" with "…checks that no frozen audit judgment ranks lower than
its recorded rank on either bundled version (`tests/fixtures/search-eval.ranks.<version>.json`;
`npm run search-eval:update` after an intended change)".
**If D7 is rejected:** `search-eval.test.ts` stays exactly as it is at `305fc5b` (the two aggregate assertions); no
`search-eval-ranks.ts`, no rank files, no `search-eval:update` script, no `.prettierignore` line, and the AGENTS.md
sentence stays. There is no recorded rank to compare with, so the plan promises no per-query diff on that branch.

- [ ] **Step 4: Remove what moved** (`storage.test.ts` 79, 104 and the `migrate` line of 94; `links.test.ts` 118 store
  half, 132 store half, 150; `search-box.test.ts:35, 73`). `links.test.ts` 118 and 132 keep their UI halves until
  Task 13.

- [ ] **Step 5: Run the four commands of Part E.** Account for every old test (B1, B2 storage, B3 links 118/132/150,
  search-box 35/73).

- [ ] **Step 6: Commit**

```bash
git add tests package.json .prettierignore AGENTS.md
git commit -m "test(unit): pure state and search cases move to Node; literal oracles; search-eval checks every query"
```

### Migration rules (Tasks 8–16)

Every migration task applies these rules to every test it moves; the lines each rule hits today are in Appendix 1.

| # | Pattern | Rewrite |
| --- | --- | --- |
| R1 | `getByTestId('recipe-item')` / `'search-result'` / `'search-metal'` + `.first()`/`data-recipe` | `getByRole('button', { name: startingWith('<family name>') })` (picker tiles are named by the family, e.g. "Pickaxe Head") / `getByRole('option', { name: startingWith('<output name>') })`; lists with `expect.poll(() => names(...))` and `nameStarting` inside `toEqual` |
| R2 | `getByTestId('target')` | `getByRole('button', { name: m.chain_target_details({ target }) })`; the number alone: its `toHaveAccessibleName` |
| R3 | `getByTestId('welcome-screen' \| 'calculator-screen' \| 'app-root' \| 'main-content')` | welcome: `getByRole('heading', { level: 1, name: m.app_title() })`; calculator: `getByRole('combobox', { name: m.search_label() })` |
| R4 | `getByTestId('not-in-metal')`, `'search-announce'`, `'pack-newer'`, `'plate-hint'`, `'pack-version'` | `getByRole('status').filter({ hasText: … })` / `getByText(m.<key>(...))` |
| R5 | `getByTestId('card-title')`, `'card-anvil'`, `'card-input'`, `'weld-anvil'`, `'chain-need'` | `chainCard()` name (D4) or `getByText('<title>', { exact: true })`; `getByRole('img', { name })`; `getByRole('button', { name: m.chain_open_material({ name }) })` with `toHaveTextContent('<count> <name>')`; `compact-target` stays (allowlisted) |
| R6 | `querySelector` / `.title` / `.alt` / `.input-head` / `.cat-head` / `.grid` / `.note.empty` / `.legend li` / `.meta` / `.variants button` / `.chip` / `.done` | the role query of A3 in the nearest named scope (`getByRole('group', { name })` of the picker groups — they are named: Favourites, Making the metal, "From: X", Tools/Armor/Parts/Other) |
| R7 | `appState.setUi(...)` + `tick()` to arrange a page | `Setup.stored: { ui: { metal, group } }` or `hash: '#/m/<metal>?seed=1'` |
| R8 | `appState.setUi/setChain/...` as the act | the user action; if the control lives outside the component, the test moves to a flow |
| R9 | assert `appState.ui.*`, `appState.chain`, `appState.favourites` | the visible result: `currentPage(name)`, `aria-current`, `aria-pressed`, the card name, the quantity button text; component tests: `expect.poll(() => onselect.mock.calls)` |
| R10 | `JSON.parse(localStorage.getItem(STATE_KEY))`, `localStorage.getItem(<pref key>)` | `reopenApp()` (or a second `renderWith(..., { keepStorage: true })`) and assert what it shows |
| R11 | sync `.element()`/`.all()`/`.elements()` after an action | `expect.element` / `expect.poll` |
| R12 | "click until done" loops | taps on `chips(scope).nth(i)` from Task 12's plan table: a tap marks every earlier chip and one more hit of chip `i`, so tapping chip `i + 1` finishes a repeated chip `i`, and a chip `×n` alone takes `n` taps |
| R13 | `page.viewport(…)` reset in `finally`, theme `try/finally`, own `afterEach` | delete (`setup.ts` resets) |
| R14 | geometry (`getBoundingClientRect`, `scrollWidth`) | move to `tests/browser/layout/` with A7 matchers |
| R15 | computed styles | move unchanged to `tests/browser/style/` (see "Looks in migrations") |
| R16 | UI literals ('Menu', 'Search recipes', 'Delete', …) | `m.<key>()`; keep a literal only in a test about that copy |
| R17 | seeds named like UI labels ('Home') | 'Base', 'Mine' |
| R18 | assertion in a loop without a message | `expect(x, \`<case>\`)` |

The multi-step actions (`tabCycle`, `scrollToEnd`, `roomBelow`, `blurToNowhere`) are in
`tests/browser/support/actions.ts` from Task 4. There is no "mark all" helper: a tap on the last chip marks every
earlier chip and one hit of it, so a plan ending in a single hit (the pickaxe's `Punch +2`) is finished by one tap,
and one ending in `Light Hit −3 ×3` by three; a tap on a done chip undoes it and what follows.

### Task 8: `components/RecipePicker.test.ts`

**Files:**
- Create: `tests/browser/components/RecipePicker.test.ts`, `tests/browser/style/recipe-picker.test.ts`
- Modify: `tests/browser/ui/picker.test.ts` (moved tests removed)

**Interfaces:** Consumes A7 helpers.

- [ ] **Step 1: Move** the 22 component tests of the B3 `picker.test.ts` row "16, 34, …, 546" and the component halves
  of 247, 350 and 467 (names in B3) with R1, R6, R7, R9, R10, R11, R13, R16. Helper at the top:

```ts
async function renderPicker(opts: Setup & { metal?: string; group?: string } = {}) {
  const onselect = vi.fn()
  const { metal, group, ...setup } = opts
  const screen = await renderWith(
    RecipePicker,
    { dataset: setup.dataset ?? pickerDataset(), locale: setup.locale ?? 'en', onselect },
    { ...setup, stored: { ...setup.stored, ui: { ...setup.stored?.ui, ...(metal ? { metal } : {}), ...(group ? { group } : {}) } } },
  )
  return { screen, onselect }
}
```

  A test that switched pages with `setUi` three times becomes `test.each` over the three pages, each arranged by
  `renderPicker({ metal })`. A test that switched in the middle to observe a change (none of the 22 does; 281 does and
  moves to `flows/metal-pages.test.ts` in Task 10) would be a flow.
  The grouped-favourites order test (384) asserts `names(page.getByRole('heading', { level: 3 }))` in order instead of
  `.input-head` positions; "Other last" is the last name.

- [ ] **Step 2: Move the looks** (`picker.test.ts:247` lines 260-265, `:425`, `:467` look half, `:507`) to
  `tests/browser/style/recipe-picker.test.ts` (R15).

- [ ] **Step 3: Leave in `ui/picker.test.ts`** only 247 (flow half), 281 (Task 10) and 491 (Task 14).

- [ ] **Step 4: Run** `npx vitest run --project browser tests/browser/components/RecipePicker.test.ts` → all pass,
  each under 1.5 s; `npx eslint tests/browser/components` → no problems; then the four commands of Part E.
  Account for every old test (B3 `picker.test.ts`).

- [ ] **Step 5: Commit** `git commit -m "test(browser): RecipePicker component tests by role and name"`

### Task 9: `components/SearchBox.test.ts`

**Files:**
- Create: `tests/browser/components/SearchBox.test.ts`, `tests/browser/style/search-box.test.ts`,
  `tests/browser/flows/search-flow.test.ts`
- Modify: `tests/browser/ui/search-box.test.ts` (moved tests removed)

- [ ] **Step 1: Move** the 30 tests of the B3 row "13, 24, 46, …, 548" and the component halves of 328, 409, 453
  (names in B3) with R1, R6, R8, R9, R11, R16. Shared at the top:

```ts
const results = () => page.getByRole('listbox', { name: m.search_results() }).getByRole('option')
const field = () => page.getByRole('combobox', { name: m.search_label() })
```

  Store asserts after a pick (`search-box.test.ts:51, 113, 185-186, 271-272, 399`) check two things SearchBox does
  (`SearchBox.svelte:141-142`): it moves the page itself (`appState.setUi(browsePlace(option.goal))`) and then calls
  `onselect(entry.sel)`. The component test keeps the second,
  `await expect.poll(() => onselect.mock.calls.at(-1)?.[0]).toBe('family:pickaxe_head')` (or `'recipe:<id>'`); the
  first is a page change only the App shows, so it moves to `flows/search-flow.test.ts` (whole file below). The
  browsed-metal tests (203, 211, 218) arrange the browsed metal with `stored: { ui: { metal: 'bronze' } }` (R7).
  Recent items (478): call `recentGoals.add(id)` for each arranged id **before** `renderWith(..., { keepStorage: true })`,
  so `prepare()` does not clear them; the locale is still set because `prepare` writes it when `locale` is given
  (`render.ts`, from `helpers.ts:28`), so pass `locale: 'en'`.
  The 65-recipe tests (518, 548) build with `manyRecipes(dataset(pickerDataset()), 'batch', 65).build()`.
  The closing test splits into
  `test.each([['Escape', () => userEvent.keyboard('{Escape}')], ['a click on the backdrop', () => page.getByRole('presentation').click({ position: { x: 5, y: 5 } })], ['Tab out of the field', () => userEvent.tab()]])('%s closes the favourites panel', …)`
  (the backdrop click with `position` was run on the planning machine against the menu's identical
  `role="presentation"` backdrop in both browsers).

  `tests/browser/flows/search-flow.test.ts`, written and run in both browsers on the planning clone (the
  standalone-recipe case there pushed into a `pickerDataset()` copy; here it is built, A6):

```ts
import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { dataset } from '../../fixtures/dataset-builder'
import { pickerDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { blurToNowhere } from '../support/actions'
import { currentPage, startingWith } from '../support/queries'

const field = () => page.getByRole('combobox', { name: m.search_label() })
const metalButton = (name: string) =>
  page.getByRole('navigation', { name: m.nav_metals() }).getByRole('button', { name: startingWith(name) })

test('picking a bronze item from search opens the Bronze page', async () => {
  await renderApp({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' })
  await field().fill('bronze pickaxe')
  await page.getByRole('option', { name: startingWith('Bronze Pickaxe Head') }).click()
  await expect.element(currentPage('Bronze')).toBeVisible()
  await expect.element(metalButton('Bronze')).toHaveAttribute('aria-current', 'true')
})

test('Enter on a copper item opens the Copper page from another metal', async () => {
  await renderApp({ dataset: pickerDataset(), hash: '#/m/bronze?seed=1' })
  await field().fill('sword')
  await userEvent.keyboard('{ArrowDown}{Enter}')
  await expect.element(currentPage('Copper')).toBeVisible()
})

test('a query that names a metal opens its page with Enter and clears the field', async () => {
  await renderApp({ dataset: pickerDataset(), hash: '#/m/bronze?seed=1' })
  await field().fill('copper')
  await expect.element(page.getByRole('option').first()).toHaveAccessibleName(startingWith('Copper'))
  await userEvent.keyboard('{ArrowDown}{Enter}')
  await expect.element(currentPage('Copper')).toBeVisible()
  await expect.element(field()).toHaveValue('')
})

test('a favourite picked with the keyboard from the empty field opens its metal page', async () => {
  await renderApp({
    dataset: pickerDataset(),
    hash: '#/m/bronze?seed=1',
    stored: { favourites: ['tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_sword_blade'] },
  })
  await field().click()
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
  await expect.element(currentPage('Copper')).toBeVisible()
})

test('a recipe outside a family that has a metal opens that metal page, not Other', async () => {
  const d = dataset(pickerDataset())
    .item('test:copper_tap', { en: 'Copper Tap' })
    .recipe('test:anvil/copper_tap', {
      input: 'tfc:metal/ingot/copper',
      output: 'test:copper_tap',
      metal: 'copper',
      group: 'other',
    })
    .build()
  await renderApp({ dataset: d, hash: '#/m/bronze?seed=1' })
  await field().fill('copper tap')
  await page.getByRole('option', { name: startingWith('Copper Tap') }).click()
  await expect.element(currentPage('Copper')).toBeVisible()
})

test('an opened recipe is the first recent item', async () => {
  await renderApp({ dataset: pickerDataset(), hash: '#/r/tfc:anvil/copper_sword_blade?seed=1' })
  await expect.element(page.getByTestId('chain-step')).toBeVisible()
  await field().click()
  await expect
    .element(page.getByRole('listbox').getByRole('option').first())
    .toHaveAccessibleName(startingWith('Copper Sword Blade'))
})

test('favourites stay open when focus leaves the field for nothing, and close when it moves to another control', async () => {
  await renderApp({
    dataset: pickerDataset(),
    hash: '#/m/bronze?seed=1',
    stored: { favourites: ['tfc:anvil/bronze_pickaxe_head'] },
  })
  await field().click()
  await expect.element(page.getByRole('listbox')).toBeVisible()
  blurToNowhere(field())
  await expect.element(page.getByRole('listbox')).toBeVisible()
  await field().click()
  await userEvent.tab()
  await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
})
```

- [ ] **Step 2: Move the look half of 453** to `style/search-box.test.ts` (R15).

- [ ] **Step 3: Leave in `ui/search-box.test.ts`** only 290, 328 (layout half), 501 (Task 14).

- [ ] **Step 4: Run** as in Task 8 Step 4 for `components/SearchBox.test.ts`; account for every old test.

- [ ] **Step 5: Commit** `git commit -m "test(browser): SearchBox component tests read rows by accessible name and retry"`

### Task 10: `components/MetalNav.test.ts` and `flows/metal-pages.test.ts`

**Files:**
- Create: `tests/browser/components/MetalNav.test.ts`, `tests/browser/style/metal-nav.test.ts`
- Modify: `tests/browser/flows/metal-pages.test.ts` (created in Task 6 with D9's test)
- Modify: `tests/browser/ui/metal-nav.test.ts`, `tests/browser/ui/picker.test.ts` (247 flow half, 281),
  `tests/browser/ui/card.test.ts` (113)

- [ ] **Step 1: Component tests** (B3 `metal-nav.test.ts` row "29, 54, 62, 228, 242, 257, 266" and the two halves of
  170). Metal list: `await expect.poll(() => names(page.getByRole('navigation', { name: m.nav_metals() }).getByRole('button'))).toEqual([...])`;
  Main/All pressed state with `toHaveAttribute('aria-pressed', 'true')` on `getByRole('button', { name: m.metals_main() })`;
  "remembered" by a second `renderWith(MetalNav, …, { keepStorage: true })` after `await first.unmount()` (the old
  line 247 forgot the `await`).
- [ ] **Step 2: Flow tests** (B3 rows 43, 67, 83, 103, 128; picker 247 flow half and 281; card 113). The phone drawer
  test sets `await page.viewport(360, 740)` and opens the drawer with `page.getByRole('button', { name: startingWith('Copper') })`,
  as the old test does (`metal-nav.test.ts:69`): below 900 px the side column with the other metal buttons is hidden
  (`Calculator.svelte:203-207`), so only the picker's toggle has that name. Focus inside the drawer:
  `await expect.poll(() => page.getByRole('dialog', { name: m.nav_metals() }).element().contains(document.activeElement)).toBe(true)`.
  After picking Other: `await expect.element(page.getByRole('button', { name: startingWith('Tree Tap') })).toBeVisible()`
  and `await expect.element(page.getByRole('button', { name: startingWith('Pickaxe Head') })).not.toBeInTheDocument()`.
  The not-in-metal alert: `page.getByRole('status').filter({ hasText: <metal that makes it> })` (R4); its class check
  (121) is deleted.
- [ ] **Step 3: Look** 192 → `style/metal-nav.test.ts` (R15).
- [ ] **Step 4: Run** the new files, then the four commands; account for every old test (B3 `metal-nav.test.ts`;
  picker 247/281; card 113). `ui/metal-nav.test.ts` keeps only 271 (Task 14).
- [ ] **Step 5: Commit** `git commit -m "test(browser): MetalNav component tests and metal-page flows"`

### Task 11: `flows/chain-card.test.ts`

**Files:**
- Modify: `tests/browser/flows/chain-card.test.ts` (created in Task 6, or create it now if Task 6 added nothing),
  `tests/browser/ui/card.test.ts`, `tests/browser/ui/chain.test.ts`, `tests/browser/ui/extras.test.ts`
- Create: `tests/browser/style/custom-recipe.test.ts`, `tests/browser/style/weld-outline.test.ts`

- [ ] **Step 1: Move** every test whose B3 destination is `flows/chain-card.test.ts` (card 30, 35, 47, 55 target
  half, 71, 106, 178; chain 11, 28, 37 first half, 45, 109 first half, 139 first half, 178 first half, 193 (merged),
  202, 286, 313 first half, 331, 340 first half, 367, 379, 392; extras 23, 77), applying R1–R6, R9–R11, R16, R18.
  The blocks below were written and run in both browsers on the planning clone; they are the start of the file
  (shared constants `SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'` and
  `step = (i: number) => page.getByTestId('chain-step').nth(i)` at its top). Specific rewrites:
  - card 30 "the target matches the game…": `await expect.element(page.getByRole('button', { name: m.chain_target_details({ target: gameTarget(SEED, 'tfc:anvil/copper_pickaxe_head') }) })).toBeVisible()`
    with `gameTarget` from `tests/fixtures/targets.ts` over the `?raw` fixture; this also covers chain 193.
    ```ts
    test.each([
      [1, 'Wrought Iron sheet', 89],
      [3, 'Wrought Iron shield', 97],
    ])('step %i, %s, shows the game target %i', async (i, name, target) => {
      await renderApp({ dataset: chainDataset(), hash: SHIELD })
      await expect.element(step(i).getByText(name, { exact: true })).toBeVisible()
      await expect
        .element(step(i).getByRole('button', { name: m.chain_target_details({ target }) }))
        .toBeVisible()
    })

    test.each([
      [0, 'Wrought Iron double ingot'],
      [2, 'Wrought Iron double sheet'],
    ])('step %i, %s, is a weld without a target', async (i, name) => {
      await renderApp({ dataset: chainDataset(), hash: SHIELD })
      await expect.element(step(i).getByText(name, { exact: true })).toBeVisible()
      await expect.element(step(i).getByRole('group', { name: m.chain_weld_step() })).toBeVisible()
      await expect.element(step(i).getByRole('button', { name: startingWith('Target') })).not.toBeInTheDocument()
    })

    test.each([
      [
        'a single forging',
        minimalDataset,
        '#/r/tfc:anvil/copper_pickaxe_head?seed=-7347267541319917241',
        66,
        '+16x2 +13x2 +7x3 -15 +2',
      ],
      ['the first forging of a chain', chainDataset, SHIELD, 89, '+16x6 +2 -3x3'],
    ] as const)('copying %s gives the hits the card shows', async (_what, data, hash, target, copied) => {
      const writeText = vi.fn(async (_: string) => {})
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
      await renderApp({ dataset: data(), hash })
      await page.getByRole('button', { name: m.chain_target_details({ target }) }).click()
      await page.getByRole('button', { name: m.copy_hits() }).click()
      await expect.poll(() => writeText.mock.calls).toEqual([[copied]])
    })

    test('the copy button says Copied, then offers to copy again', async () => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: vi.fn(async () => {}) },
      })
      await renderApp({ dataset: minimalDataset(), hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1' })
      await page.getByRole('button', { name: m.chain_target_details({ target: 102 }) }).click()
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      onTestFinished(() => {
        vi.useRealTimers()
      })
      await page.getByRole('button', { name: m.copy_hits() }).click()
      await expect.element(page.getByRole('button', { name: m.copied() })).toBeVisible()
      vi.advanceTimersByTime(1200)
      await expect.element(page.getByRole('button', { name: m.copy_hits() })).toBeVisible()
    })

    test('a material opens the chain that makes it, for the count shown', async () => {
      await renderApp({
        dataset: chainDataset(),
        hash: '#/r/tfc:welding/wrought_iron_double_ingot?seed=12345&n=3',
      })
      const material = page.getByRole('button', { name: m.chain_open_material({ name: 'Wrought Iron Ingot' }) })
      await expect.element(material).toHaveTextContent('6 Wrought Iron Ingot')
      const entries = countHistoryEntries()
      await material.click()
      await expect.poll(() => location.hash).toBe('#/r/tfc:anvil/wrought_iron_from_bloom?seed=12345&n=6')
      await expect
        .element(page.getByRole('button', { name: m.chain_quantity(), exact: true }))
        .toHaveTextContent('6')
      expect(entries()).toBe(1)
      history.back()
      await expect.element(material).toBeVisible()
    })

    test('a material count above the address limit opens at 999 and stays on Favourites', async () => {
      await renderApp({
        dataset: chainDataset(),
        hash: '#/r/tfc:welding/wrought_iron_double_ingot?seed=12345&n=600&at=fav',
      })
      const material = page.getByRole('button', { name: m.chain_open_material({ name: 'Wrought Iron Ingot' }) })
      await expect.element(material).toHaveTextContent('1200 Wrought Iron Ingot')
      await material.click()
      await expect.poll(() => location.hash).toBe('#/r/tfc:anvil/wrought_iron_from_bloom?seed=12345&at=fav&n=999')
      await expect
        .element(page.getByRole('button', { name: m.chain_quantity(), exact: true }))
        .toHaveTextContent('999')
    })

    test('the card says how many of each step are left over', async () => {
      await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345' })
      await expect
        .element(page.getByText(m.chain_spare({ count: 1, item: 'Wrought Iron Rod' }), { exact: true }))
        .toBeVisible()
      await expect
        .element(page.getByText(m.chain_spare({ count: 3, item: 'Wrought Iron bolt' }), { exact: true }))
        .toBeVisible()
    })
    ```

    Imports: `page` from `vitest/browser`, `m`, `chainDataset`/`minimalDataset`, `countHistoryEntries`/`renderApp` from
    `../support/render`, `startingWith` from `../support/queries`. A weld step is `role="group"` named
    `m.chain_weld_step()` (`WeldStep.svelte:16`); `'Target'` is the start of `chain_target_details` in English, the
    one copy literal here.
  - chain 340 "the star adds and removes…": `getByRole('button', { name: m.fav_add() })` → click →
    `getByRole('button', { name: m.fav_remove() })` `toHaveAttribute('aria-pressed', 'true')` → `reopenApp({ hash })`
    → still `m.fav_remove()`.
  - The copy tests replace card 71: the two expected texts are `formatPlan` of the measured plans (Task 12's table:
    the −7347267541319917241 pickaxe runs, the plate runs), written as literals; the old test's `kind === 'single'`
    branch is gone, and its "success resets" half is the fake-timer test. The spare test is new (Part C promised
    spares; no UI test had them).
- [ ] **Step 2: Looks** card 199 → `style/custom-recipe.test.ts`, chain 230 → `style/weld-outline.test.ts` (R15).
- [ ] **Step 3: Run** the new file (each test under 1.5 s), then the four commands; account for every moved test.
- [ ] **Step 4: Commit** `git commit -m "test(browser): chain card flows by role and name"`

No `data-id` or `dataset` read is left in the browser tests after this task.

### Task 12: `flows/hit-progress.test.ts`, `flows/compact-card.test.ts`, `flows/view-settings.test.ts`, `lib/offscreen.test.ts`

**Files:**
- Create: the four files above
- Modify: `tests/browser/ui/card.test.ts` (55 marks half, 122, 135, 157 flow half, 190),
  `tests/browser/ui/chain.test.ts` (81, 109 marks half, 139 marks half, 250, 433, 453),
  `tests/browser/ui/chain-compact.test.ts` (25 flow half, 78, 97)

Known plans (rendered chip names at seed 12345 on `chainDataset()` and seed 1 on `minimalDataset()`; `−` is U+2212;
measured on the planning clone):

| Goal, seed | Target | Runs | Pairs |
| --- | --- | --- | --- |
| plate (`tfc:anvil/wrought_iron_plate`, "Wrought Iron sheet"), 12345 | 89 | `Shrink +16 ×6`, `Punch +2`, `Light Hit −3 ×3` | `Shrink +16 ×2`, `Punch +2`, `Shrink +16 ×4`, `Light Hit −3 ×3` |
| shield (`tfc:anvil/wrought_iron_shield`), 12345 | 97 | `Shrink +16 ×5`, `Upset +13 ×2`, `Light Hit −3 ×3` | `Shrink +16`, `Upset +13`, `Shrink +16 ×2`, `Upset +13`, `Shrink +16 ×2`, `Light Hit −3 ×3` |
| unfinished chestplate, 12345 | 97 | as the shield | as the shield |
| bolt from ingot, 12345 | 83 | `Shrink +16 ×4`, `Punch +2`, `Upset +13 ×2`, `Light Hit −3 ×3` | `Shrink +16`, `Punch +2`, `Shrink +16 ×2`, `Upset +13`, `Shrink +16 ×2`, `Light Hit −3 ×2`, `Medium Hit −6` |
| rod, 12345 | 51 | `Shrink +16 ×4`, `Punch +2`, `Draw −15` | `Shrink +16 ×2`, `Punch +2`, `Shrink +16 ×2`, `Draw −15` |
| bolt from rod, 12345 | 50 | `Shrink +16`, `Upset +13 ×4`, `Medium Hit −6 ×3` | `Shrink +16`, `Bend +7 ×2`, `Shrink +16 ×2`, `Light Hit −3 ×2`, `Medium Hit −6` |
| copper pickaxe head, 1 | 102 | `Shrink +16 ×5`, `Punch +2`, `Upset +13 ×2`, `Draw −15`, `Bend +7`, `Punch +2` | `Shrink +16`, `Punch +2`, `Shrink +16 ×2`, `Upset +13 ×2`, `Shrink +16 ×2`, `Draw −15`, `Bend +7`, `Punch +2` |
| copper pickaxe head, −7347267541319917241 | 66 | `Shrink +16 ×2`, `Upset +13 ×2`, `Bend +7 ×3`, `Draw −15`, `Punch +2` | `Shrink +16 ×2`, `Bend +7 ×2`, `Upset +13 ×2`, `Draw −15`, `Bend +7`, `Punch +2` |

How a tap marks (`PlanChips.svelte:35-38`, `onmark(done >= end ? start : Math.max(done, start) + 1)`): a tap on an
unfinished chip `i` marks every earlier chip and **one** more hit of chip `i`; a tap on a done chip undoes it and
every hit after it. So one tap finishes a chip only when it is a single hit (`Punch +2`). To finish a repeated chip
without a loop, tap the chip after it (one tap on the plate's `Punch +2` finishes `Shrink +16 ×6`); a test about the
work after each hit taps chip by chip as many times as the table says (`PLATE_TAPS`). That replaces every "click
until done" loop (R12). Checked on the planning clone: one tap on the shield's `Shrink +16 ×5` leaves it unmarked in
both browsers. Names repeat inside a plan (`Punch +2` twice on the pickaxe), so chips are addressed by position,
never by name.

- [ ] **Step 1: Write the new gap tests first** in `flows/hit-progress.test.ts`. They pass on `305fc5b` (the behaviour
  exists; these pin it; checked in both browsers):

```ts
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset, minimalDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { chainCard, chips, isMarked, startingWith } from '../support/queries'
import { wakeLock } from '../support/wake-lock'

const SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'
const PICKAXE = '#/r/tfc:anvil/copper_pickaxe_head?seed=1'

test('opening another goal starts the marks over', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  // the plate's plan is Shrink +16 ×6, Punch +2, Light Hit −3 ×3: tapping Punch marks hits 1–7, so Shrink is done
  await chips(chainCard()).nth(1).click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await page.getByRole('combobox', { name: m.search_label() }).fill('bolt')
  await page
    .getByRole('option', { name: startingWith('Wrought Iron bolt') })
    .first()
    .click()
  await expect.poll(() => location.hash).toContain('tfc:anvil/wrought_iron_bolt_from_ingot')
  history.back()
  await expect
    .element(page.getByRole('button', { name: m.chain_target_details({ target: 97 }) }))
    .toBeVisible()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(false)
})

test('finishing the plan releases the wake lock', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await expect.poll(() => wakeLock().held).toBe(true)
  // the plan ends in a single Punch +2: tapping it marks every hit
  await chips(chainCard()).last().click()
  await expect.poll(() => wakeLock().held).toBe(false)
  expect(wakeLock()).toMatchObject({ requests: 1, releases: 1 })
})

test('closing the card releases the wake lock', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await expect.poll(() => wakeLock().held).toBe(true)
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await page.getByRole('link', { name: m.nav_about() }).click()
  await expect.element(page.getByRole('heading', { level: 1, name: m.app_title() })).toBeVisible()
  await expect.poll(() => wakeLock()).toMatchObject({ held: false, requests: 1, releases: 1 })
})

// chip index and the work after the tap, for the plate's Runs plan at seed 12345 (target 89)
const PLATE_TAPS = [
  [0, 16],
  [0, 32],
  [0, 48],
  [0, 64],
  [0, 80],
  [0, 96],
  [1, 98],
  [2, 95],
  [2, 92],
  [2, 89],
] as const

test('a work bar follows its marked hits to the target', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  const plate = page.getByTestId('chain-step').nth(1)
  const meter = plate.getByRole('meter')
  await expect.element(meter).toHaveAttribute('aria-valuenow', '0')
  for (const [chip, work] of PLATE_TAPS) {
    await chips(plate).nth(chip).click()
    await expect
      .element(meter, { message: `after the tap that makes ${work}` })
      .toHaveAttribute('aria-valuenow', String(work))
  }
  await expect.element(meter).toHaveAttribute('aria-valuetext', m.chain_work({ current: 89, target: 89 }))
})
```

  The bolt goal is reached through search so that the card changes goal; Back returns to the shield, whose card is
  remounted (`{#key}` in `Calculator.svelte`), so its marks must be gone. `PLATE_TAPS` is the plate's Runs plan from
  the table with the work after each hit (16 per Shrink, +2, −3 each): it replaces the `(0.5 / 151) * 100` left-%
  formula of chain 265, 274 and the click loop of chain 250. Under the seeded bug of Task 5 (marks kept across
  remounts) "opening another goal starts the marks over" fails, so it is a real regression test.

- [ ] **Step 2: `flows/view-settings.test.ts`** (chain 433, 453), whole file:

```ts
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset } from '../../fixtures/datasets'
import { reopenApp, renderApp } from '../support/render'
import { chips, chainCard, isMarked, names } from '../support/queries'

const SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'
const step = (i: number) => page.getByTestId('chain-step').nth(i)
const PLATE = {
  runs: ['Shrink +16 ×6', 'Punch +2', 'Light Hit −3 ×3'],
  pairs: ['Shrink +16 ×2', 'Punch +2', 'Shrink +16 ×4', 'Light Hit −3 ×3'],
}
const SHIELD_PLAN = {
  runs: ['Shrink +16 ×5', 'Upset +13 ×2', 'Light Hit −3 ×3'],
  pairs: ['Shrink +16', 'Upset +13', 'Shrink +16 ×2', 'Upset +13', 'Shrink +16 ×2', 'Light Hit −3 ×3'],
}
const openMenu = async () => {
  await page.getByRole('button', { name: m.nav_menu() }).click()
  return page.getByRole('dialog', { name: m.nav_menu() })
}
const pick = async (group: string, option: string) =>
  (await openMenu()).getByRole('group', { name: group }).getByRole('radio', { name: option }).click()

test('plans are in the Runs order by default', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.runs)
  await expect.poll(() => names(chips(step(3)))).toEqual(SHIELD_PLAN.runs)
})

test('Pairs changes every plan to the pairs order', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await pick(m.order_label(), m.order_pairs())
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs)
  await expect.poll(() => names(chips(step(3)))).toEqual(SHIELD_PLAN.pairs)
})

test('changing the hit order starts the marks over', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(chainCard()).nth(1).click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await pick(m.order_label(), m.order_pairs())
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs)
  await expect
    .poll(() =>
      chips(chainCard())
        .all()
        .some((c) => isMarked(c)),
    )
    .toBe(false)
})

test('the hit order is remembered', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await pick(m.order_label(), m.order_pairs())
  await reopenApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.poll(() => names(chips(step(1)))).toEqual(PLATE.pairs)
})

test('the menu switches the work bar to Simple, and the choice is remembered', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.element(step(1).getByRole('meter')).toHaveAttribute('data-look', 'standard')
  await pick(m.ruler_label(), m.ruler_simple())
  await expect.element(step(1).getByRole('meter')).toHaveAttribute('data-look', 'simple')
  await expect.element(step(3).getByRole('meter')).toHaveAttribute('data-look', 'simple')
  await reopenApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.element(step(1).getByRole('meter')).toHaveAttribute('data-look', 'simple')
})
```

  The two menu settings are fieldsets with legends (`MenuDrawer.svelte:332`, `:349`), so they are named groups of
  radios: no `ruler-look`/`hit-order` test id and no `nth(1)` on radios. The work bar's look is read from the
  meter's `data-look` attribute (`AnvilRuler.svelte`): the one `data-*` read A3 allows, because the look itself is a
  picture (D6 screenshots it) and the attribute is how the bar says which one it draws.

- [ ] **Step 3: Move** the other B3 rows for these files with R11, R12, R13, R16:
  - card 55 marks half → "switching the seed starts the marks over": tap `chips(chainCard()).nth(1)` on the shield,
    pick the second seed in the menu (`getByRole('button', { name: m.seed_use_named({ name: 'Mine' }) })` with seeds
    `[{ input: '12345', name: 'Base' }, { input: '1', name: 'Mine' }]`), then
    `await expect.poll(() => chips(chainCard()).all().some((c) => isMarked(c))).toBe(false)`.
  - card 190 "tapping a marked chip undoes it": pickaxe at seed 1, tap `.nth(1)`, poll `isMarked(nth(0))` true, tap
    `.nth(0)`, poll `isMarked(nth(0))` false.
  - chain 81 "marking a step changes only that step's marks" (with `step` as in Task 11; run green in both
    browsers):

    ```ts
    test("marking a step changes only that step's marks", async () => {
      await renderApp({ dataset: chainDataset(), hash: SHIELD })
      // the shield's plan is Shrink +16 ×5, Upset +13 ×2, Light Hit −3 ×3: a tap on Upset marks hits 1–6, so Shrink is done
      await chips(step(3)).nth(1).click()
      await expect.poll(() => isMarked(chips(step(3)).nth(0))).toBe(true)
      await expect.poll(() => isMarked(chips(step(3)).nth(1))).toBe(false)
      await expect.poll(() => chips(step(1)).all().some((c) => isMarked(c))).toBe(false)
      await chips(step(3)).nth(0).click()
      await expect.poll(() => chips(step(3)).all().some((c) => isMarked(c))).toBe(false)
    })
    ```
  - chain 109 / 139 marks halves: as card 55, with the variant button (D3 group or `step.getByRole('button', { pressed: false })`)
    and `getByRole('button', { name: m.chain_quantity_more() })` as the change.
  - compact-card (card 135, chain-compact 25 flow half, 78): the compact bar appears once the steps scroll under the
    search bar; build the page long with `manyRecipes(dataset(minimalDataset()), 'batch', 65).build()` (Task 3) and
    call `scrollToEnd()` (Task 4) instead of appending a spacer to `app.container`. The compact target is
    `page.getByTestId('compact-target')` (allowlisted, A3). A tap on `chips(page.getByTestId('card-compact')).nth(i)`
    marks the same chip on the card (poll `isMarked(chips(chainCard()).nth(i))`), and only that one.
- [ ] **Step 4: `lib/offscreen.test.ts`** gets chain-compact 97 unchanged except R13 (its `finally` at 121 removes
  an element it added: keep that cleanup in a file-level `afterEach`, so `setup.ts`'s leftover check sees nothing).
- [ ] **Step 5: Run** each new file; `chain-compact` "marking a full-view chip…" (5.90 s today) must now be under
  1.5 s per browser — it has no loop left. Then the four commands; account for every moved test.
- [ ] **Step 6: Commit** `git commit -m "test(browser): hit progress, compact card and view settings flows without click loops"`

### Task 13: Shell, first visit, menu, seed library, address and history, tab title, search flow

**Files:**
- Create: `tests/browser/flows/{first-visit,app-shell,menu,seed-library,address-and-history,tab-title}.test.ts`
- Modify: `tests/browser/flows/search-flow.test.ts` (created in Task 9), `tests/browser/ui/shell.test.ts` (all but
  79), `tests/browser/ui/extras.test.ts` (11, 47, 65, 85, 97, 108), `tests/browser/ui/chain.test.ts` (37 second half,
  151, 161), `tests/browser/ui/card.test.ts` (210; the file keeps only 157's layout half for Task 14)
- Delete: `tests/browser/ui/{history,links,menu,welcome,smoke}.test.ts`

- [ ] **Step 1: New gap tests first** (written and run in both browsers on the planning clone; they pass on
  `305fc5b`)

`flows/menu.test.ts` (first tests of the file; the two Tab tests replace menu 142 and 152):

```ts
import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp } from '../support/render'
import { tabCycle } from '../support/actions'

const menu = () => page.getByRole('dialog', { name: m.nav_menu() })
const openMenu = async () => {
  await renderApp({ seeds: [{ input: '1', name: 'Base' }] })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await expect.element(menu()).toBeVisible()
}

test('Escape closes the menu and focus returns to the menu button', async () => {
  await openMenu()
  await userEvent.keyboard('{Escape}')
  await expect.element(menu()).not.toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: m.nav_menu() })).toHaveFocus()
})

test('a click on the backdrop closes the menu', async () => {
  await openMenu()
  await page.getByRole('presentation').click({ position: { x: 5, y: 5 } })
  await expect.element(menu()).not.toBeInTheDocument()
})

test('Tab and Shift+Tab go round the menu and never leave it', async () => {
  await openMenu()
  await expect.element(menu().getByRole('button', { name: m.close() })).toHaveFocus()
  const forward = await tabCycle(menu())
  const back = await tabCycle(menu(), { back: true })
  expect(back).toHaveLength(forward.length)
})

test('the GitHub star button is reachable with Tab inside the menu', async () => {
  // Regression: github-buttons draws it in a closed shadow root, which the trap cannot see; as the last item the
  // trap wrapped Tab back to the top before it, so the keyboard never reached it.
  await openMenu()
  await expect.element(menu().getByRole('button', { name: m.close() })).toHaveFocus()
  const forward = await tabCycle(menu())
  await expect
    .poll(() => forward.some((el) => menu().getByTestId('github-stars').element().contains(el)))
    .toBe(true)
})
```

`tabCycle` (Task 4) records `document.activeElement` after each press; focus inside the star's closed shadow root
shows as its host, which the fake draws inside the `github-stars` wrapper (Task 1). The menu is scoped with
`menu().getByTestId('github-stars')`: on a wide screen the header has a second star outside the menu. The first
focus is Close (`MenuDrawer.svelte:101` focuses `.head button` on open).

`flows/first-visit.test.ts` (first tests of the file):

```ts
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp } from '../support/render'

test('an unknown route opens the calculator', async () => {
  await renderApp({ seeds: [{ input: '1' }], hash: '#/nowhere' })
  await expect.element(page.getByRole('combobox', { name: m.search_label() })).toBeVisible()
})

test('#/welcome without seeds shows the seed form', async () => {
  await renderApp({ hash: '#/welcome' })
  await expect.element(page.getByRole('heading', { name: m.welcome_form_title() })).toBeVisible()
  await expect.element(page.getByLabelText(m.seed_label())).toBeVisible()
})
```

- [ ] **Step 2: Move** the B3 rows of `history`, `links` (UI halves), `menu`, `shell` (all but 79), `smoke` (deleted),
  `welcome`, `extras` (11, 47, 65, 85, 97, 108), `chain` (37 second half, 151, 161), `card` 210, with R2–R4, R8–R11,
  R16, R17. Specific rewrites:
  - history 214/228 act through the UI: `page.getByRole('button', { name: m.chain_quantity_more() }).click()`, then
    `history.back()`, then `await expect.element(page.getByRole('button', { name: m.chain_quantity(), exact: true })).toHaveTextContent('1')`
    (the quantity button's whole text is the number); the variant one clicks the non-pressed variant button (inside
    the D3 group, or `step.getByRole('button', { pressed: false })` in the step), then Back and
    `toHaveAttribute('aria-pressed', 'true')` on the first one again.
  - extras 85 "a material count above the address limit opens at 999 and stays on Favourites" → `flows/address-and-history.test.ts`,
    the double-ingot goal at `n=600` (1200 ingots, as the old test on 0.13.19 data):

```ts
test('a material count above the address limit opens at 999 and stays on Favourites', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:welding/wrought_iron_double_ingot?seed=12345&n=600&at=fav',
  })
  const material = page.getByRole('button', { name: m.chain_open_material({ name: 'Wrought Iron Ingot' }) })
  await expect.element(material).toHaveTextContent('1200 Wrought Iron Ingot')
  await material.click()
  await expect.poll(() => location.hash).toBe('#/r/tfc:anvil/wrought_iron_from_bloom?seed=12345&at=fav&n=999')
  await expect
    .element(page.getByRole('button', { name: m.chain_quantity(), exact: true }))
    .toHaveTextContent('999')
})
```

  - links 65/82/90, menu 22/84: the active seed is the header seed button's name
    (`page.getByRole('banner').getByRole('button', { name: startingWith('Mine') })`), "saved" is `reopenApp()` showing it.
  - links 118 UI half → "an address opens its goal": for each of the three hashes of `unit/state/links.test.ts`,
    `renderApp({ dataset: chainDataset(), hash })` and poll `location.hash` for the canonical address of that table
    (`#/m/wrought_iron?seed=1`, `#/r/tfc:anvil/wrought_iron_from_bloom?seed=1`,
    `#/r/tfc:welding/wrought_iron_chestplate?seed=1`).
  - links 132 UI half → "quantity and variants are never stored": render the bolt-from-rod hash with `n=20&via=…`,
    then `reopenApp({ dataset: chainDataset() })` without a hash and assert the quantity button's text `1`.
  - shell 108 is already `flows/search-flow.test.ts` "an opened recipe is the first recent item" (Task 9).
- [ ] **Step 3: Run** the seven flow files, then the four commands; account for every old test of `history`, `links`,
  `menu`, `welcome`, `smoke`, `card` 210, `shell`, `extras` rows named above. The deleted files leave nothing to
  remove from `LEGACY` (its `tests/browser/ui/**` glob stays until Task 18).
- [ ] **Step 4: Commit** `git commit -m "test(browser): app flows for the shell, menu, seed library, address and history"`

### Task 14: Layout suite

**Files:**
- Create: `tests/browser/layout/{chain-card,compact-card,recipe-picker,search-box,metal-nav,app-shell,touch-targets}.test.ts`
- Delete: `tests/browser/ui/{card,chain,chain-compact,extras,metal-nav,picker,search-box,shell}.test.ts` (what is left
  of them; `card.test.ts` holds only 157's layout half by now)

Needs D9 (Task 6): without the drawer fix, the "metals drawer" rows of `touch-targets.test.ts` leave the drawer in
`<body>` and `setup.ts` fails them. If D9 is not in, those two rows close the drawer with
`await userEvent.keyboard('{Escape}')` as their last action.

- [ ] **Step 1: Write the universal touch-target and overflow matrix** (A10). Written and run on the planning clone
  (with D9): 48 tests, all green in Chromium and Firefox. It found no control under 44 px in these states (the
  star button is excluded by the owner's decision; a radio or checkbox inside a `label` is measured as that label).

```ts
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset, pickerDataset } from '../../fixtures/datasets'
import { roomBelow, scrollToEnd } from '../support/actions'
import { renderApp, type Setup } from '../support/render'
import { pageRoot, startingWith, touchTargets } from '../support/queries'

beforeEach(() => page.viewport(360, 740))

const SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'
const TWO_SEEDS: Setup = {
  seeds: [
    { input: '1', name: 'Base' },
    { input: '2', name: 'Mine' },
  ],
}
const menu = () => page.getByRole('dialog', { name: m.nav_menu() })
const openMenu = async () => {
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await expect.element(menu()).toBeVisible()
}
const nothing = async () => {}

const STATES: [string, () => Setup, () => Promise<unknown>][] = [
  ['the welcome form', () => ({ hash: '#/welcome' }), nothing],
  ['a metal page', () => ({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' }), nothing],
  [
    'the metals drawer',
    () => ({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' }),
    () => page.getByRole('button', { name: startingWith('Copper') }).click(),
  ],
  ['a chain card', () => ({ dataset: chainDataset(), hash: SHIELD }), nothing],
  [
    'open target details',
    () => ({ dataset: chainDataset(), hash: SHIELD }),
    () => page.getByRole('button', { name: m.chain_target_details({ target: 89 }) }).click(),
  ],
  [
    'quantity editing',
    () => ({ dataset: chainDataset(), hash: SHIELD }),
    () => page.getByRole('button', { name: m.chain_quantity(), exact: true }).click(),
  ],
  [
    'the compact card',
    () => ({ dataset: chainDataset(), hash: '#/r/tfc:welding/wrought_iron_chestplate?seed=12345' }),
    async () => {
      await expect.element(page.getByTestId('chain-step').first()).toBeVisible()
      // on a phone the chain card ends the page: room below it lets the steps scroll under the search bar
      roomBelow()
      await scrollToEnd()
      await expect.element(page.getByTestId('card-compact')).toBeVisible()
    },
  ],
  [
    'search results',
    () => ({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' }),
    () => page.getByRole('combobox', { name: m.search_label() }).fill('pickaxe'),
  ],
  ['the menu', () => TWO_SEEDS, openMenu],
  [
    'the add-seed form',
    () => TWO_SEEDS,
    async () => {
      await openMenu()
      await menu().getByRole('button', { name: m.seed_add() }).click()
    },
  ],
  [
    'the rename form',
    () => TWO_SEEDS,
    async () => {
      await openMenu()
      await menu().getByRole('button', { name: m.seed_rename() }).first().click()
    },
  ],
  [
    'the delete confirmation',
    () => TWO_SEEDS,
    async () => {
      await openMenu()
      await menu().getByRole('button', { name: m.seed_delete() }).first().click()
    },
  ],
]

test.each(STATES)('%s: every control is at least 44×44 px', async (_name, setup, open) => {
  await renderApp(setup())
  await expect
    .element(
      page
        .getByRole('banner')
        .or(page.getByRole('heading', { level: 1 }))
        .first(),
    )
    .toBeVisible()
  await open()
  await expect.poll(() => touchTargets(pageRoot())).toBeTouchSized()
})

test.each(STATES)('%s: nothing scrolls sideways at 360 px', async (_name, setup, open) => {
  await renderApp(setup())
  await expect
    .element(
      page
        .getByRole('banner')
        .or(page.getByRole('heading', { level: 1 }))
        .first(),
    )
    .toBeVisible()
  await open()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})
```

- [ ] **Step 2: Move** chain 54, 212, 313 layout half, 340 layout half, 409; extras 121; chain-compact 25 layout half;
  card 157 layout half; picker 491; search-box 290, 328 layout half, 501; metal-nav 271; shell 79 — with R13, R14,
  R16, R18. Each file sets its viewport in a `beforeEach(() => page.viewport(360, 740))` where all its tests are at
  360 px. Exact replacements:
  - "no horizontal overflow" → `await expect.element(pageRoot()).toHaveNoHorizontalOverflow()`.
  - "≥ 44" over many → `await expect.poll(() => touchTargets(chainCard())).toBeTouchSized()`.
  - rulers fit (chain 409, which checked the ruler is wider than 150 px, inside the viewport, both arrows inside it,
    and no overflow) → per forging step, scoped to that step's own meter (written and run on the planning clone):

```ts
import { page } from 'vitest/browser'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { pageRoot } from '../support/queries'

beforeEach(() => page.viewport(360, 740))

test.each([
  [1, 'the plate'],
  [3, 'the shield'],
])('step %i (%s): the work bar and both arrows fit at 360 px', async (i) => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
  const step = page.getByTestId('chain-step').nth(i)
  const meter = step.getByRole('meter')
  await expect.element(meter).toLieInside(pageRoot())
  // the bar keeps a readable width at 360 px: 150 work units over more than 150 px
  await expect.element(meter).toBeWiderThan(150)
  await expect.element(step.getByTestId('ruler-target')).toLieInside(meter)
  await expect.element(step.getByTestId('ruler-current')).toLieInside(meter)
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})
```

  - scrollbar gap (shell 79) → `await expect.element(<first metal button>).toLieInside(page.getByRole('navigation', { name: m.nav_metals() }), { right: 8 })`.
  - rows do not overlap (search-box 290) → `test.each` over row indexes 0…N−2:
    `await expect.element(results().nth(i + 1)).not.toOverlap(results().nth(i))` (position is the behaviour here).
  - compact bar under the search bar (card 157), written and run on the planning clone; the long page is
    `manyRecipes(dataset(minimalDataset()), 'batch', 65).build()` (Task 3, equal to the hand-written page the run
    used):

```ts
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { dataset, manyRecipes } from '../../fixtures/dataset-builder'
import { minimalDataset } from '../../fixtures/datasets'
import { scrollToEnd } from '../support/actions'
import { renderApp } from '../support/render'

test('the compact bar sits right under the search bar', async () => {
  const longPage = manyRecipes(dataset(minimalDataset()), 'batch', 65).build()
  await renderApp({ dataset: longPage, hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1' })
  await expect.element(page.getByTestId('chain-step')).toBeVisible()
  await scrollToEnd()
  await expect
    .element(page.getByTestId('card-compact'))
    .toStartBelow(page.getByRole('combobox', { name: m.search_label() }), 8)
})
```

    Measured: the field is 44 px tall; the sticky `.searchbar` (`SearchBox.svelte:320-326`) adds 6 px padding and
    the card's `--search-bar-h` is 58 px, so once stuck the field ends at 50 px and the compact bar starts at 58 px:
    an 8 px gap. The matcher replaces the hard-coded 58.
- [ ] **Step 3: Run** the seven files; then the four commands; account for every old test of the eight deleted files.
- [ ] **Step 4: Commit** `git commit -m "test(browser): one layout suite for 360 px, touch targets and overlap"`

### Task 15: Module tests: app state, prefs, wake lock, GitHub

**Files:**
- Create: `tests/browser/state/app-state.test.ts`, `tests/browser/lib/prefs.test.ts`
- Delete: `tests/browser/state/seeds.test.ts` (all 14 tests move to `app-state.test.ts`)
- Move: `git mv tests/browser/state/github.test.ts tests/browser/lib/github.test.ts` (already on `routeNetwork` from
  Task 1; the import paths stay `../../../src/lib/github` and `../support/network`, both valid from `lib/`)

- [ ] **Step 1: `lib/prefs.test.ts` first** (new; written against the existing `src/lib/prefs.ts`, they pass — they
  pin the limit and the dedup that only a UI test touched before; run green in both browsers on the planning clone):

```ts
import { recentGoals } from '../../../src/lib/prefs'
import { blockStorage } from '../support/block-storage'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `tfc:anvil/r${i}`)

test('recent items keep the eight newest, newest first', () => {
  for (const id of ids(10)) recentGoals.add(id)
  expect(recentGoals.get()).toEqual(ids(10).slice(2).reverse())
})

test('reopening a recent item moves it to the front without a duplicate', () => {
  for (const id of ids(3)) recentGoals.add(id)
  recentGoals.add('tfc:anvil/r0')
  expect(recentGoals.get()).toEqual(['tfc:anvil/r0', 'tfc:anvil/r2', 'tfc:anvil/r1'])
})

test('a stored list longer than eight shows its first eight', () => {
  localStorage.setItem(recentGoals.key, JSON.stringify(ids(12)))
  expect(recentGoals.get()).toEqual(ids(8))
})

test.each([['not JSON', '{'], ['not a list', '{"a":1}'], ['no strings', '[1,null]']])(
  'a malformed stored list (%s) counts as empty',
  (_what, raw) => {
    localStorage.setItem(recentGoals.key, raw)
    expect(recentGoals.get()).toEqual([])
  },
)

test('with storage blocked nothing is remembered and nothing throws', () => {
  blockStorage()
  recentGoals.add('tfc:anvil/r0')
  expect(recentGoals.get()).toEqual([])
})
```

  (`localStorage.setItem` in a module test arranges the module's own input; A5 forbids raw storage only in
  component, flow and layout tests, and the lint rule covers only those folders.)

- [ ] **Step 2: `state/app-state.test.ts`** takes the 14 tests of `seeds.test.ts` unchanged in substance. The five
  narrowing guards (`seeds.test.ts:29, 38, 50, 97, 116`, `if (!r.ok) throw new Error()`) fail
  `vitest/no-conditional-in-test`; each becomes a support helper in the test file,
  `const added = (r: AddSeedResult) => { expect(r).toMatchObject({ ok: true }); return (r as Extract<AddSeedResult, { ok: true }>).id }`
  (`AddSeedResult` from `src/lib/state/app-state.svelte.ts:20`), used as `const id = added(app.addSeed('1'))`. Every
  `createAppState()` is followed by `onTestFinished(() => app.dispose())` (today none is disposed, so storage
  listeners of earlier tests stay attached); `vi.spyOn(Storage.prototype, …)` stays (module test). Renames from B2.
- [ ] **Step 3: Run** `npx vitest run --project browser tests/browser/state tests/browser/lib`, then the four
  commands; account for the 14 `seeds.test.ts` tests and the two `github.test.ts` tests. (`lib/wake-lock.test.ts` was
  rewritten in Task 1.)
- [ ] **Step 4: Commit** `git commit -m "test(browser): module tests dispose the state; recent items limit and dedup"`

### Task 16: e2e split, theme before paint, locale switch, accessibility

**Files:**
- Create: `e2e/{first-visit,favourites,search,history,layout,theme,locale,a11y}.spec.ts`
- Delete: `e2e/flow.spec.ts`
- Modify: `eslint.tests.js` (`LEGACY` loses `'e2e/flow.spec.ts'`)

- [ ] **Step 1: New specs first.** All three were written and run on the planning clone against the build of
  `305fc5b` in all three projects (theme 6, locale 3, a11y 38: all passed).

`e2e/theme.spec.ts`:

```ts
import { expect, test } from './support/test'

test('a stored theme is on the page before any app script runs', async ({ page, context }) => {
  await context.route('**/assets/*.js', (route) => route.abort())
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript(() => localStorage.setItem('mc-tfg-anvil:theme', 'light'))
  await page.goto('./')
  // eslint-disable-next-line playwright/no-raw-locators -- the document element has no role
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('a stored dark theme wins over a light system scheme', async ({ page, context }) => {
  await context.route('**/assets/*.js', (route) => route.abort())
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript(() => localStorage.setItem('mc-tfg-anvil:theme', 'dark'))
  await page.goto('./')
  // eslint-disable-next-line playwright/no-raw-locators -- the document element has no role
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
```

  Aborting the bundle proves the inline script in `index.html:8-16` did the work: it sets `data-theme` only for a
  stored `light` or `dark`; the system case is CSS (`prefers-color-scheme`), a look that belongs to Task 17.
  `page.locator('html')` is the one raw locator allowed (the document element has no role).

`e2e/locale.spec.ts` (the select's name is its wrapping label's `m.language()`, `LocaleSwitch.svelte:15-16`):

```ts
import { asReturningUser } from './support/app'
import { msg } from './support/messages'
import { expect, test } from './support/test'

test('choosing Русский in the menu reloads in Russian and keeps the screen', async ({ page }) => {
  await asReturningUser(page)
  await page.goto('./#/m/bronze?seed=1')
  await page.getByRole('button', { name: msg('nav_menu') }).click()
  await page.getByRole('combobox', { name: msg('language') }).selectOption('ru')
  await expect(page.getByRole('button', { name: msg('nav_menu', {}, 'ru') })).toBeVisible()
  await expect(page).toHaveURL(/#\/m\/bronze\?seed=1$/)
})
```

`e2e/a11y.spec.ts` (A10's scope: welcome, a metal page, a chain card, Favourites, the open menu, the open search
and the phone metals drawer; light theme in English and dark theme in Russian; WCAG 2.2 AA tags; the star wrapper
excluded):

```ts
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { asReturningUser } from './support/app'
import { msg } from './support/messages'
import { expect, test } from './support/test'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
/** D5: measured on 305fc5b — category headings and repeat counts fail color-contrast, the Quantity button
 *  label-content-name-mismatch. Only the screens that show them skip these two rules; D5's fix removes this. */
const D5 = ['color-contrast', 'label-content-name-mismatch']

type Locale = 'en' | 'ru'
const violations = async (page: Page, skip: string[] = []) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(TAGS)
    .exclude('[data-testid="github-stars"]')
    .disableRules(skip)
    .analyze()
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}
const searchReady = (page: Page, locale: Locale) =>
  expect(page.getByRole('combobox', { name: msg('search_label', {}, locale) })).toBeVisible()

for (const [theme, locale] of [
  ['light', 'en'],
  ['dark', 'ru'],
] as const) {
  test.describe(`${theme} theme, ${locale}`, () => {
    test.use({ appLocale: locale, colorScheme: theme })

    test('the welcome screen has no accessibility violations', async ({ page }) => {
      await page.goto('./#/welcome')
      await expect(page.getByRole('heading', { level: 1, name: msg('app_title', {}, locale) })).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test('the Favourites page has no accessibility violations', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/fav?seed=1')
      await searchReady(page, locale)
      expect(await violations(page)).toEqual([])
    })

    test('the open menu has no accessibility violations', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/m/bronze?seed=1')
      await page.getByRole('button', { name: msg('nav_menu', {}, locale) }).click()
      await expect(page.getByRole('dialog', { name: msg('nav_menu', {}, locale) })).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test('a metal page has no accessibility violations besides D5', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/m/bronze?seed=1')
      await searchReady(page, locale)
      expect(await violations(page, D5)).toEqual([])
    })

    test('a chain card has no accessibility violations besides D5', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/r/tfc:anvil/bronze_pickaxe_head?seed=1')
      await expect(
        page.getByRole('button', { name: msg('chain_quantity', {}, locale), exact: true }),
      ).toBeVisible()
      expect(await violations(page, D5)).toEqual([])
    })

    test('the open search has no accessibility violations besides D5', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/m/bronze?seed=1')
      await page
        .getByRole('combobox', { name: msg('search_label', {}, locale) })
        .fill(locale === 'en' ? 'pickaxe' : 'кирка')
      await expect(page.getByRole('listbox').getByRole('option').first()).toBeVisible()
      expect(await violations(page, D5)).toEqual([])
    })

    test(
      'the phone metals drawer has no accessibility violations besides D5',
      { tag: '@phone' },
      async ({ page }) => {
        await asReturningUser(page)
        await page.goto('./#/m/bronze?seed=1')
        await page.getByRole('button', { name: locale === 'en' ? 'Bronze' : 'Бронза' }).click()
        await expect(page.getByRole('dialog', { name: msg('nav_metals', {}, locale) })).toBeVisible()
        expect(await violations(page, D5)).toEqual([])
      },
    )
  })
}
```

  What axe-core 4.14.1 finds today, per screen (all three projects, both theme/locale pairs; the matrix that chose
  the `D5` scope above): welcome, Favourites and the open menu: nothing. Metal page and open search:
  `color-contrast` on the category headings (`.cat h4` and its count `h4 > .n`). Chain card: `color-contrast` on the
  headings and on the repeat counts `.x` (light theme), `label-content-name-mismatch` on
  `button[aria-label="Quantity"]` / `"Количество"` (its visible text is the number). Phone drawer: `color-contrast`
  on the headings. No finding is `wcag22aa`-only. So the three clean screens run every rule, and only the four
  others skip exactly the two rules D5 fixes; a new violation of any other rule on any screen fails the run. When
  D5's fix lands, its plan deletes `D5` and the `skip` argument. (If D5 is rejected, the same file stays as it is.)

- [ ] **Step 2: Split `flow.spec.ts`** per B4, each test to the file B4 names, with `msg()` for UI text, `openFresh`,
  `asReturningUser`, `openMetals` from `support/app.ts`, R16. The project branches at 51-63 and 360-370 become
  `const metals = await openMetals(page, info.project.name, 'Copper')` (51-63, on the copper pickaxe head) and
  `openMetals(page, info.project.name, 'Bronze')` (360-370, on the bronze spindle head), followed by the unbranched
  clicks inside `metals` (`metals.getByRole('button', { name: /^Favourites/ })`, then `All` and `/^Zinc/`). The `@phone` and `@desktop` tags Task 2 put on four tests stay on them in their
  new files. The manual `page.screenshot(...)` calls (78, 102, 107, 397, 410) are deleted (D6 screenshots compare;
  these never did; Task 2 already removed them from AGENTS.md's CI section).
- [ ] **Step 3: Run** `npm run build && npm run e2e`. Expected: every test of B4 accounted for, plus theme (2) and
  locale (1) per project and the 38 a11y tests, no skipped test, under 20 s wall on the planning machine's class
  (on the planning clone, 12 workers: `flow.spec.ts`, `support/network.spec.ts` and the three new specs, 101 tests,
  17.8 s; `support/app.spec.ts`, 6 tests, 3.4 s).
- [ ] **Step 4: Commit** `git commit -m "test(e2e): one spec per journey, theme before paint, locale switch, axe"`

### Task 17: Visual baselines (only if D6 is approved)

**Files:**
- Create: `e2e/visual.spec.ts`, `e2e/__screenshots__/…` (generated), `scripts/visual.sh`
- Modify: `playwright.config.ts` (project `visual`, defined only when `PW_VISUAL=1`), `package.json` (`visual`,
  `visual:update`), `.github/workflows/deploy.yml` (visual job, `deploy` needs it), `eslint.tests.js` (the `style/`
  block goes, `expectScreenshot` joins `assertFunctionNames`), delete
  `tests/browser/style/`

- [ ] **Step 1: The project, kept out of `npm run e2e` and the build job.** In `playwright.config.ts`, above
  `export default`:

```ts
/** Screenshots (D6): only with PW_VISUAL=1, in the pinned Playwright container (scripts/visual.sh). */
const visual = {
  name: 'visual',
  testMatch: /visual\.spec\.ts/,
  use: { ...devices['Desktop Chrome'] },
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  expect: { toHaveScreenshot: { animations: 'disabled' as const, caret: 'hide' as const } },
}
```

  The `as const` keeps the two literal types: without it the object widens them to `string`, and `npm run check`
  (`tsc -p tsconfig.node.json`) fails with TS2769 on `defineConfig` even when `PW_VISUAL` is unset. The three
  existing projects each get `testIgnore: /visual\.spec\.ts/,` after their `grepInvert` line, and the `projects`
  array ends with `...(process.env.PW_VISUAL === '1' ? [visual] : []),`. Without the variable the project does not
  exist, so `npm run e2e` and the build job's `npm run e2e` (Task 2) never run it on the host's fonts. Each test sets
  its own viewport, so the project sets none. In `eslint.tests.js`, the `playwright/expect-expect` option of Task 4
  gains `'expectScreenshot'` in `assertFunctionNames`.
- [ ] **Step 2:** `scripts/visual.sh`:

```sh
#!/bin/sh
# Screenshots must be taken with the fonts of the pinned Playwright image.
exec docker run --rm -e PW_VISUAL=1 -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.65.2-noble \
  npx playwright test --project visual "$@"
```

  `"visual": "npm run build && sh scripts/visual.sh"`, `"visual:update": "npm run build && sh scripts/visual.sh --update-snapshots"`.
- [ ] **Step 3: `e2e/visual.spec.ts`**: every look B3 sends here, plus the two ruler looks Part C promises; eleven
  rows × two themes = 22 tests. Rows 1 and 2 are the custom-recipe marker closed and open (card 199 checks both), on a
  metal page, where the custom form is collapsed on a phone and a desktop alike. A favourite's accessible name starts
  with `msg('fav_marker')` ("Favourite Pickaxe Head"), a weld tile's with `msg('chain_weld_step')` ("Weld
  Chestplate"); the picker's Tools group is picked by the tile it holds, because a metal page has four Tools groups.
  Every id in the URLs is in the bundled 0.13.21 `dataset.json`; every key is in `messages/en.json`.

```ts
/** Looks that only a picture can check (D6). Run in the pinned Playwright container: npm run visual. */
import type { Locator, Page } from '@playwright/test'
import type { StoredState } from '../src/lib/state/storage.ts'
import { asReturningUser } from './support/app.ts'
import { msg } from './support/messages.ts'
import { expect, test } from './support/test.ts'

const PHONE = { width: 360, height: 740 }
const DESKTOP = { width: 1280, height: 800 }
const FAVOURITE: Partial<StoredState> = { favourites: ['tfc:anvil/copper_pickaxe_head'] }

interface Row {
  png: string
  viewport: { width: number; height: number }
  url: string
  state?: Partial<StoredState>
  ruler?: 'standard' | 'simple'
  act?: (page: Page) => Promise<void>
  /** the element to picture, or the top `clip` px of the page */
  capture: ((page: Page) => Locator) | { clip: number }
}

/** Takes the row's picture: one element, or the top of the page. */
function expectScreenshot(row: Row, page: Page, name: string): Promise<void> {
  const mask = [page.getByTestId('github-stars')]
  if (typeof row.capture === 'function') return expect(row.capture(page)).toHaveScreenshot(name, { mask })
  const clip = { x: 0, y: 0, width: row.viewport.width, height: row.capture.clip }
  return expect(page).toHaveScreenshot(name, { mask, clip })
}

const ROWS: Row[] = (
  [
    {
      png: 'custom-recipe-collapsed',
      viewport: PHONE,
      url: './#/m/copper?seed=1',
      capture: (page) => page.getByText(msg('custom_title'), { exact: true }),
    },
    {
      png: 'custom-recipe-open',
      viewport: PHONE,
      url: './#/m/copper?seed=1',
      act: (page) => page.getByText(msg('custom_title'), { exact: true }).click(),
      capture: (page) => page.getByText(msg('custom_title'), { exact: true }),
    },
    {
      png: 'weld-step',
      viewport: PHONE,
      url: './#/r/tfc:welding/wrought_iron_chestplate?seed=12345',
      capture: (page) => page.getByTestId('chain-step').first(),
    },
    {
      png: 'metal-nav-hover',
      viewport: DESKTOP,
      url: './#/m/bronze?seed=1',
      act: (page) =>
        page
          .getByRole('navigation', { name: msg('nav_metals') })
          .getByRole('button', { name: /^Copper/ })
          .hover(),
      capture: (page) => page.getByRole('navigation', { name: msg('nav_metals') }),
    },
    {
      png: 'picker-tiles-hover',
      viewport: DESKTOP,
      url: './#/r/tfc:anvil/copper_pickaxe_head?seed=1',
      act: (page) => page.getByRole('button', { name: /^Sword Head/ }).hover(),
      capture: (page) =>
        page
          .getByRole('group', { name: msg('group_tool'), exact: true })
          .filter({ has: page.getByRole('button', { name: /^Pickaxe Head/ }) }),
    },
    {
      png: 'picker-tile-favourite',
      viewport: DESKTOP,
      url: './#/m/copper?seed=1',
      state: FAVOURITE,
      // the tile in the Tools group; the Favourites group's own tile is "Favourite Copper Pickaxe Head"
      capture: (page) => page.getByRole('button', { name: new RegExp(`^${msg('fav_marker')} Pickaxe Head`) }),
    },
    {
      png: 'picker-tile-weld',
      viewport: PHONE,
      url: './#/m/wrought_iron?seed=1',
      capture: (page) =>
        page.getByRole('button', { name: new RegExp(`^${msg('chain_weld_step')} Chestplate`) }),
    },
    {
      png: 'favourites-title-row',
      viewport: PHONE,
      url: './#/fav?seed=1',
      state: { favourites: ['tfc:anvil/copper_pickaxe_head', 'tfc:anvil/bronze_pickaxe_head'] },
      act: (page) => expect(page.getByRole('button', { name: msg('fav_group_by_metal') })).toBeVisible(),
      capture: { clip: 300 },
    },
    {
      png: 'search-row-favourite',
      viewport: PHONE,
      url: './#/m/copper?seed=1',
      state: FAVOURITE,
      act: (page) => page.getByRole('combobox', { name: msg('search_label') }).fill('pickaxe'),
      capture: (page) =>
        page.getByRole('option', { name: new RegExp(`^${msg('fav_marker')} Copper Pickaxe Head`) }),
    },
    {
      png: 'ruler-standard',
      viewport: PHONE,
      url: './#/r/tfc:anvil/copper_pickaxe_head?seed=1',
      act: (page) => page.getByTestId('chip').first().click(),
      capture: (page) => page.getByRole('meter'),
    },
    {
      png: 'ruler-simple',
      viewport: PHONE,
      url: './#/r/tfc:anvil/copper_pickaxe_head?seed=1',
      ruler: 'simple',
      act: (page) => page.getByTestId('chip').first().click(),
      capture: (page) => page.getByRole('meter'),
    },
  ] satisfies Row[]
).map((row) => ({ ruler: 'standard', ...row }))

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme })
    for (const row of ROWS) {
      test(row.png, async ({ page }) => {
        await page.setViewportSize(row.viewport)
        await asReturningUser(page, row.state)
        await page.addInitScript((v) => localStorage.setItem('mc-tfg-anvil:ruler', v), row.ruler)
        await page.goto(row.url)
        await row.act?.(page)
        await expectScreenshot(row, page, `${row.png}-${theme}.png`)
      })
    }
  })
}
```

  This file was run on the planning machine with `PW_VISUAL=1` outside the container: all 22 tests found their
  element and took a picture, and a second run (`--repeat-each=3`, 66 tests) matched the first, so the selectors and
  the stability are checked; the PNGs themselves were thrown away, because only the container's fonts make
  baselines.
- [ ] **Step 4:** `npm run visual:update`, look at every PNG (the `visual-check` skill's criteria), commit them.
  `npm run visual` → all pass. Delete `tests/browser/style/` and its `eslint.tests.js` block. The baseline pixels
  are the only runtime-only values of this plan: they exist only once the pinned container has drawn them.
- [ ] **Step 5:** CI, `.github/workflows/deploy.yml`, a job next to `build`, and `deploy` gets
  `needs: [build, visual]`, so a changed look stops the deploy:

```yaml
  visual:
    runs-on: ubuntu-latest
    container: mcr.microsoft.com/playwright:v1.65.2-noble
    env:
      PW_VISUAL: '1'
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: npx playwright test --project visual
      - uses: actions/upload-artifact@v7
        if: failure()
        with:
          name: visual-diff
          path: test-results/
```

  (the same `checkout@v7`, `setup-node@v7` and Node 24 as the `build` job, `deploy.yml:21-25`).
- [ ] **Step 6: Commit** `git commit -m "test(visual): screenshot baselines in the Playwright container replace computed-style checks"`

### Task 18: Remove the legacy list, cap timeouts, update AGENTS.md, measure

**Files:**
- Modify: `eslint.tests.js` (delete `LEGACY` and the legacy block), `vite.config.ts` (there is no
  `vitest.config.ts`: the projects are `test.projects` in `vite.config.ts:51-79`; add to the unit project's `test`
  object `testTimeout: 2000, slowTestThreshold: 500` and to the browser project's `testTimeout: 5000,
  slowTestThreshold: 1500`), `AGENTS.md` (module map, the search-eval line if Task 7 did not), `tests/README.md`
  (budgets table filled with the measured numbers)

- [ ] **Step 1:** `ls tests/browser/ui` → "No such file or directory"; `git grep -n "tests/browser/ui\|flow.spec" -- . ':!docs'` → nothing.
- [ ] **Step 2:** delete `LEGACY` and every `ignores: LEGACY`; `npm run lint` → no problems.
- [ ] **Step 3:** set the timeouts; `npm test` → green with no test over its level's slow threshold in the report
  (`--reporter=verbose` prints the slow ones in yellow); a test over the threshold is made faster in this task.
- [ ] **Step 4: Order dependence:** `npx vitest run --project browser --sequence.shuffle` once; a test that fails only
  shuffled shares state with another and is fixed in this task (A9).
- [ ] **Step 5: Measure** three runs each of `npm run test:unit`, `npm run test:browser`, `npm run e2e`; write the
  medians into `tests/README.md` A1 next to the budgets. These are runtime values: the plan's budgets are the
  acceptance line (unit < 6 s, browser < 30 s, e2e < 20 s on the planning machine's class; a CI runner about 2×).
  The planning clone, with the new tests of Tasks 1–16 written and before the legacy files were emptied, ran the
  browser project in 28.1 s (696 tests, both browsers) and the 110 e2e tests in 17.4 s.
- [ ] **Step 6:** the four commands of Part E.
- [ ] **Step 7: Commit** `git commit -m "test: no legacy tests left; timeouts capped at the level budgets"`

## Part F. Effort

| Task | Hours | Why |
| --- | --- | --- |
| 1 Browser isolation and network | 3.5 | setup.ts, three fakes, 16 import moves, seven routed tests (code given) |
| 2 e2e infrastructure | 3.5 | fixtures, config, tsconfig, CI artifact (code given) |
| 3 Dataset builder | 5 | builder, six fixtures, equality proof |
| 4 Helpers, matchers, actions, lint, README | 4 | code given; README, AGENTS, probes |
| 5 writing-tests skill | 7 | eight scenarios × two phases in disposable copies, skill, refactor rounds |
| 6 Product a11y (D1–D4) and D9 | 3.5 | two components, two keys, helper switch, drawer fix |
| 7 Unit level | 3 | moves, literal oracles, per-query search-eval (code given) |
| 8 RecipePicker | 6 | 22 tests rewritten |
| 9 SearchBox and search flows | 6.5 | 30 tests rewritten, six flows (given) |
| 10 MetalNav and metal pages | 5 | 15 tests, phone drawer |
| 11 Chain card | 5.5 | 25 tests, known plans given |
| 12 Hit progress, compact, view | 4.5 | loops removed, plans given, new tests given |
| 13 Shell, menu, seeds, address | 7 | five files deleted, about 45 tests |
| 14 Layout | 4.5 | 15 tests onto matchers, touch matrix (given) |
| 15 Module tests | 3 | 14 moved, 5 new (given), `git mv` |
| 16 e2e split | 5.5 | 48 tests split, new specs given |
| 17 Visual (D6) | 6 | container, ten looks × two themes, CI job |
| 18 Final | 3 | lint, timeouts, shuffle, measure |
| **Total** | **86** | 80 without Task 17 |

## Execution handoff

Run the tasks one at a time, in order, with `superpowers:subagent-driven-development`: they are not independent (see
Part E's order note), so no two run in parallel. Tasks are written down to the test names and, where it matters, to
the code, so `codex` (see the `dispatching-codex` skill) can implement any of them with the review seat kept by the
session; Task 5's subagent runs must be fresh Claude subagents, not codex, because the skill is for Claude agents.
Each task ends with the four commands of Part E and a reviewer reading the diff against its B-table rows: every old
test is either named in the new file or listed as deleted with its reason, and every old assertion's subject (a
copied text, a reset, a width, a focus) is in the new test or named as deliberately dropped in the commit message.

## Appendix 1. Occurrences at `305fc5b`

Line numbers of each pattern the migration rules (R1–R18) and `eslint.tests.js` remove, measured with the Task 4 lint
config (rule hits) and `git grep` (the others) on `305fc5b`. Paths under `ui/`, `state/`, `lib/` are in
`tests/browser/`. A migration task is done when `npx eslint <its new files>` reports nothing and none of its old
lines is left in the legacy files it touched (the old file is deleted, or the rows it keeps are the ones its task
names).

- **getByTestId** (245): `e2e/flow.spec.ts` 23,40,65,76,83,87,91,94,116,117,120,143,166,172,186,230,231,239,246,249,285,317,318,319,322,323,332,336,338,340,341,342,343,358,371,383,394,395,400,407; `ui/card.test.ts` 23,24,32,60,66,68,84,85,119,126,138,140,142,144,159,161,165,166,169,174,182,183,184,187,192; `ui/chain-compact.test.ts` 18,32,36,43,49,60,80,83,86,87,89,93; `ui/chain.test.ts` 13,14,32,39,50,58,60,83,84,86,90,120,121,126,130,131,141,148,154,155,156,167,180,181,182,190,195,196,208,219,236,252,253,288,289,315,333,344,370,381,382,400,401,405,406,413,435,438,456,460,485,491,495,498; `ui/extras.test.ts` 14,25,37,71,74,79,115,136,137; `ui/history.test.ts` 52,55,56,65,66,115,196,198,208,233; `ui/links.test.ts` 15,29,32,45,46,59,74,84,92,96,107,125,138,169; `ui/menu.test.ts` 81,136,189,200,203,210,225; `ui/metal-nav.test.ts` 76,90,93,98,100,110,112,116,117,125,144,145,148,149,156,160,161; `ui/picker.test.ts` 19,27,36,42,58,70,94,100,165,205,215,244,271,272,287,290,291,317,433,475,539; `ui/search-box.test.ts` 17,28,39,49,68,77,103,184,191,200,208,240,267,283,315,430,461,513,535,537,566,568; `ui/shell.test.ts` 8,13,18,74,94,95,102; `ui/smoke.test.ts` 5; `ui/welcome.test.ts` 16,25,37
- **querySelector** (134): `e2e/flow.spec.ts` 272; `ui/card.test.ts` 68,88,89,91,92,96,167,170,184; `ui/chain-compact.test.ts` 34,42,45,47,48,56,61,80,85,86; `ui/chain.test.ts` 22,33,40,51,72,85,87,89,94,122,130,148,190,209,220,221,222,237,256,259,264,267,268,269,276,280,290,291,292,294,297,298,300,303,306,310,316,334,335,371,401,406,417,421,436,444,446,447,463,466,469,470,485,491,498; `ui/extras.test.ts` 38,137; `ui/links.test.ts` 171; `ui/menu.test.ts` 144,156,157,158,213,219; `ui/metal-nav.test.ts` 32,179,181,226; `ui/picker.test.ts` 46,47,61,123,125,176,178,230,231,234,235,260,263,264,297,300,303,315,357,362,363,370,377,378,379,380,381,401,403,483,513,515,525,529,532; `ui/search-box.test.ts` 345,347,395,396,416,427,434,469,505; `ui/shell.test.ts` 83,84
- **store call** (55): `state/seeds.test.ts` 76,98,129,130,133,141; `ui/chain.test.ts` 347; `ui/history.test.ts` 219,236; `ui/links.test.ts` 142,144; `ui/metal-nav.test.ts` 172,173,259; `ui/picker.test.ts` 24,67,149,195,284,285,309,310,327,328,329,340,352,359,360,392,393,408,409,418,431,455,456,473,495,496,509,510,522,541; `ui/search-box.test.ts` 205,213,231,264,365,366,373,374,442,459,493
- **getBoundingClientRect** (34): `e2e/flow.spec.ts` 95; `ui/card.test.ts` 172; `ui/chain-compact.test.ts` 57,64; `ui/chain.test.ts` 73,74,221,222,318,326,354,355,417,422,423,424; `ui/extras.test.ts` 29,138; `ui/metal-nav.test.ts` 275; `ui/picker.test.ts` 266,499,500,515,516; `ui/search-box.test.ts` 243,324,352,507; `ui/shell.test.ts` 85
- **getComputedStyle** (27): `ui/card.test.ts` 203,205,207; `ui/chain-compact.test.ts` 54,55; `ui/chain.test.ts` 241,242; `ui/metal-nav.test.ts` 176,201,202,204,205,207,208; `ui/picker.test.ts` 265,435,440,441,443,444,481,482; `ui/search-box.test.ts` 467,468
- **localStorage.getItem** (25): `lib/theme.test.ts` 16,24; `state/seeds.test.ts` 11,60,77,88,136; `state/storage.test.ts` 28,36,66; `ui/chain.test.ts` 449,496; `ui/links.test.ts` 11,61,141,143; `ui/menu.test.ts` 14,91,201,204; `ui/metal-nav.test.ts` 246,254; `ui/picker.test.ts` 372; `ui/shell.test.ts` 111; `ui/welcome.test.ts` 17
- **tick()** (19): `ui/picker.test.ts` 25,68,151,197,286,311,330,341,353,361,394,410,419,432,457,474,497,511,542
- **container** (29): `ui/card.test.ts` 153; `ui/chain-compact.test.ts` 21; `ui/chain.test.ts` 33,40,51,122,209,220,237,316,334,371,436,444; `ui/links.test.ts` 171; `ui/picker.test.ts` 230,315,357,362,363,370,377,378,379,380,381,401,529,532
- **conditional in test** (13): `state/seeds.test.ts` 29,38,50,97,116; `unit/data/schema.test.ts` 77,97,114,115,116,117,118,121
- **conditional expect** (10): `ui/chain.test.ts` 23,24; `ui/metal-nav.test.ts` 207,208; `ui/picker.test.ts` 443,444; `ui/search-box.test.ts` 324; `unit/data/schema.test.ts` 78,97,122
- **unawaited poll** (1): `ui/history.test.ts` 52
- **hook mid-file** (1): `ui/metal-nav.test.ts` 166
- **pw raw locator** (13): `e2e/flow.spec.ts` 42,53,68,89,94,122,187,191,249,320,362,393,402
- **pw conditional** (4): `e2e/flow.spec.ts` 51,99,321,360
- **pw skip** (4): `e2e/flow.spec.ts` 111,129,155,279
- **pw non-web-first** (1): `e2e/flow.spec.ts` 336

## Review log

Two independent reviews of the first version of this plan: codex (10 blockers, 8 gaps, 2 minor) and a Claude
reviewer (11 blockers, 15 gaps, 10 minor). Every value a finding relied on was measured again on a clone of `305fc5b`
before it went into the plan; where a finding's own value was wrong, the row says so.

| Finding | Verdict | Where, or the evidence |
| --- | --- | --- |
| codex B1 `nameStarting` in locators | fixed | A3, A7 (`startingWith` RegExp, `nameStarting` only in `toEqual`); Task 4 `queries.ts`; R1; every locator in Tasks 9–13 |
| codex B2 catch-all route swallows GitHub | fixed | Task 2 `routeE2e`: catch-all registered first (Playwright tries the last route first; checked) |
| codex B3 e2e type check rejects imports | fixed | Task 2 `tsconfig.e2e.json` (`module: preserve`, `moduleResolution: bundler`, `resolveJsonModule`), `with { type: 'json' }`; `tsc -p tsconfig.e2e.json` exit 0 |
| codex B4 rank files cannot bootstrap, reject improvements | fixed | Task 7 `search-eval-ranks.ts` (`recordedRanks`, `UPDATE_SEARCH_EVAL=1`), `worse` = `was !== 0 && (now === 0 \|\| now > was)`; no `toMatchFileSnapshot` |
| codex B5 lint rejects Task 1's support tests | fixed | Task 1 Step 1 (no conditional, an assertion in the `test.fails`); `npx eslint tests e2e` clean on the clone |
| codex B6 `.plan` on `solve`'s array | fixed | Task 11 copy test with literal `'+16x2 +13x2 +7x3 -15 +2'` and `'+16x6 +2 -3x3'`; no `solve` in the test |
| codex B7 gap test never marks a chip | fixed | Task 12 `chips(...).nth(1)` (Punch +2 marks hits 1–7); run in both browsers |
| codex B8 clamp fixture never exceeds 999 | fixed | Task 13: double ingot `n=600` → `1200 Wrought Iron Ingot` → `n=999`, run; the first version's "250 bolts" gives 32 ingots |
| codex B9 every arrow compared with the first meter | fixed | Task 14 `layout/chain-card.test.ts`: each step's own meter; run |
| codex B10 visual project runs in `npm run e2e` and CI | fixed | Task 17 Step 1 (`PW_VISUAL=1` defines the project), Task 2 CI runs `npm run e2e` |
| codex G1 literals delegated; `gameVerdict` has no running work | fixed | Task 12 plan table and `PLATE_TAPS`; Task 7 links/entries literals; Task 11 `Wrought Iron Ingot`; no "record once" step left |
| codex G2 no universal 44 px check | fixed | A7 `touchTargets`; Task 14 `layout/touch-targets.test.ts`, the twelve states named by the reviewer, 48 tests run green |
| codex G3 Task 16 short of A10's matrix | fixed | Task 16 `a11y.spec.ts`: seven screens, `wcag22aa`, star excluded, light/en and dark/ru, 38 tests run green |
| codex G4 blanket `test.fail` masks regressions | fixed | Task 16: `disableRules` of the two D5 rules only on the four screens that show them; three screens run every rule |
| codex G5 skill preamble forbids the work | fixed | Task 5: disposable worktrees, edits allowed there, scoring the diff and output, the exact seeded bug (checked: two tests fail on it), all scenarios rerun after any edit |
| codex G6 dropped assertions | fixed | copy reset (Task 11, fake timers), blur to nowhere (Task 9 flow), ruler width/arrows/overflow (Task 14, `toBeWiderThan(150)`); handoff checks assertion subjects |
| codex G7 visual task is an outline | fixed | Task 17 table (ten looks: URL, viewport, state, action, capture, PNG) and the CI job; only the pixels are runtime-only |
| codex G8 `tabCycle` undecided | fixed | A7, Task 4 `actions.ts` (max 64, the five failure cases) and its four helper tests; star scoped to `menu()` |
| codex M1 `vitest.config.ts` | fixed | Task 18 Files: `vite.config.ts` project `test` objects |
| codex M2 fourth wake-lock test; github move | fixed | B2 row; Task 1 (three tests kept, the visibility test new and run); Task 15 `git mv` |
| claude B1 `nameStarting` in locators | fixed | as codex B1 |
| claude B2 `tsconfig.e2e.json` | fixed | as codex B3 |
| claude B3 lint vs Task 1 tests | fixed | as codex B5; the `meta` part is dropped (neither page nor app has a `theme-color` meta) |
| claude B4 route order | fixed | as codex B2 |
| claude B5 extras 85 number | fixed | the 250-bolt claim was false (32 ingots, re-measured); the reviewer's chestplate `n=125` also gives 1000 (re-measured), but the plan uses the double ingot at `n=600`, the old test's own goal (Task 13, run) |
| claude B6 SearchBox drops the setUi half | fixed | B3 search-box row; Task 9 `flows/search-flow.test.ts`, six flows run in both browsers |
| claude B7 gap test fails | fixed | as codex B7 |
| claude B8 a11y `test.fail` list and import | fixed | Task 16; measured matrix differs from the reviewer's in scope: the open search and the drawer also show `color-contrast`, so four screens skip D5's rules; `asReturningUser` from `./support/app` |
| claude B9 rank files bootstrap | fixed | Task 7; the reviewer's "return `[]` when missing" is not used: a missing file would then pass silently, so it throws and names `npm run search-eval:update` |
| claude B10 visual outside Docker | fixed | as codex B10 |
| claude B11 card.test deleted before Task 14 | fixed | Task 13 keeps card 157's layout half; Task 14 deletes `card.test.ts` |
| claude G1 links test body | fixed | Task 7 `unit/state/links.test.ts` (reviewer's values confirmed: andesite stays `andesite` in `ui`, `linkOf` gives wrought iron), run: 6 passed |
| claude G2 record-once values | fixed | Task 12 table (all values re-measured, equal to the reviewer's), Task 7 entries literal, Task 11 material, A5 `solve` not used, `chain_target_details` via `m.*()` |
| claude G3 copy contradiction | fixed | as codex B6 |
| claude G4 repeated chip names | fixed | A3 (chips by position), Task 12 table note |
| claude G5 wake lock released only by undo | fixed | Task 12: `chips(...).last()` (single Punch +2), `requests: 1, releases: 1`; run |
| claude G6 `compact-target`, `ruler-look`, `hit-order`, spacer | fixed, one part rejected | `compact-target` allowlisted (A3, `eslint.tests.js`); the two settings by fieldset group and radio (Task 12, run). The suggested body spacer is rejected: a spacer outside the App breaks the sticky offset (`toStartBelow` failed with it) and `setup.ts` now fails a test that leaves a node in `<body>`; `scrollToEnd()` on a long page, `roomBelow()` inside the App |
| claude G7 `locale` fixture name | fixed | Task 2 `appLocale` |
| claude G8 `tabCycle` max, star bullets | fixed | max 64 (codex G8's value; long enough for the menu's controls with room), one star test (Task 13) |
| claude G9 A10 vs Task 16 | fixed | A10 and Task 16 state the same scope |
| claude G10 picker 467 not a duplicate | fixed | B3 picker 467 S→ RecipePicker test with `stored.favourites`; B7 row |
| claude G11 four wake-lock behaviours | fixed | as codex M2 |
| claude G12 `vitest.config.ts` | fixed | as codex M1 |
| claude G13 Tasks 8–15 not disjoint | fixed | Part E order note; Execution handoff: one at a time |
| claude G14 builder defaults | fixed | Task 3: no-base defaults, weld names from items, `manyRecipes` contract and its equality test |
| claude G15 skill scenarios | fixed | Task 5 scenarios 7 (level) and 8 (e2e), class `favourite`, identical preamble |
| claude minor 1 `Promise.all` flagged | fixed | `eslint.tests.js` exclusion; Task 4 Step 7 probe |
| claude minor 2 fetch-only guard | fixed | A8 |
| claude minor 3 AGENTS CI artifact | fixed | Task 2 Files and Step 4 |
| claude minor 4 `toMatchAriaSnapshot` | fixed | Part D note (considered, not adopted) |
| claude minor 5 spares untested | fixed | Task 11 "the card says how many of each step are left over", run; Part C |
| claude minor 6 `cleanup()` order | fixed | Task 1 `setup.ts`, A9 |
| claude minor 7 storage:94 not pure | fixed | B2 row, Task 7 Step 1 |
| claude minor 8 chain 11 wording | fixed | B3 chain 11 row |
| claude minor 9 `rankAll` needs `accepts` | fixed | Task 7 `search-eval-ranks.ts` |
| claude minor 10 flakiness policy | fixed | A9 paragraph; Task 18 Step 4 shuffle |

Totals: codex 20 findings, 20 fixed, 0 rejected; Claude reviewer 36 findings, 36 fixed (one part of G6, the body
spacer, rejected with evidence), 0 rejected outright. New in this revision, found while running the tests: D9 (the
drawer left in `<body>`), the `<body>` leftover check in `setup.ts`, and `toHaveTextContent` being a whole-text
match in Vitest 5.1.2 (A5).

### Round 2

Second reviews of the revised plan: codex confirmed 17 of its 20 and found 2 new blockers; the Claude reviewer
confirmed all 56 and found N1–N6. The two disagreed on Task 12's chain 81 test; it was run on the planning clone in
both browsers: one tap on the shield's `Shrink +16 ×5` leaves it unmarked (`expected false to be true`, 2 failed),
so codex is right about the test and the Claude reviewer about the prose; both are fixed.

| Finding | Verdict | Where, or the evidence |
| --- | --- | --- |
| codex r2 N1 one-tap rule false, chain 81 fails | fixed | A5 table, R12, the Migration actions note, B3 chain 81, Task 12 (the rule from `PlanChips.svelte:35-38`; chain 81 taps `Upset +13 ×2` and asserts `Shrink` done; code given, 2 passed per browser) |
| codex r2 N2 `visual` constant fails type check | fixed | Task 17 Step 1: `as const` on `animations` and `caret`; `tsc -p tsconfig.node.json` and `tsc -p tsconfig.e2e.json` exit 0 with the project in the config |
| codex r2 G7 three capture rows wrong | fixed | Task 17 Step 3, the whole `e2e/visual.spec.ts`: custom recipe on a metal page (closed and open), the Tools group filtered by its Pickaxe Head tile, `Weld Chestplate` from `msg('chain_weld_step')`; also two more rows the reviewer did not run were wrong (favourite names start with `msg('fav_marker')`, Favourites has no `h2`); all 22 tests ran with `PW_VISUAL=1` outside the container, and `--repeat-each=3` matched (66 passed) |
| codex r2 B4 D7 rejection branch | fixed | Part D D7 fallback and Task 7: on rejection the file stays as at `305fc5b`; no ranks, helper, script or promised diff |
| codex r2 G2 wrapped radios dropped | fixed | A7, A10, Task 4 `queries.ts`: a wrapped radio or checkbox is mapped to its `label`; new `queries.test.ts` case (a 10 px label is returned and fails `toBeTouchSized`); the touch matrix still passes, 56 passed with the query tests |
| claude r2 N1 unused `Page` import | fixed | Task 2 Step 5 drops the import; the step applied in full on the clone: `tsc` exit 0, eslint clean, 63 passed (60 + the new `openFresh` test × 3) |
| claude r2 N2 tap prose | fixed | as codex r2 N1 (the five places, plus the actions note that said a tap on the last chip marks the whole plan) |
| claude r2 N3 two bolts share an output | fixed | Task 3 `chainDataset()` bullet: `sameOutputAs: 'tfc:anvil/wrought_iron_bolt_from_ingot'`; a scan of the three fixtures finds no other shared output than the two fixed in `pickerDataset()` |
| claude r2 N4 leftover check vs `onTestFinished` | fixed | A9: body nodes go in `finally` or a file-level `afterEach`, never `onTestFinished` |
| claude r2 N5 `openFresh` device and port | fixed | Task 2 `app.ts`: `openFresh(browser, info)` copies `baseURL`, viewport, user agent, scale, `isMobile`, `hasTouch` from `info.project.use`; new `app.spec.ts` test checks the welcome screen and the viewport in all three projects (`--repeat-each=5`, 45 passed) |
| claude r2 N6 `openMetals` non-retrying check | fixed | Task 2 `app.ts`: waits with `expect(change.or(metal).first()).toBeVisible()` before the branch; the project decides phone vs desktop as before |

Round 2 totals: codex 5 open items, 5 fixed, 0 rejected; Claude reviewer 6 new, 6 fixed, 0 rejected.
