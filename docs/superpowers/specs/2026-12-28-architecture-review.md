# Architecture review: findings and target shape

Date: 2026-12-28. Reviewed commit: `fb14aa8` (release 0.10.0). Line numbers refer to that commit.

Three independent read-only reviews (structure and boundaries; state, data flow and robustness; a whole-application
seat) were merged here. Every High and Medium finding was checked again in the code before it was kept. Nothing was
run: the scenarios are read from the code, and each finding names the test that must fail first to prove it.

This is a spec for a later implementation plan, not the plan. The skill that keeps the result intact is
`.claude/skills/app-architecture/SKILL.md`.

## 1. The architecture as it is

- `src/lib/core/` is pure and imports nothing outside itself (rule 4 holds): target formula, rules, solver, chain
  planner over a producer graph, seed parsing, search scoring.
- `src/lib/data/` adapts the Zod-validated `Dataset` to core: `DataSource` and the registry (async), `select.ts`
  (selection rules, goal list and graph, cached per dataset object), `entries.ts` (picker and search rows),
  `chain-view.ts` (named steps, materials, variants). Pure apart from `fetch` in `bundled.ts`.
- `src/lib/share.ts` is the address format (pure); `src/lib/state/links.ts` maps address and state both ways.
- `src/lib/state/` holds three rune stores made per App and handed down by context: `AppState` (the stored document
  plus tab-only `linkSeed` and `chain`), `DatasetState` (load with a generation guard), `ViewState` (two prefs).
  `storage.ts` is the versioned document with `migrate()`; small prefs live under their own keys (`prefs.ts`).
- `App.svelte` owns the address: it applies it on load and on `hashchange` and writes it back from an effect.
- `Calculator.svelte` resolves the selection, decides the "not in this metal" alert and builds the card's view;
  `ChainCard.svelte` solves every forging, owns the hit marks and the wake lock.
- Dependency direction is clean (`core` ← `data` ← `state` ← components and routes). No component imports dataset
  files, no hardcoded UI strings were found, and game names come through `nameIn`.

The problems sit between the layers: who owns the selection, the chain options, the address, the stored document
and the dataset's guarantees.

## 2. Findings

Severity: **High**, a bug a user can hit or a lost-data path; **Medium**, a design fault that makes the next change
error-prone; **Low**, local clarity. "Today" says whether a user can hit it with the current code and data.

Counts after merging: High 4, Medium 5, Low 8.

### F1 (High): a save overwrites the shared library with this tab's stale copy

**Status.** Fixed in 0.10.1 (`readState`, `mergeIncoming`, a re-read before every save, `pageshow`); the start-up
write-back of a migrated document was left out. Plan: `docs/superpowers/plans/2026-12-28-architecture-fixes.md`.

**Where.** `src/lib/state/app-state.svelte.ts:35-38` (`save` writes `$state.snapshot(doc)`), `:41-58`
(`onStorage`), every mutator that calls `save()` (`:79-101, 124-129, 155-165, 180-209`);
`src/lib/state/storage.ts:58-76` (`migrate`), `:88-91` (`lossy`), `:119-143` (`loadState`), `:145-154`.
There is no `pageshow` listener in `src/` (only `wake-lock.ts` listens to `visibilitychange`).

**What.** Cross-tab consistency rests on every `storage` event arriving and being applied before this tab writes
again. Each write is the whole in-memory document, seeds and favourites included.

1. A tab restored from the back/forward cache missed the events while frozen and never re-reads. Its next click
   (`setUi` saves on nearly every pick) writes back its old seed list, and seeds or favourites added in another tab
   are gone. Two tabs writing within the event latency do the same.
2. `onStorage` adopts whatever `loadState()` returns. A version-1 document written by a tab still running an old
   build migrates to `favourites: []`, this tab adopts it, and its next save makes the loss permanent. Version 3
   will repeat this for every new field. A removed key (`newValue === null`) or an unreadable value gives
   `emptyState()` with `persistent: true`, and that is adopted too.
3. `loadState()` is a read that writes. In `onStorage`, every open tab makes its own `corrupt:<time>` backup and
   calls `removeItem`, which fires the event again in the other tabs. A lossy document is backed up on every page
   load until the first save, because the migrated document is never written back. Backups are never pruned, and
   once a quota error sets `persistent = false`, nothing sets it back.

