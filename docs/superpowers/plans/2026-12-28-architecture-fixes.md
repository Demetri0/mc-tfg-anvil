# Architecture fixes A1–A6 and F1, F5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the four High findings and the schema guarantees of the architecture review with the owner's six
decisions, so links, tabs and pack switches never lose or misplace a user's state.

**Architecture:** Each task is one finding, shipped with its own tests, on branch `fix/architecture-a1-a6` from local
`main` (which already holds 0.10.1, unpushed). State changes stay in `src/lib/state`, rules in `src/lib/data`,
`src/lib/core` stays pure; components only render and call state. No stored-format change: `StoredState` stays
version 2.

**Tech Stack:** Svelte 5 runes, TypeScript strict, Zod, Paraglide `m.*()`, Vitest (unit + browser), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-28-architecture-review.md` (F1, F2, F3, F4, F5, F6's alert rules, section 4).
Owner decisions (2026-12-28) override the spec's picks where they differ:

| | Decision |
| -- | -- |
| A1 (D1) | The custom-recipe form refuses an id the dataset knows and offers to open the bundled recipe. A link with `rules` and a known id keeps opening the bundled recipe (today's behaviour). |
| A2 (D2) | The active pack is per tab. `sourceId` in storage is the shared default, read at start only. |
| A3 (D3) | A family item on the Other page shows the same kind of alert as a recipe without a family. |
| A4 (D4) | An unknown recipe link keeps the address, shows `link_unknown_recipe`, shows no card, and is retried when the dataset changes. |
| A5 (D5) | A failed pack switch stays on the current version, shows a message next to the pack menu, saves nothing. |
| A6 (D6) | Counted forging inputs are counted (materials, runs, spares, variant prices), not forbidden. |

## Global Constraints

- AGENTS.md rules 1–11; load the `app-architecture` skill before each task and the `writing-tests` skill before
  each test.
- Every UI string from `m.*()` in both `messages/en.json` and `messages/ru.json` (`npm run i18n:check`).
- Never reset users' stored state; `StoredState.version` stays 2 and `migrate()` is unchanged.
- Every bug fix has a regression test seen failing before the fix (`// Regression: <what the user saw>`).
- Per-test caps are hang guards (unit 2 s, browser 10 s, e2e 30 s): never raised, no sleeps or retries.
- Gates per task, one after another, never in parallel (memory is short): `npm run verify`; after Tasks 5–7 also
  `npm run build && npx playwright test`.
- Commit per task with the message given; never push (shipping is the owner's call, with 0.10.1).

## Review Focus

1. A tab restored from the back/forward cache, then a pick: another tab's new seed must survive (Task 7).
2. An unknown link opened while a recipe is shown at `n=3`, then Back: the recipe at `n=3` returns (Task 5).
3. A pack switch that fails while offline: the card, its hit marks and the search text stay (Task 6).
4. Another tab picks an older pack, then this tab presses Retry after an error: this tab keeps its own pack (Task 6).
5. A counted input inside a weld chain: the weld's inputs and the materials both count it (Task 1).

---

### Task 1: Counted forging inputs (A6)

**Files:**
- Modify: `src/lib/data/select.ts:75-82` (`producerOfGoal`), `src/lib/data/chain-view.ts:81-84` (step inputs),
  `src/lib/components/StepDetails.svelte` (input row), `src/lib/components/WeldStep.svelte` (input icons)
- Test: `tests/unit/data/select.test.ts`, `tests/unit/data/chain-view.test.ts`, `tests/browser/flows/chain-card.test.ts`

**Interfaces:**
- Produces: `StepView.inputs[i].count: number` (1 when the dataset has none). `Producer.inputs` repeats an item id
  once per unit (core is unchanged: it already sums repeated inputs, as a weld of two ingots does).

- [ ] **Step 1: Failing tests.** In `select.test.ts`, "a counted input is one producer input per unit":
  `producerOfGoal(recipe with input { item: 'x', count: 2 }).inputs` equals `['x', 'x']`. In `chain-view.test.ts`,
  "a counted input doubles its runs and materials": build with `chainBuilder()` a forging whose input is an ingot
  with `count: 2`; at quantity 3, `chainView(...).materials` names 6 of that ingot, and the step's `inputs[0].count`
  is 2. Also "a counted input inside a weld chain is counted once per weld": a weld whose input comes from that
  forging; materials double the forging's input per weld run.
- [ ] **Step 2:** `npx vitest run --project unit tests/unit/data/select.test.ts tests/unit/data/chain-view.test.ts`
  → the new tests FAIL (inputs `['x']`, materials 3).
- [ ] **Step 3:** `producerOfGoal`: `inputs` is `flatMap((i) => Array.from({ length: i.count ?? 1 }, () => i.item))`;
  welds keep one entry per input (their schema has no count). `chain-view` step inputs carry
  `count: 'count' in i ? (i.count ?? 1) : 1`. `StepDetails` and `WeldStep` show `×{count}` after the input name
  when `count > 1`, in the existing muted repeat style (`.x` of PlanChips is the model).
- [ ] **Step 4:** browser flow test in `chain-card.test.ts`, "a counted input shows its count in the step": a
  dataset with a `count: 2` input; the step's input row reads `×2` (the input's name from the dataset, the count as
  text). Run it, see it pass; with Step 3's template change reverted, see it fail.
