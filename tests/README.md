# Testing conventions

The rules a machine can check are in `eslint.tests.js`; the judgment calls are here and in
`.claude/skills/writing-tests/`.

**An AI agent reads `.claude/skills/writing-tests/SKILL.md` before writing or changing a test, deadline or not.** It
says which level a case belongs to and what the reply must show (the failing run, the full `npm run verify`).

## A1. Which level

| Level              | Folder                                                                                                      | Runs in                                                    | Put here                                                                                                                                                                                                                                              | Never here                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Unit               | `tests/unit/<path under src/lib>/<module>.test.ts` (files directly in `src/lib` go under `tests/unit/lib/`) | Node                                                       | pure logic with input/output tables: target, solver, rules, search ranking, chains, selection, share links, `migrate`, `applyLink`/`linkOf`, dataset schema; checks of the bundled `public/data` (`bundled-dataset`, `search-quality`, `search-eval`) | DOM, `localStorage`, timers, Svelte components                         |
| Browser: module    | `tests/browser/lib/`, `tests/browser/state/`, `tests/browser/i18n/` (mirror `src/lib`)                      | Chromium + Firefox                                         | modules that need a browser API: storage, `storage` events, theme, wake lock, prefs, `IntersectionObserver`, locale detection                                                                                                                         | rendering components                                                   |
| Browser: component | `tests/browser/components/<Component>.test.ts`                                                              | Chromium + Firefox                                         | one component through `renderWith`: roles, names, keyboard, focus, live regions, the callback props it calls                                                                                                                                          | effects that show only in another component (move to a flow)           |
| Browser: flow      | `tests/browser/flows/<scenario>.test.ts`                                                                    | Chromium + Firefox                                         | the App through `renderApp`: a user scenario across components (address and history, seed library, chain progress, menu)                                                                                                                              | ranking cases (unit), pixel geometry (layout), real data (unit or e2e) |
| Browser: layout    | `tests/browser/layout/<area>.test.ts`                                                                       | Chromium + Firefox                                         | the 360 px and 44 px rules, overlap of rows, sticky offsets: only through the A7 layout matchers                                                                                                                                                      | behaviour checks                                                       |
| e2e                | `e2e/<scenario>.spec.ts`                                                                                    | Playwright: phone 360×740, desktop Chrome, desktop Firefox | what only the built site shows: real `dataset.json` and base path, reload and `localStorage`, real Back/Forward, real keyboard shortcuts, a link in a fresh context, theme before paint, locale switch (it reloads), axe                              | anything a browser test can show; more than one test per scenario      |
| Visual (D6)        | `e2e/visual.spec.ts`, project `visual`                                                                      | Playwright in the pinned Docker image                      | looks: colours, outlines, hover veils, corner marks, badges                                                                                                                                                                                           | behaviour                                                              |
| Datagen            | `tools/datagen/tests/test_<module>.py`                                                                      | Python `unittest`                                          | the generator: names, icons, overrides                                                                                                                                                                                                                | the web app                                                            |

Decide by asking, in order: is it pure? → unit. Does it need one browser API but no component? → browser module.
Is the subject one component's contract (what it renders, which callback it calls)? → component. Does it need
several components or the address? → flow. Is it about pixels? → layout. Does it need a real reload, a fresh
context, the production build, or real keystrokes the browser intercepts? → e2e.