**Why.** Rule 7 ("never reset users' stored state") is broken in effect, though no code resets on purpose.
Today: yes, deduced from the code (a bfcache restore, then any pick). The test below must prove it first.

**Target shape.**

```ts
// storage.ts (the pure parts are unit-tested in Node)
export function readState(): { raw: unknown; state: StoredState | null; newer: boolean; empty: boolean } // no writes
export function recoverAtStart(): Loaded // the only caller of backup/removeItem; writes a migrated or lossy
                                         // document back once, so the backup happens once
export function mergeIncoming(current: StoredState, incoming: StoredState, rawVersion: number): StoredState
// app-state.svelte.ts
function commit(change: (d: StoredState) => void): void // re-read + mergeIncoming, apply the change, save
```

Every mutator becomes `commit((d) => …)` and works by id on the re-read document. `onStorage` uses `readState()`,
ignores empty or unreadable values (and writes its own document back), and keeps the fields an older version cannot
carry. `pageshow` with `e.persisted` re-reads. Cost: about 70 lines in two files, no stored-format change.

**Tests.** Unit `tests/unit/state/storage.test.ts`: a `mergeIncoming` table (a v1 incoming document keeps the
favourites; library fields are taken; `ui` and a still-present `activeSeedId` are kept). Browser module
`tests/browser/state/app-state.test.ts`: write a document with an extra seed through `localStorage.setItem` without
an event, toggle a favourite, and the stored seeds keep the extra one (fails today); a removed key keeps this tab's
seeds.

### F2 (High): a custom recipe with a known id turns into the bundled recipe when its address is applied again

**Status.** Fixed in 0.10.1 by the owner's choice (b): the custom form refuses a known id and offers to open it.

**Where.** `src/lib/components/CustomRecipe.svelte:26-30` (any valid id accepted), `src/routes/Calculator.svelte:33-34,
71-78`, `src/lib/state/links.ts:30-35` (`if (r) … else if (link.rules)`), `:64-65`, `src/lib/share.ts:47, 88-89`.

**What.** The form submits `tfc:anvil/copper_pickaxe_head` with no rules. The card shows an unconstrained custom
forging and the address gets `rules=`. After a reload, Back/Forward to it, or a language switch (it reloads the
page), `applyLink` finds the id in the dataset first and drops the custom marker. The card now has the bundled rules
and a material chain. The target is the same, the plan is not. Today: yes.

**Target shape.** The presence of `rules` in a `Link` (an empty list included) is the custom marker, and it wins:
`applyLink` handles `link.rules !== undefined` before the dataset lookup. The URL format is unchanged. Owner
decision D1 chooses between this and refusing known ids in the form.

**Tests.** Unit `tests/unit/state/links.test.ts`: a known id with `rules: []`, and with other rules, stays custom
through `applyLink` and `linkOf`. Browser flow `address-and-history.test.ts`: submit a known id in the form, apply
its address again, and the card is the same.

### F3 (High): an unknown recipe address is not the state

**Status.** Fixed in 0.10.1 (D4 (a)): an unknown link changes nothing, keeps its address and is retried on a
pack change.

**Where.** `src/lib/state/links.ts:21-37` (the seed is applied, then `return 'unknown'` comes before page and
chain), `src/App.svelte:41-52` (`unknownRecipe`, `previousGoal`, `rewriteInPlace`), `:62-79` (the writer effect).
Coverage today asserts only the notice: `tests/browser/flows/address-and-history.test.ts:269-282`.

**What.** With a recipe open at `n=3`, open `#/r/tfc:anvil/nope?seed=777`. The seed is applied, the selection and
the chain are not, so the old recipe renders under seed 777 with its old quantity. If the seed changed, the writer
effect re-runs and replaces the typed address with the old recipe's (`replaceState`). The requested id then lives
only in the notice, and copying or reloading loses it. If nothing reactive changed, the address keeps the unknown id
while the card shows another recipe. Either way the address and the screen disagree. A user takes this path with a
link made on a pack version they do not have selected. Today: yes.