- [ ] **Step 5:** `npm run verify`, then commit `fix(chain): a counted forging input counts in runs, materials and
  prices`.

### Task 2: Dataset schema guarantees (F5)

**Files:**
- Modify: `src/lib/data/schema.ts:104-143` (`superRefine`)
- Test: `tests/unit/data/schema.test.ts`

**Interfaces:**
- Consumes: `validateDataset(json: unknown): Dataset` (unchanged signature); `DataLoadError` kind `schema`.

- [ ] **Step 1: Failing tests,** each through `validateDataset` on a `chainBuilder()` dataset with one defect,
  expecting a `DataLoadError` of kind `schema` whose message names the path: "duplicate goal ids across recipes and
  welds are refused"; "an input item missing from items is refused"; "an output item missing from items is
  refused"; "two goals of one family and metal are refused"; "duplicate metal keys are refused"; "duplicate family
  keys are refused". And "a counted input is accepted" (A6: `count: 2` passes).
- [ ] **Step 2:** run them, all but the last FAIL.
- [ ] **Step 3:** add the rules to `superRefine`, one `ctx.addIssue` per defect with `path` set to the offending
  element (for example `['recipes', 3, 'input', 'item']`).
- [ ] **Step 4:** run `schema.test.ts` and `bundled-dataset.test.ts` (both shipped datasets still pass), then
  `npm run verify`; commit `fix(data): the schema guarantees unique ids, known items and one goal per family and
  metal`.

### Task 3: The custom form refuses a known recipe id (A1)

**Files:**
- Modify: `src/lib/components/CustomRecipe.svelte` (props, submit), `src/routes/Calculator.svelte:159` (passes them),
  `messages/en.json`, `messages/ru.json`
- Test: `tests/browser/flows/chain-card.test.ts` (where the custom-recipe flows live)

**Interfaces:**
- Produces: `CustomRecipe` props `known?: (id: string) => boolean` and `onopen?: (id: string) => void`.
- Messages: `custom_id_known`: en "This recipe is already in the list.", ru "Этот рецепт уже есть в списке.";
  `custom_open_known`: en "Open it", ru "Открыть его".

- [ ] **Step 1: Failing test,** "// Regression: a known id typed as a custom recipe turned into the bundled one on
  reload" — "the custom form refuses a recipe the list has and opens it instead": type
  `tfc:anvil/copper_pickaxe_head` (an id in the test dataset) into the form, submit; the card stays as it was, the
  form shows `m.custom_id_known()`; press `m.custom_open_known()`; the bundled recipe's card opens (its title from
  the dataset) and the address is `#/r/<that id>?seed=…` without `rules`.
- [ ] **Step 2:** run it, FAIL.
- [ ] **Step 3:** in `submit`, after `isRecipeId`, `if (known?.(id.trim()))` set a `knownId` state and return; the
  error paragraph and an `Open it` button (`type="button"`, at least 44×44 px) call `onopen(knownId)`. Calculator
  passes `known={(id) => goalsOf(dataset).some((g) => g.id === id)}` and `onopen` that opens the goal the way a
  sibling is opened (`openRecipe`).
- [ ] **Step 4:** run it, PASS; `npm run verify`; commit `fix(custom): a recipe the list has is opened, not
  copied as a custom one`.

### Task 4: A family item on the Other page shows an alert (A3)

**Files:**
- Modify: `src/lib/data/select.ts:30-52` (`resolveSelection`, family branch), `src/routes/Calculator.svelte:52-71`
  (`missing`)
- Test: `tests/unit/data/select.test.ts`, `tests/browser/flows/metal-pages.test.ts`

**Interfaces:**
- Consumes: messages `card_made_from` (`{ item, metal }`), unchanged.