Per-test caps are enforced by the runner: a test over its timeout fails, and Vitest marks one over its slow
threshold. Never raise a cap to make a test pass; make the test cheaper (the `writing-tests` skill, "A slow or
flaky test"). Vitest 5 takes `slowTestThreshold` only globally, so `vite.config.ts` uses 500 ms when only the unit
project runs (`npm run test:unit`) and 1500 ms otherwise. The browser project runs at most 4 workers, shared by both browsers: more are faster but slow each test (at 8 the
suite took 39 s and a Firefox test 4.5 s against its 5 s cap, at 12 some broke it); at 4 the slowest takes 1.8 s.
`npx vitest run --project browser --sequence.shuffle` passes, so no test depends on another's order.

Suite times, measured 2026-12-28 on an Intel Core i7-13700HX (24 threads), three runs each, all green; runner time
is what Vitest or Playwright prints, wall time includes npm and Paraglide. A CI runner takes about twice as long.

| Suite   | Test timeout | Slow threshold | Runner time, three runs | Wall time, three runs | Target |
| ------- | ------------ | -------------- | ----------------------- | --------------------- | ------ |
| Unit    | 2000 ms      | 500 ms         | 3.65, 3.52, 3.55 s      | 7.5, 6.5, 6.9 s       | < 6 s  |
| Browser | 5000 ms      | 1500 ms        | 53.5, 53.7, 55.2 s      | —                     | < 30 s |
| E2e     | 10000 ms     | —              | 29.8, 28.4, 28.2 s      | 30.9, 30.1, 29.2 s    | < 20 s |

The browser and e2e suites are over their targets. The plan's clone ran the browser project in 28 s, but at the
default worker count, where tests broke their caps. Single Firefox tests take 1 to 1.8 s even alone; making them
cheaper is the way back under the target, not more workers. A new test should not add to the overrun.

## A2. Layout and naming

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

## A3. Finding elements (browser and e2e)

Priority, highest first:

1. `getByRole(role, { name })` — buttons, links, options, dialogs, groups, headings, status, img, meter.
2. `getByLabelText` / `getByLabel` — form fields.
3. `getByText` — non-interactive text (notes, hints).
4. `getByAltText`, `getByTitle` — only when 1–3 cannot reach it.
5. `getByTestId` — only for the ids in the allowlist below; ESLint rejects non-allowlisted literal arguments in `tests/browser/{components,flows,layout}/**/*.test.ts` and `e2e/**/*.spec.ts`. Template literals and variable arguments are not checked.

Testid allowlist (elements with no role and no name a user perceives): `chain-step`, `card-compact`,
`compact-step`, `compact-target`, `ruler-target`, `ruler-current`, `github-stars`. Scope with a locator chain
(`card.getByRole(...)`), never with CSS.

Never: `querySelector`, `container`, `.element().children`, `closest`, `previousElementSibling`, CSS classes,
`data-*` attributes other than the allowlisted test ids (one exception: the work bar's `data-look`, A5),
`nth()` to tell apart elements that have names. Positional choice (`first()`, `last()`, `nth()`) is allowed only
when position is the behaviour ("the first result", "Enter picks the third option") and for hit chips: a plan
repeats names (`Punch +2` twice), so a chip is `chips(scope).nth(i)` with `i` from the literal plan (Task 12's
table).

Names that start with a text: `getByRole('option', { name: startingWith('Copper') })` (a `RegExp`; a locator's
`name` takes only a string or a `RegExp`, never an asymmetric matcher). `nameStarting(text)` is the same test as an
asymmetric matcher, only for `toEqual` over `names()`.

Text: `m.key(params)` for UI text (the locale is the one `renderApp`/`renderWith` set); dataset and fixture names through variables from the fixture the test uses. In e2e, `msg('key', params, locale)` from `e2e/support/messages.ts`.
ESLint rejects string literal `getByRole` option names (including templates without expressions) and string literal first arguments to label, placeholder and title queries in `tests/browser/{components,flows,layout}/**/*.test.ts` and `e2e/**/*.spec.ts`; support helpers are outside this scope.

## A4. Acting

- Act as the user: `locator.click()`, `fill()`, `selectOptions()`, `userEvent.keyboard()`, `userEvent.tab()`;
  in e2e `page.keyboard.press()`, `page.goBack()`.
- Never act through the store (`appState.setUi`, `setChain`, `toggleFavourite`, `openSeed`) or `tick()` in a
  component, flow or layout test. Arrange initial state with `Setup` (`seeds`, `stored`, `hash`, `locale`,
  `dataset`, `network`) or a pref's own API (`recentGoals.add(id)`); a change in the middle of a test is a user
  action, so a test that needs one is a flow.
- Module tests (`tests/browser/state`, `lib`, unit) call the module's API: that is their act.

## A5. Asserting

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

  | Instead of                                                                                    | Use                                                                                                                                                                                                       |
  | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `toHaveClass('done')` on a chip                                                               | `toHaveAttribute('aria-pressed', 'true')` (D1); fallback `isMarked(chip)` (A7)                                                                                                                            |
  | `getComputedStyle(...)` colour/outline/`::before`                                             | a `toHaveScreenshot` in `e2e/visual.spec.ts` (D6); fallback a test in `tests/browser/style/` (the only folder where `getComputedStyle` is allowed)                                                        |
  | `compareDocumentPosition`, `previousElementSibling`, `closest`                                | `names()` order of a role query in the right scope                                                                                                                                                        |
  | `JSON.parse(localStorage.getItem(STATE_KEY))` to prove "saved"                                | `reopenApp()` and assert what the reopened app shows                                                                                                                                                      |
  | `appState.ui.metal === 'bronze'` after a click                                                | `await expect.element(currentPage('Bronze')).toBeVisible()` and `aria-current` on the metal button                                                                                                        |
  | `expect(page.url()).toContain(...)`                                                           | `await expect(page).toHaveURL(...)` (browser flows: `await expect.poll(() => location.hash)`)                                                                                                             |
  | `getBoundingClientRect` ≥ 44, `left >= 0`, `top >= bottom`                                    | `toBeTouchSized()`, `toLieInside()`, `toOverlap()`, `toStartBelow()` in `tests/browser/layout/`                                                                                                           |
  | `scrollWidth <= innerWidth`                                                                   | `toHaveNoHorizontalOverflow()` in layout tests, `expectNoHorizontalOverflow(page)` in e2e                                                                                                                 |
  | loop "click until done"                                                                       | the known plan: a tap on unfinished chip `i` marks every earlier chip and one more hit of chip `i`, so tap the chip after a repeated one to finish it, or tap a chip as many times as its count (Task 12) |
  | an expected value built with the code under test (`solve`, `formatPlan`, `goal.family ? ...`) | a literal measured once and written in the test, the game fixture (`gameTarget`) or `gameVerdict`                                                                                                         |
  | the work bar's look read from classes or styles                                               | `toHaveAttribute('data-look', 'simple')` on the meter (the bar names the look it draws; the picture itself is D6's)                                                                                       |

- Every assertion in a loop or `test.each` carries a message naming the case: `expect(x, \`step ${id}\`)`.

## A6. Data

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

## A7. Helpers, builders and matchers (exact names)

Browser (`tests/browser/support/`):

| Name                                           | Signature                                                                                                                                                                                                                                                                                                                                                | File                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `renderApp`                                    | `(opts?: Setup) => Promise<AppScreen>`                                                                                                                                                                                                                                                                                                                   | `render.ts`                                                  |
| `reopenApp`                                    | `(opts?: Omit<Setup, 'keepStorage'>) => Promise<AppScreen>` (unmounts the last App, renders again with `keepStorage: true`)                                                                                                                                                                                                                              | `render.ts`                                                  |
| `renderWith`                                   | `<P extends Record<string, unknown>>(C: Component<P>, props: P, opts?: Setup) => Promise<ComponentScreen>`                                                                                                                                                                                                                                               | `render.ts`                                                  |
| `countHistoryEntries`                          | `() => () => number`                                                                                                                                                                                                                                                                                                                                     | `render.ts`                                                  |
| `routeNetwork`                                 | `(routes: NetworkRoutes) => NetworkLog`                                                                                                                                                                                                                                                                                                                  | `network.ts`                                                 |
| `blockStorage`, `restoreStorage`, `storedKeys` | as today                                                                                                                                                                                                                                                                                                                                                 | `block-storage.ts` (renamed from `tests/browser/storage.ts`) |
| `wakeLock`                                     | `() => FakeWakeLock`                                                                                                                                                                                                                                                                                                                                     | `wake-lock.ts`                                               |
| `names`                                        | `(l: Locator) => string[]`                                                                                                                                                                                                                                                                                                                               | `queries.ts`                                                 |
| `startingWith`                                 | `(text: string) => RegExp` (the name starts with `text` followed by a space or the end; for locator `name` options and `toHaveAccessibleName`)                                                                                                                                                                                                           | `queries.ts`                                                 |
| `nameStarting`                                 | `(text: string) => AsymmetricMatcher` (`expect.stringMatching(startingWith(text))`; only for `toEqual` over `names()`)                                                                                                                                                                                                                                   | `queries.ts`                                                 |
| `currentPage`                                  | `(name: string) => Locator` (`page.getByRole('heading', { level: 2, name, exact: true })`: the picker's `h2` names the open page, `RecipePicker.svelte:169`)                                                                                                                                                                                             | `queries.ts`                                                 |
| `hitPlan`                                      | `(step: Locator) => Locator` (D2: `step.getByRole('group', { name: m.chain_hit_plan() })`; fallback `step`)                                                                                                                                                                                                                                              | `queries.ts`                                                 |
| `chips`                                        | `(scope: Locator) => Locator` (D2: buttons of `hitPlan`; fallback `scope.getByTestId('chip')`)                                                                                                                                                                                                                                                           | `queries.ts`                                                 |
| `isMarked`                                     | `(chip: Locator) => boolean` (D1: `aria-pressed === 'true'`; fallback the `done` class); only inside `expect.poll`                                                                                                                                                                                                                                       | `queries.ts`                                                 |
| `chainCard`                                    | `() => Locator` (D4: `page.getByRole('article')`; fallback `page.getByTestId('chain')`)                                                                                                                                                                                                                                                                  | `queries.ts`                                                 |
| `toBeTouchSized`                               | matcher on a Locator or Element: width and height ≥ 44                                                                                                                                                                                                                                                                                                   | `matchers.ts`                                                |
| `toHaveNoHorizontalOverflow`                   | matcher on a Locator or Element (e.g. `pageRoot()`): `scrollWidth <= clientWidth`                                                                                                                                                                                                                                                                        | `matchers.ts`                                                |
| `toLieInside`                                  | matcher `(container: Locator, margin?: { left?: number; right?: number; top?: number; bottom?: number })`: every matched element's rect lies inside the container's, at least `margin` px from its edges                                                                                                                                                 | `matchers.ts`                                                |
| `toEndInVisualViewport`                        | matcher `()`: every matched element ends above the visual viewport's bottom (the part an on-screen keyboard leaves visible)                                                                                                                                                                                                                              | `matchers.ts`                                                |
| `toOverlap`                                    | matcher `(other: Locator)`: some matched element's rect intersects `other`'s (use with `.not`)                                                                                                                                                                                                                                                           | `matchers.ts`                                                |
| `toStartBelow`                                 | matcher `(other: Locator, maxGap?: number)` (default 1): the top edge is between `other`'s bottom − 0.5 and bottom + `maxGap`                                                                                                                                                                                                                            | `matchers.ts`                                                |
| `toBeWiderThan`                                | matcher `(minWidth: number)`: every matched element is wider than `minWidth` px                                                                                                                                                                                                                                                                          | `matchers.ts`                                                |
| `toHaveEdgeAt`                                 | matcher `(edge: 'top' / 'right' / 'bottom' / 'left', position: number, tolerance: number)`: every matched viewport edge equals the position within the pixel tolerance                                                                                                                                                                                   | `matchers.ts`                                                |
| `toHaveSameSize`                               | matcher `(other: Target / Size[], tolerance: number)`: widths and heights match another target or the ordered pre-action `sizesOf(target)` snapshot; one reference compares against every element, otherwise counts and order must agree; `sizesOf` is read inside `expect.poll`                                                                         | `matchers.ts`                                                |
| `toHaveContentFit`                             | matcher `(tolerance?: number)` (default 0): scroll width does not exceed client width, and scroll height does not exceed client height plus the pixel tolerance (legacy row checks allow 1 px vertical rounding)                                                                                                                                         | `matchers.ts`                                                |
| `toHaveHorizontalGap`                          | matcher `(other: Target, minGap: number)`: each left edge is at least `minGap` px after the first comparison element's right edge; `compactItems(row)` supplies the compact icon/count box, which has no accessible name or role                                                                                                                         | `matchers.ts`                                                |
| `pageRoot`                                     | `() => Locator` (`page.elementLocator(document.body)`, for `toHaveNoHorizontalOverflow`; a locator on `document.documentElement` matches nothing)                                                                                                                                                                                                        | `queries.ts`                                                 |
| `touchTargets`                                 | `(root: Locator) => Element[]`: every visible `button`, `a[href]` not inside a `p`, `input`, `select`, `summary`, `[role="option"]` in `root`, except inside `github-stars`; a radio or checkbox inside a `label` is replaced by that label (the label is the target); only inside `expect.poll`                                                         | `queries.ts`                                                 |
| `tabCycle`                                     | `(scope: Locator, opts?: { back?: boolean; max?: number }) => Promise<Element[]>` (default `max` 64): presses Tab (Shift+Tab) until focus is back on the start; returns the elements focused, the start last; the start must be inside `scope`; throws at the press that leaves `scope`, focuses nothing, or repeats an element, and after `max` presses | `actions.ts`                                                 |
| `scrollToEnd`                                  | `() => void`: scrolls the window to the end of the page; callers poll for the resulting sticky state                                                                                                                                                                                                                                                     | `actions.ts`                                                 |
| `roomBelow`                                    | `(px?: number) => void` (default 3000): adds room at the end of the App's main content, which unmounting removes                                                                                                                                                                                                                                         | `actions.ts`                                                 |
| `blurToNowhere`                                | `(target: Locator) => void`: focus leaves `target` for nothing                                                                                                                                                                                                                                                                                           | `actions.ts`                                                 |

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

## A8. Network

- Browser: `setup.ts` routes `fetch` before every test (`routeNetwork({})` defaults) and replaces `github-buttons`
  with a fake that draws a host with a closed shadow root, as the real one does. A request nothing answers fails
  the test in `afterEach`, even when the app catches the rejection. Never `vi.stubGlobal('fetch', ...)` in a test;
  pass `Setup.network` or call `routeNetwork`. The guard covers `fetch` only: the app makes no XHR and loads no
  remote image or script (the star button, which would, is faked).
- e2e: the `network` auto fixture answers `UPSTREAM_URL` (403, or the `upstream` option's tag), the star count API
  (`stargazers_count: 7`), and aborts and records every request to another host; a recorded request fails the test.

## A9. Isolation and cleanup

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
every config) or skipped. To find one, run the file with `--repeats=20` (Vitest) or `--repeat-each=20` (Playwright);
every new e2e test is run that way once before its commit. Task 18 runs the browser suite once with
`--sequence.shuffle` to find order dependence.

e2e: every test gets a fresh context; `asReturningUser` writes the stored document once per tab (a `sessionStorage`
guard), so `page.reload()` keeps what the app saved.

## A10. Cross-cutting checks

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

## A11. Visual checks (D6)

- `e2e/visual.spec.ts`, Playwright project `visual` (Chromium only, `snapshotPathTemplate:
'{testDir}/__screenshots__/{testFilePath}/{arg}{ext}'`), run only inside `mcr.microsoft.com/playwright:v1.65.2-noble`
  (fonts must match): `npm run visual` locally, job `visual` in CI.
- Screens: listed in Task 17. Mask `[data-testid="github-stars"]`; seeds and data fixed; animations disabled
  (`animations: 'disabled'`).
- Update baselines: `npm run visual:update`, review the PNG diff in the commit like code.
- Baselines are committed under `e2e/__screenshots__/`.

## A12. Before committing a test

1. Right level (A1) and folder; name is a behaviour sentence; one behaviour.
2. No testid outside the allowlist, no CSS, no store act, no raw storage JSON, no sleep, no raised timeout.
3. Every assertion after an action retries.
4. UI text from `m.*()`/`msg()`, game names from the fixture in use.
5. A bug fix: the test failed before the fix (run it on the unfixed code and keep the failure line for the commit
   message), starts with `// Regression:`.
6. `npm run verify` passes; the new test takes under its level's budget (`npx vitest run <file>` prints durations).