The same writer depends on `rewriteInPlace`, a plain boolean that is cleared only when the effect happens to re-run
after `apply()`. That holds today only because `setUi`/`setChain` always build new objects. An optimisation that
skips a no-op patch would make the next pick replace the Back entry instead of pushing a new one.

**Target shape.** An unresolved request is runtime state, not a notice beside an unrelated selection:

```ts
// state/links.ts
export type Applied = { kind: 'ok' } | { kind: 'unavailable'; recipeId: string }
export function applyLink(app: AppState, d: Dataset, link: Link): Applied // all or nothing: nothing is applied on failure
// App.svelte
function apply(link: Link) { // writes the canonical address of the applied state at once
  // …
  const hash = buildHash(linkOf(/* … */))
  if (location.hash !== hash) history.replaceState(history.state, '', hash)
}
```

While a request is unavailable, the card is not rendered, the address keeps the request, the notice stays, and the
request is retried when the dataset changes (another pack version). The effect only ever pushes, and only when
`location.hash !== hash`, so `rewriteInPlace` goes. Cost: moderate (App, links, Calculator), no stored-format change.

**Tests.** Unit `links.test.ts`: an unknown id changes neither the seed, the page nor the chain. Browser flow
`address-and-history.test.ts`: from a recipe at `n=3`, open an unknown link; the address is kept, there is no card,
the notice shows; then Back returns to the recipe at `n=3`. Also "Back to an entry, pick another recipe, Back
returns to that entry".

### F4 (High): the pack version has no single owner

**Status.** Fixed in 0.10.1 (D2 (a), D5 (a)): `selectSource`, the pack is per tab, a failed switch keeps the
current one.

**Where.** `src/lib/state/app-state.svelte.ts:51-56` (`onStorage` spreads every field but `ui`, `sourceId`
included), `:204-209`; `src/lib/state/dataset.svelte.ts:17-35` (reads `app.sourceId` only inside `reload()`;
`status = 'loading'` and then `'error'` leaves the old dataset unused); `src/lib/components/PackSwitch.svelte:27-30`
(`setSourceId`, then `reload`); `src/App.svelte:114` (Calculator renders only when `status === 'ready'`).

**What.**
1. Tab A shows 0.13.21, and the user picks 0.13.19 in tab B. A adopts B's `sourceId` but keeps calculating 0.13.21,
   its menu shows 0.13.21, and A's next reload switches the pack unasked.
2. A pack switch unmounts the calculator while the file loads, so the search text and hit marks are lost even when
   it succeeds. If the load fails (offline, older file not cached), only the error and Retry show, although the old
   dataset is still in memory. The failing `sourceId` is already saved, so every later start fails the same way.
3. After a switch, the chain's `via` ids are kept unchecked and go into the address even if the new dataset lacks
   them (`linkOf` copies `chain.via`).

Today: yes (two versions are bundled).

**Target shape.** One operation owns the transition:

```ts
// dataset.svelte.ts
selectSource(id: string | undefined): Promise<void> // loads with the generation guard; on success swaps dataset and
                                                     // source, then saves the default; on failure keeps both
get switching(): boolean
get switchError(): DataLoadError | null
```

`status` stays `'ready'` during a switch. `PackSwitch` calls only `selectSource` and shows `switching` and
`switchError`. Whether another tab's choice is followed is owner decision D2 (pick: the active pack is per tab, the
saved default is shared and read at start). After a swap, `via` is filtered by `allowedVia` against the new dataset
(F7). Cost: about 40 lines.

**Tests.** Browser component `tests/browser/components/PackSwitch.test.ts` with `Setup.network` failing the second
version: the calculator stays, and the stored `sourceId` is unchanged. Browser module `app-state.test.ts`: a storage
event with another `sourceId` does not change this tab's active source (per D2).

### F5 (Medium): the dataset schema does not guarantee what consumers assume

**Status.** Fixed in 0.10.1. By the owner's choice D6 (b) counted inputs are counted in the chain, not forbidden.