- [ ] **Step 1: Failing tests.** Unit: "a family with metals resolves to nothing on the Other page":
  `resolveSelection(d, 'family:<key>', 'copper', 'other')` is `null`; without the group argument it still resolves
  (the address keeps the item). Flow: "a family item stays off the Other page and says where it is made": open a
  family item on a metal page, open Other; there is no card, and the alert reads
  `m.card_made_from({ item: <the metal's output name>, metal: <the metal's name> })`; going back to the metal
  shows the card again.
- [ ] **Step 2:** run them, FAIL (the card stays on Other).
- [ ] **Step 3:** `resolveSelection`, family branch: `if (group === 'other' && members.some((r) => r.metal))
  return null`. In `missing`, on Other with a `family:` selection, name the browsed metal's member and that metal
  with `card_made_from`.
- [ ] **Step 4:** run them, PASS; `npm run verify`; commit `fix(picker): a family item on the Other page says where
  it is made, like a recipe without a family`.

### Task 5: An unknown recipe link is state, not a notice beside another card (A4, F3)

**Files:**
- Modify: `src/lib/state/links.ts:17-38` (`applyLink`), `src/lib/state/app-state.svelte.ts` (`unavailable`),
  `src/App.svelte:41-80, 113-114`, `src/routes/Calculator.svelte` (no card while unavailable)
- Test: `tests/unit/state/links.test.ts`, `tests/browser/flows/address-and-history.test.ts`

**Interfaces:**
- Produces: `applyLink(app: AppState, d: Dataset, link: Link): 'ok' | 'unavailable'` — all or nothing: on
  `'unavailable'` neither the seed, the page, the selection nor the chain changes. `AppState.unavailable: string |
  null` (runtime, never stored), set by `applyLink`, cleared by `setUi` and by a successful `applyLink`.
  App re-applies the current address when `datasetState.dataset` changes to another object (used by Task 6).

- [ ] **Step 1: Failing tests.** Unit (links): "an unknown recipe changes neither seed, page nor chain": after a
  known link at `n=3`, `applyLink` of `{ recipeId: 'tfc:anvil/nope', seed: '777' }` returns `'unavailable'`,
  `app.seed.input`, `app.ui` and `app.chain` are as before, `app.unavailable` is `'tfc:anvil/nope'`. Flow:
  "// Regression: an unknown link showed the previous recipe under the new seed and lost its own address" — from a
  recipe at `n=3` open `#/r/tfc:anvil/nope?seed=777`; the address stays exactly that, there is no chain card, the
  notice `m.link_unknown_recipe({ id: 'tfc:anvil/nope' })` shows; `history.back()` shows the recipe at `n=3` again
  and no notice. And "picking a recipe after an unknown link opens it and writes its address".
- [ ] **Step 2:** run them, FAIL.
- [ ] **Step 3:** `applyLink` resolves the recipe first and returns `'unavailable'` before any write when the id is
  unknown and `link.rules` is absent. App: drop the local `unknownRecipe`; the notice and Calculator read
  `appState.unavailable`; the writer effect returns early while it is set; an effect keyed on the dataset object
  re-applies `parseHash(location.hash)` when the dataset changes after the first load. Calculator renders no card
  (and no compact card) while `appState.unavailable` is set; the picker stays.
- [ ] **Step 4:** run them, PASS; `npm run verify`; `npm run build && npx playwright test`; commit
  `fix(links): an unknown recipe link keeps its address and shows no other card`.

### Task 6: The pack switch is per tab and survives a failed load (A2, A5, F4)

**Files:**
- Modify: `src/lib/state/dataset.svelte.ts`, `src/lib/components/PackSwitch.svelte:27-30` and its markup,
  `src/App.svelte` (keep the calculator while switching), `messages/en.json`, `messages/ru.json`
- Test: `tests/browser/components/PackSwitch.test.ts`, `tests/browser/state/app-state.test.ts`,
  `tests/browser/flows/menu.test.ts`

**Interfaces:**
- Produces on `DatasetState`: `selectSource(id: string): Promise<void>` (loads with the generation guard; on success
  swaps `dataset` and `source` and calls `app.setSourceId(id === newest ? undefined : id)`; on failure keeps both and
  sets `switchError`); `get switching(): boolean`; `get switchError(): { packVersion: string } | null`. `reload()`
  loads the tab's own active source (the one chosen at start from `app.sourceId`, or by `selectSource`), never
  `app.sourceId` read again. `status` stays `'ready'` while a switch loads.