**Where.** `src/lib/data/schema.ts:104-143` (superRefine checks families, metals and icon bounds only), `:25`
(`input.count` is positive and optional); `src/lib/data/source.ts:31-35`. Consumers: `chain-view.ts:106`
(`d.items[m.item]!.name`), `select.ts:39, 45-51` (`find` takes the first), `select.ts:79` and `core/chain.ts:2-8`
(`inputs: string[]`, the count is dropped), `select.ts:103` (`Map` keeps the last), and `ChainCard.svelte`, whose
steps are keyed by id.

**What.** `validateDataset` is the trust boundary for every `DataSource` (a user upload is planned), but passing it
does not mean the app can use the result:
- an input or output item missing from `items` passes, then throws while a card is built;
- duplicate goal ids across `recipes` and `welds` pass; `find` takes the first, `Map` the last, and steps are keyed
  by id;
- two goals of one family and metal pass; `selOf` reduces both to `family:<key>` and `resolveSelection` opens the
  first, so an exact recipe address can open its sibling;
- `input.count > 1` passes, but the producer graph counts one unit per run, so materials and variant prices are
  wrong.

The bundled 0.13.19 and 0.13.21 files satisfy every rule (checked: unique ids, one goal per family and metal, every
item present, no counted input). The generator supplies the guarantee, not the schema. Today: no.

**Target shape.** Add to `DatasetSchema.superRefine`, each issue with its path:
- goal ids unique across both arrays;
- metal and family keys unique;
- every input and output item present in `items`;
- at most one goal per (family, metal), and one goal in a family without metals;
- `input.count` narrowed to `z.literal(1).optional()` until counted inputs are implemented in `Producer.inputs` and
  the chain (a separate change).

`validateDataset(json: unknown): Dataset` keeps its signature, and `DataLoadError` messages should carry the issue
path. Cost: small.

**Tests.** Unit `tests/unit/data/schema.test.ts`: each rule rejects through `validateDataset` with kind `schema`.
`bundled-dataset.test.ts` keeps proving that the shipped files pass.

### F6 (Medium): the page and the selection are untyped strings decoded in many places

**Where.** `src/lib/state/storage.ts:17-23` (`group?: string`, `selected?: string`). Page decoding:
`SearchBox.svelte:67-69`, `RecipePicker.svelte:42, 64-65`, `MetalNav.svelte:23-24, 65, 78`,
`Calculator.svelte:44, 55`, `state/links.ts:59-62`, `data/select.ts:35-42`. Selection decoding with `slice(7)`:
`select.ts:38-45`, `links.ts:73`, `Calculator.svelte:56-66`. Encoding: `entries.ts:32, 71, 82, 188, 204`,
`select.ts:73`, `links.ts:40`. A metal page written as a recipe group: `select.ts:62-63` (`browsePlace` returns
`'armor'`/`'part'`), `SearchBox.svelte:141, 148`, `MetalNav.svelte:44`, `links.ts:28`. The alert rules:
`Calculator.svelte:50-70`. A UI message passed as a game name: `Calculator.svelte:76-77`.

**What.** "Which page is open" has three values (Favourites, Other, a metal page). They are stored in a free string
that also takes dataset group names, and every reader decodes it again. The readers already disagree:
`Calculator.svelte:55` excludes only `other`, while `SearchBox.svelte:68` excludes `other` and `fav`.

`resolveSelection(d, sel, metal, group?)` has two meanings, switched by the optional fourth argument. With it, it
answers "what the card shows on this page". Without it, it answers "what the address names". The page rule applies
only to `recipe:` selections, and a `family:` selection ignores it. So a copper axe stays on the card when the Other
page opens, while a metal recipe without a family shows the alert (D3).

`Calculator.missing` is a second copy of `resolveSelection`'s rules inside a route. The custom card's title is
`{ en: m.custom_title() }`, a UI string passed as `LocalizedName`, the type rule 2 keeps for game names.

**Why.** A new page kind (a "Recent" page) or a change to what Favourites means requires finding every decoder. The
alert half of "a metal page shows only its own items" is the one that will be missed. None of it is unit-tested
today.

**Target shape.** Storage keeps its strings (no migration). One decoder module, `src/lib/data/select.ts`:

```ts
export type Page = { kind: 'fav' } | { kind: 'other' } | { kind: 'metal'; metal: string | undefined }
export type Selection = { kind: 'family'; key: string } | { kind: 'recipe'; id: string } | { kind: 'custom' }
export function pageOf(d: Dataset, ui: UiState): Page
export function parseSelection(s: string | undefined): Selection | null
export function formatSelection(s: Selection): string // replaces selOf and every `family:${…}`
export function goalOfAddress(d: Dataset, ui: UiState): Goal | null // the user's choice (links, allowedVia)
export function goalOnPage(d: Dataset, ui: UiState): Goal | null // what the card shows on the open page
export type CardState =
  | { kind: 'goal'; goal: Goal }
  | { kind: 'custom'; id: string; rules: string[] }
  | { kind: 'elsewhere'; item: LocalizedName; madeIn?: Metal; browsed?: Metal } // the alert
  | { kind: 'none' }
export function cardState(d: Dataset, ui: UiState): CardState
```

`resolveSelection`'s `group` parameter goes. Components compare `pageOf(...)`, never `ui.group`. Writers set the page
through the intents of F7, which store `'tool'` for every metal page. `customView` takes no name, and the card asks
for `m.custom_title()` itself. Cost: about a day, mechanical changes in seven files.

**Tests.** Unit `tests/unit/data/select.test.ts`: `pageOf` for every stored shape (`tool`, `armor`, `part`, `fav`,
`other`, missing); a `parseSelection`/`formatSelection` round trip; `cardState` for a family item and for a recipe
without a family, on a metal page, on Other and on Favourites. The browser flow `metal-pages.test.ts` stays the
end-to-end check.

### F7 (Medium): the chain options are not tied to their goal, and "open this goal" has no owner

**Where.** `src/lib/state/app-state.svelte.ts:16-19, 111-117` (`ChainState`), `:194-200` (the reset when `selected`
or `custom.id` changes); `src/App.svelte:45, 50, 62-72` (`previousGoal`, a `setChain` inside the address writer);
`src/lib/state/links.ts:42-44`; `src/routes/Calculator.svelte:33-48` (`choose`; `openRecipe` assigns
`location.hash`); `SearchBox.svelte:140-149` and `RecipePicker.svelte:146-148` (one pick is two `setUi` calls, so two
saves); `MetalNav.svelte:44, 48, 67`.

**What.** `chain = {quantity, via}` belongs to a goal but is stored without it. So three places reset it, with two
definitions of "the goal changed": the selection string changed, or the resolved id changed. The consequences:
- on a metal switch, the card first computes the new goal with the old quantity and `via`; then the effect resets
  the chain and the card computes again (a state write inside the address writer);
- a custom recipe whose rules change under the same id keeps its quantity while the card remounts;
- "open a material with its count" cannot be "set the goal and the quantity", because the setter wipes the
  quantity. So `Calculator.openRecipe` writes `location.hash` itself. That is a second address writer, and it
  silently drops `at=<metal>` and `at=other`;
- every caller builds a raw `Partial<UiState>` by hand (which `group` goes with which `metal`, when `selected` is
  cleared, whether Favourites is kept), and `applyLink` builds the same patches again.

Today: the visible part is the dropped page on a material tap and a stale card for one flush. The real cost comes
with the next change.

**Target shape.**

```ts
// app-state.svelte.ts
interface ChainState { goalId: string | null; quantity: number; via: string[] }
chainFor(goalId: string | null): { quantity: number; via: string[] } // the default when goalId differs: no reset
// src/lib/state/navigation.ts: the only builders of ui patches; one setUi (one save) per intent
openGoal(app, d, goal: Goal, opts?: { page?: Page; quantity?: number; via?: string[] }): void
openPage(app, page: Page): void // Favourites, Other, a metal page (stored as 'tool')
openCustom(app, custom: { id: string; rules: string[] }, opts?: { quantity?: number }): void
```

`applyLink`, SearchBox, RecipePicker, MetalNav and Calculator call the intents. The reset in `setUi`,
`previousGoal` and the `setChain` in App's effect go, and Calculator stops writing `location.hash`. `chainFor`
checks `via` with `allowedVia` against the loaded dataset, which also closes F4.3. The key of a custom recipe is
`custom:<id>|<rules>`. Cost: about a day, plus the address and chain flows.