- Messages: `pack_switch_failed`: en "Could not load version {version}. The current one stays.", ru "Не удалось
  загрузить версию {version}. Остаётся текущая."; `pack_switching`: en "Loading version {version}…", ru
  "Загружается версия {version}…".

- [ ] **Step 1: Failing tests.** Component (`Setup.network` fails the older version's `dataset.json`): "a failed
  switch keeps the current version and says so": choose the older version; the select returns to the current one,
  `m.pack_switch_failed({ version })` shows, `localStorage` `sourceId` is unchanged (read through the app's own
  reopen, `reopenApp()`). Flow (menu): "a pack switch keeps the open card while it loads". Browser module: "another
  tab's pack choice does not change this tab's pack": a `storage` event with another `sourceId`, then
  `datasetState.reload()`; `datasetState.source.id` is still this tab's.
- [ ] **Step 2:** run them, FAIL.
- [ ] **Step 3:** implement the interface above; PackSwitch calls only `selectSource`, shows `pack_switching` while
  `switching`, and `pack_switch_failed` when `switchError` is set (role `status`); App renders the calculator while
  `status === 'ready'` or a switch is loading. After a successful swap Task 5's re-apply filters `via` through
  `applyLink`.
- [ ] **Step 4:** run them, PASS; `npm run verify`; `npm run build && npx playwright test`; commit `fix(pack): the
  pack version is per tab, and a failed switch keeps the current one`.

### Task 7: A tab never overwrites another tab's library (F1)

**Files:**
- Modify: `src/lib/state/storage.ts` (`readState`, `mergeIncoming`, `loadState` start-up only),
  `src/lib/state/app-state.svelte.ts` (`commit`, `onStorage`, `pageshow`)
- Test: `tests/unit/state/storage.test.ts`, `tests/browser/state/app-state.test.ts`

**Interfaces:**
- Produces in `storage.ts`: `readState(): { state: StoredState | null; newer: boolean }` (no writes; `null` for a
  missing or unreadable document) and `mergeIncoming(current: StoredState, incoming: StoredState, rawVersion:
  number): StoredState` (pure: takes `seeds`, `favourites` and `sourceId` from `incoming`, except `favourites` when
  `rawVersion < 2`; keeps `current.ui`; keeps `current.activeSeedId` while that seed is in the merged seeds).
  `loadState()` stays the start-up path, the only one that backs up or removes. In `app-state.svelte.ts`:
  `commit(change: (d: StoredState) => void): void` re-reads with `readState`, merges, applies `change`, saves;
  every mutator that saved goes through it.

- [ ] **Step 1: Failing tests.** Unit, a `mergeIncoming` table: "a version-1 document from an old tab keeps this
  tab's favourites"; "seeds and favourites come from the stored document"; "this tab's ui and active seed stay";
  "an active seed deleted elsewhere falls back to the stored active seed". Browser module: "// Regression: a tab that
  missed another tab's change wrote back its old seed list" — write a document with an extra seed through
  `localStorage.setItem` without firing an event, toggle a favourite, and the stored seeds still hold the extra
  one; "a removed state key keeps this tab's seeds" (a `storage` event with `newValue: null`; the tab keeps its
  library and writes it back); "a page restored from the back/forward cache re-reads the library" (dispatch
  `new PageTransitionEvent('pageshow', { persisted: true })` after a silent write; the new seed is listed).
- [ ] **Step 2:** run them, FAIL.
- [ ] **Step 3:** implement; `onStorage` uses `readState()`: ignore `null` (write this tab's document back), mark
  `newer` as today, otherwise `doc = mergeIncoming(doc, state, version)`; `pageshow` with `persisted` does the same.
- [ ] **Step 4:** run them, PASS; `npm run verify`; `npm run build && npx playwright test`; commit `fix(state): a
  tab merges the stored library before it saves, so another tab's seeds and favourites stay`.

### Task 8: The release notes

**Files:**
- Modify: `CHANGELOG.md` (the `0.10.1` section)

- [ ] **Step 1:** under `### Fixed`, one line per user-visible fix of Tasks 3–7 (in the user's terms, no
  internals: a known recipe in the custom form; a family item on Other; an unknown link; the pack switch per tab and
  after a failure; seeds and favourites kept across tabs). Task 1 and 2 have no user-visible change today.
- [ ] **Step 2:** `npm run format`; commit `docs(changelog): 0.10.1 fixes`. Shipping (date, merge, tag, push)
  follows `.claude/skills/release/SKILL.md` on the owner's word.