**Tests.** Unit `tests/unit/state/links.test.ts` (or a new `navigation.test.ts`): each intent's `ui` and `linkOf`.
Browser flow `chain-card.test.ts`: switching the metal of the same family resets the quantity; opening a material
carries its count and keeps the page; Back restores the quantity.

### F8 (Medium): ChainCard computes domain results the data layer should give it

**Where.** `src/lib/components/ChainCard.svelte:2-11` (imports `core/target`, `core/rules`, `core/solver` and
`goalsOf`), `:47-51` (`canFavourite` by scanning `goalsOf`), `:66-88` (`solved`: `computeTarget` + `solve` per
forging), `:117-137` (`goalOptions` re-filters `goalsOf` against the `siblings` prop, and `goalVariant` runs a whole
`chainView` per sibling from the template). Compare `src/lib/data/chain-view.ts:85-95`, where intermediate variants
get their price in the data layer. Lookups by linear scan: `Calculator.svelte:124, 128`, `links.ts:31`,
`chain-view.ts:129, 132` (inside a `filter`), `select.ts:39`.

**What.** The card (466 lines) holds the solver integration and the goal-sibling pricing, neither of which depends on
the DOM. Goal siblings are priced by `quantity` without `via`; intermediate variants are priced by `made - spare`
with the current `via`. Both kinds of buttons look the same, but the two rules live in two layers. The card takes
`siblings` as a prop and also rebuilds the goal list from context, so it has two sources for one list. Every stepper
tap solves every forging again, although a plan depends only on (seed, recipe id, rules, hit order).

**Target shape.** In `src/lib/data/chain-view.ts` (pure):

```ts
export interface GoalVariant {
  id: string
  inputs: LocalizedName[]
  name: LocalizedName
  forgings: number
  perRun: number
  current: boolean
}
// ChainView gains: variants: GoalVariant[]; custom: boolean; goalName; metalName; tier
export function solveChain(view: ChainView, seed: bigint, order: HitOrder): Record<string, Solved>
// select.ts, cached per dataset like graphOf:
export function goalById(d: Dataset): ReadonlyMap<string, Goal>
```

`variants` uses `chainTo(...).forgings`, not a nested `chainView`. The card renders `view.variants`, calls
`solveChain` in one `$derived` keyed on the forging steps (not on the quantity), and imports nothing from `core/` or
`goalsOf`. `canFavourite` is `!view.custom`. Cost: half a day.

**Tests.** Unit `tests/unit/data/chain-view.test.ts`: the `variants` prices, and `solveChain` against a fixture in
`tests/fixtures/targets/`. Unit `select.test.ts`: `goalById`. The card's browser tests then check only rendering.

### F9 (Medium): the dataset caches disagree on whether a dataset can change

**Where.** `src/lib/data/select.ts:5-13` (`goalsOf` revalidates by array length, "rebuilt if a test adds goals"),
`:85-94` (`graphOf`: "immutable once loaded"), `src/lib/data/entries.ts:114-121` (`metalAliases`, no
revalidation). Tests that mutate a dataset after use: `tests/unit/data/select.test.ts`,
`tests/unit/data/entries.test.ts`.

**What.** Production code carries a heuristic for tests, and it is wrong even for them: replacing `d.recipes[0]`
keeps the length. The three caches can disagree inside one `chainView` call. More caches are coming (F8's
`goalById`, the search index), and they need one rule, not three.

**Target shape.** `validateDataset` returns a deep-frozen dataset, `goalsOf` drops the length check, and tests build
their datasets fully with `tests/fixtures/dataset-builder.ts` before the first call. A late `push` then throws at
once. Cost: a few hours, mostly in tests.

**Tests.** Unit `schema.test.ts`: "a loaded dataset is frozen". Once the heuristic is gone, the mutating tests fail
loudly, and that is the regression check.

### F10 (Low): search normalisation is implemented twice

`src/lib/core/search.ts:9-13` (`norm` and `words`, private); `src/lib/data/entries.ts:124-128` (a copy for metal
aliases); `entries.ts:338` (`relaxedSearch` splits on whitespace), `:375, 378` (`metalMatches` does the same). A
query like "кирка,медь" is one word to the relaxation and two to the scorer. This is Low, not Medium as first
reported, because it shows only when relaxation runs. Export `normalize` and `words` from `core/search.ts` and use
them in all four places. Test: a punctuated query in `tests/unit/data/search-quality.test.ts`; the `search-eval`
ranks guard the rest.

### F11 (Low): view preferences follow two patterns, and one goes stale

`src/lib/state/view.svelte.ts` is reactive and shared, while `MetalNav.svelte:21, 30-33` and
`RecipePicker.svelte:41, 178-181` each keep `$state(pref.get())`. MetalNav is mounted twice (the sidebar at
`Calculator.svelte:111`, the drawer at `RecipePicker.svelte:189`). Toggling Main/All in the drawer leaves the sidebar
on the old value until it remounts, which shows after widening the window. Today: yes. Every pref a component renders
goes through `ViewState` (`metalsMain` and `favGrouped` as boolean settings), and components do not import
`prefs.ts` for shown prefs. Test: a browser flow where toggling Main in the drawer updates the sidebar list.

### F12 (Low): small rules are spelled out where they are used

- `isWeld(g) ? g.inputs : [g.input]` at `chain-view.ts:40, 81`, `entries.ts:52, 177`, `select.ts:79` and
  `RecipePicker.svelte:78` → `goalInputs(g)` in `schema.ts`.
- quantity 1…999 at `share.ts:82`, `app-state.svelte.ts:114`, `ChainCard.svelte:113` and `Calculator.svelte:43` →
  `MAX_QUANTITY` and `clampQuantity(n)` in `share.ts`.
- `dataset.anvils?.[String(tier)]` at `StepDetails.svelte:16-18`, `WeldStep.svelte:11-13` and
  `RecipePicker.svelte:155` → `anvil` in `StepView` and `anvilOf(d, tier)`; StepDetails and WeldStep then stop
  reading `datasetState`.
- "the metal unless the title names it" at `SearchBox.svelte:94-100` and `ChainCard.svelte:139-143` → `metalNote()`.
- the seed form at `Welcome.svelte:10-23` and `MenuDrawer.svelte:20-66` (only the menu checks for duplicates, and
  not through `addSeed`'s own `duplicateOf`) → one `SeedForm.svelte`; the seed-by-value lookups at
  `app-state.svelte.ts:71, 82, 149` and `MenuDrawer.svelte:45` → `appState.seedByValue(v)`.

Test: a unit test for `clampQuantity`; one component test for `SeedForm` replaces two.

### F13 (Low): the locale list lives in four places, and the documented one is dead

`LOCALES` (`schema.ts:7`) has no importer. `LocaleSwitch.svelte:9-12` keeps its own list, and `currentLocale()`
(`i18n/locale.ts:5`) casts `getLocale() as Locale`. Yet AGENTS.md "Add a UI language" says to extend `LOCALES`.
`currentLocale()` should check against `LOCALES`, and LocaleSwitch should build its options from it with a
`Record<Locale, () => string>`. Test: a unit test that `currentLocale` returns a member of `LOCALES`.

### F14 (Low): `seedLabel` is UI text inside `state/`

`src/lib/state/seed-label.ts:3` is the only file in `state/` that imports Paraglide messages. Move it to
`src/lib/i18n/labels.ts`.

### F15 (Low): the router and the wake lock are module singletons

`src/lib/router.svelte.ts:8-9, 24-36` holds a module `$state`, adds a `hashchange` listener at import and fires a
synthetic `hashchange` from `navigate`. `App.svelte:87-98` adds a second listener, and the order of the two is not
specified. `src/lib/wake-lock.ts:6-9, 37-46` is page-global too. When the router next changes, fold the route into
`Stores` (`createRouter()`) with one listener in App, and document that the wake lock is page-global and expects one
ChainCard.

### F16 (Low): hit marks are reset by an effect

At `ChainCard.svelte:53-59`, `done` is reset in an `$effect` on `progressKey` and `hitOrder`. So one render pairs the
new plans with the old marks, and `active` (the wake lock) can flip within the flush. Use a writable `$derived` keyed
on the same inputs and update it by reassignment. Covered by `tests/browser/flows/hit-progress.test.ts`.

### F17 (Low): leftovers and stale comments

- `core/search.ts:91-93`: `ruStem` is exported and unused.
- `core/rules.ts:20`: `stepIsType` is exported but used only in its own file.
- `core/search.ts:394`: the comment on `isPrefixOfName` describes `isNameOf`.
- `data/select.ts:71-72`: two doc comments, the first one stale.
- `data/entries.ts:389-396`: `found.length ? null : …` always takes the second branch, and `named(other)` and
  `suffix(other)` each run twice.
- `source.ts:6-7`: nothing reads `DataSource.kind` or `label`; say that they are kept for user sources.

`npm run check` and lint are the gate.

### Dropped or folded

- "Calculator treats Favourites as a metal page for the alert" (structure review): on Favourites a `recipe:` goal
  always resolves, so the alert never shows for it, and the family case uses the metal by design. Folded into F6 as
  an example of decoders disagreeing, not kept as a separate bug.
- "ChainCard solves on every tap" (state review S9) is folded into F8: the fix is the same `$derived`.
- No claim was refuted outright; every cited line matched the code at `fb14aa8`.

## 3. Recommended order of work

Each step ships on its own with its tests, in this order:

1. **F2**: the custom marker wins in `applyLink` (an hour; after D1).
2. **F1**: `commit()` and `mergeIncoming`, `readState`/`recoverAtStart`, the `pageshow` re-read (half a day).
3. **F5**: the schema guarantees, with the narrowed `input.count` (two hours).
4. **F9**: frozen datasets and fully built test datasets (a few hours; needed before any new cache).
5. **F6**: `Page`, `Selection`, `goalOfAddress`/`goalOnPage`, `cardState` (a day; after D3).
6. **F7**: the goal-keyed chain and the `navigation.ts` intents; Calculator stops writing the address (a day).
7. **F3**: an all-or-nothing `applyLink`, the unavailable state, `apply()` writing the canonical address, no
   `rewriteInPlace` (half a day; easier after F7).
8. **F4**: `selectSource` and the switch states (half a day; after D2).
9. **F8**: `variants`, `solveChain`, `goalById` (half a day).
10. The Lows in any order, each with the change that next touches its file: F11, F12, F13, F14, F16, F10, F17, F15.

## 4. Decisions for the owner

- **D1. A custom recipe whose id the dataset knows.** (a) Keep it custom: the explicit marker wins and survives
  reloads. (b) Refuse it in the form with a message that the recipe is in the list, and open the bundled one.
  (c) Keep today's behaviour. **Pick (a):** it is the smaller change, links already made keep their meaning, and a
  player who types rules on purpose (another modpack's rules for the same id) gets what they typed.
- **D2. Does another tab's pack switch follow into this tab?** (a) No: the active pack is per tab, and the saved
  default is shared and read at start. (b) Yes: switch live, with the hit marks cleared and a notice.
  **Pick (a):** it matches "a pick in another tab never swaps this card mid-hammering".
- **D3. A family item when the Other page (or a metal without it) opens.** Today a family item stays on the card on
  the Other page, while a recipe without a family shows "made from". (a) Treat both alike: on Other, a family item
  shows the alert too. (b) Keep the asymmetry and write it down. (c) On Other, show nothing but the Other list.
  **Pick (a):** one rule, "a page shows only its own items; otherwise an alert says where the item is made", which
  is what AGENTS.md already promises.
- **D4. An unknown recipe link.** (a) Keep the typed address, show the notice and no card until the user picks
  something, and retry on a pack switch. (b) Fall back to the page the link names and drop the id from the address.
  **Pick (a):** the address stays the state, and switching to the pack version that has the recipe opens it.
- **D5. A failed pack switch.** (a) Stay on the current version with an error next to the pack menu, and do not save
  the choice. (b) Save the choice and show the error screen (today). **Pick (a).**
- **D6. Counted forging inputs.** (a) Forbid `count > 1` in the schema now (no data has it). (b) Implement counts in
  the chain now. **Pick (a)** until a pack needs them.
