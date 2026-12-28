# Target architecture and migration plan

Date: 2026-12-29. Base commit: `5623633` (after 0.10.1; F1–F5 of the review are fixed). Line numbers refer to
that commit. Inputs: `docs/superpowers/specs/2026-12-28-architecture-review.md` (F1–F17, decisions D1–D6),
`docs/superpowers/specs/2026-12-29-target-architecture/inventory.md` (M1–M28) and `docs/superpowers/specs/2026-12-29-target-architecture/enforcement.md` (the proven guard
stack). This spec supersedes the target shapes of F6–F17 where it differs from them, and says so.

Rulings that are fixed and not reopened here: components and routes import nothing but types from `src/lib/core`;
D1 (b), D2 (a), D3 (a), D4 (a), D5 (a), D6 (b) stand; no `StoredState` format change; user-visible behaviour stays
unless a finding is a bug (every intended change is listed in 5.12); per-test caps (2/10/30 s) are never raised.

**Out of scope (owner, 2026-12-28).** Three findings of the earlier branch review
(`docs/superpowers/specs/2026-12-29-target-architecture/final-review-a1a6.md`, its own M3, M4, M7, unrelated to the inventory ids used here) are
dropped and not planned: (a) a counted input's ×N is not shown in search and picker rows and in variant labels;
(b) a running tab overwrites an unreadable stored document without a backup; (c) every mutation rebuilds the open
card's view (time only). Inventory M3 and M7 are migrated like every other misplacement.

The baseline numbers in this spec were measured: the config of Appendix A (verbatim) was run with ESLint 10.17 and
the repository's base config over a copy of `src/` at `5623633` in
`docs/superpowers/specs/2026-12-29-target-architecture/` (`eslint.arch.reference.js.txt`, `eslint.config.reference.js.txt`; the guard
cases in `probe-final.mjs`). It gives 128 findings, all known (table in 5.1).

---

## 1. Principles

1. **Layers and direction.** `core` (pure domain: formulas, solver, chain planner, search scoring) ← `data`
   (the dataset adapted to the domain: indexes, decoders, card and chain views). Two siblings build on `data` and
   never import each other: `data/view` (the functions a component may call with its own inputs: locale, query, a
   toggle) and `state` (runtime and stored state, the navigation intents). `components` and `routes` (render
   views, call intents) use both; `App` (the shell) sits on top. `share` (the
   address format) sits beside `data`, used only by `state` and `App`. `i18n` turns domain values into UI text.
   Platform modules (`github`, `wake-lock`, …) wrap one browser API each; `prefs` and `theme` are their own layer,
   whose values only `state` (ViewState) and `main` may use. An arrow only points
   down; every allowed edge is in the table of 2.10, and the same table drives the lint rule and the graph test.
2. **Where state lives.** The stored document (`StoredState`, shared by tabs) lives in `AppState`. Tab-only
   navigation (the open page and selection as decoded values, the chain options, the unavailable request) lives in
   `Nav`. The loaded dataset lives in `DatasetState`, frozen. Shown preferences (the theme and the recent list included) live in `ViewState`. Hit marks and
   purely visual flags (an open drawer, an edited field) live in the component that shows them. Nothing else holds
   state; module-level state is only a value-keyed memo or a `WeakMap` keyed by a frozen dataset.
3. **One writer per thing.** `App.svelte` is the only writer of the calculator's address; the router (in `state/`)
   writes only the welcome entry. `Nav.commit` is the only writer of the stored page and selection and of the chain
   options; components call its named wrappers. `links.ts` is the only code that turns an address into intents and
   back.
4. **Views flow down, intents flow up.** A number or a list a component shows (cost, count, price, target, plan,
   rule verdict, the picker's groups, the search rows, the metal list) is a field of a view built by a pure,
   unit-tested function in `data/` or `data/view/`. Components pass user actions up as intents (`nav.openGoal(...)`)
   or callbacks to the route; they never decode the stored strings and never compute a domain result.
5. **Machines guard, documents explain.** Every boundary has a primary guard that fails `npm run verify` (lint,
   type, graph test, schema, unit test), and each guard has a test that proves it still fires. The skill and
   AGENTS.md say why and where things go and name the guard; they never guard alone.

## 2. Target layers

### 2.1 `src/lib/core/` (pure domain)

**Does:** target formula (`target.ts`, `xoroshiro.ts`, `md5.ts`), steps and `WORK_LIMIT` (`steps.ts`), rules
(`rules.ts`), solver (`solver.ts`), chain planner (`chain.ts`), seed parsing (`seed.ts`), recipe-id check
(`ids.ts`), version compare (`semver.ts`), search scoring and tokenising (`search.ts`).

**Never:** imports anything outside `core/`; uses host globals (`document`, `window`, `localStorage`, `fetch`);
knows dataset names, Svelte or UI text.

**Changes:**

| Module      | Change                                                                                                                                                                                          | Phase |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `search.ts` | export `normalize(s: string): string` and `words(s: string): string[]` (today the private `norm`/`words`, :9-13), the one tokeniser; drop the unused `ruStem` (:91-93); fix the comment at :394 | P1    |
| `rules.ts`  | `stepIsType` (:20) loses `export`                                                                                                                                                               | P1    |
| `chain.ts`  | `export const MAX_QUANTITY = 999`; `export function clampQuantity(n: number): number` (integer in 1…MAX_QUANTITY, else 1, the rule of `app-state.svelte.ts:146`)                                | P4    |

### 2.2 `src/lib/data/` (the dataset adapted to the domain; called by `state/` and by `data/view/`)

**Does:** the `DataSource` contract and the bundled source, validation and freezing, indexes over a frozen dataset,
page and selection decoding, the card's state and view.

**Never:** imports `state/`, `share`, `paraglide`, Svelte, or `data/view/`; builds UI text; mutates a dataset;
revalidates a cache.

| Module                                                  | Public surface (target)                                                                                                                                                                                                                                                                        | Phase                             |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `schema.ts`                                             | Zod schema and types as today; `LOCALES` gains importers; `goalInputs(g: Goal): readonly GoalInput[]` (replaces `isWeld(g) ? g.inputs : [g.input]` at six places, F12); the name helpers `nameIn`, `altName`, `withAlt` stay defined here                                                      | P1 (`LOCALES`), P2 (`goalInputs`) |
| `source.ts`                                             | `validateDataset(json: unknown): Dataset` returns a **deep-frozen** dataset (F9); `DataSource.kind`/`label` documented as kept for user sources (F17)                                                                                                                                          | P2, P1                            |
| `registry.ts`                                           | `BUNDLED_PACK_VERSIONS`, `listSources()`; new `savedSourceId(sources: readonly DataSource[], id: string): string \| undefined` (undefined for the newest: "a new version is followed by itself", today duplicated at `dataset.svelte.ts:31,45`, M10)                                           | P8                                |
| `goals.ts` (new; the indexes, moved out of `select.ts`) | `goalsOf(d): readonly Goal[]` (no length heuristic), `goalById(d): ReadonlyMap<string, Goal>`, `familyByKey(d)`, `metalByKey(d): ReadonlyMap<string, Metal>`, `graphOf(d)`, `producerOfGoal(g)`, `siblingsOf(d, g)`, `favouriteGoals(d, ids)`; every cache a `WeakMap<Dataset, …>` filled once | P2                                |
| `select.ts` (decoders and the card state)               | types and functions of 2.2.1                                                                                                                                                                                                                                                                   | P3                                |
| `chain-view.ts`                                         | `StepView`, `ChainView`, `CardView`, `GoalVariant`, `chainView`, `cardView`, `allowedVia`, `chooseVia`, `inputLabels`, `plateFromDoubleIngot` (2.2.2); `customView` and `Solved` go                                                                                                            | P4                                |
| `entries.ts`                                            | picker and search entries and ranking (`Entry`, `groupEntries`, `makingGoals`, `searchEntries`, `searchResults`, `relaxedSearch`, `metalMatches`, `favouriteEntries`, `favouriteResults`); uses `core/search` `normalize`/`words` and `LOCALES`                                                | P1                                |

#### 2.2.1 Page, selection and card state (`data/select.ts`, P3)

Storage keeps its strings (`UiState` in `state/storage.ts:17-23` is unchanged). `data/` may not import `state/`,
so the decoders take a structural type that `UiState` satisfies (checked where `Nav` passes `app.ui`):

```ts
/** The stored place, as state/storage.ts keeps it (UiState satisfies it). */
export interface StoredPlace {
  group?: string // 'fav' | 'other' | anything else = a metal page (old builds wrote 'tool', 'armor', 'part')
  metal?: string
  selected?: string // 'family:<key>' | 'recipe:<id>' | 'custom'
  custom?: { id: string; rules: string[] } // also the custom form's draft while another item is selected
}
/** Which page is open, with the browsed metal (kept while Favourites or Other is open). */
export interface Page {
  kind: 'fav' | 'other' | 'metal'
  metal: string | undefined // browseMetal(d, stored.metal): the stored one when it has recipes, else the first
}
/** A page an intent asks for. */
export type PageRequest = { kind: 'fav' } | { kind: 'other' } | { kind: 'metal'; metal: string }
export type Selection =
  | { kind: 'family'; key: string }
  | { kind: 'recipe'; id: string }
  | { kind: 'custom'; id: string; rules: readonly string[] }

export function pageOf(d: Dataset, stored: StoredPlace): Page
export function parseSelection(stored: StoredPlace): Selection | null // 'custom' without `custom` → null
export function selectionOf(g: Goal): Selection // its family when it has one, else the recipe (was selOf)
export function selKey(s: Selection): string // 'family:<key>' | 'recipe:<id>' | 'custom': Entry.sel and the
//                                              search-eval rank files keep this string format
export function homePage(g: Goal): PageRequest // a metal goal's metal page, else Other (was browsePlace)
/** The only encoder: the patch that stores a page and a selection. A metal page is stored as group 'tool';
 * 'keep' leaves the field alone; a non-custom selection never clears the custom draft. When the selection comes
 * from `goal` and the goal has a metal, the patch stores `metal: goal.metal` on Favourites, Other, or when the
 * page is kept. An explicit metal page keeps its own metal. A favourite of another metal still opens that
 * metal's item and stays on Favourites (RecipePicker.svelte:146 and links.ts:39; coordinator call C3). */
export function placePatch(
  page: PageRequest | 'keep',
  sel: Selection | null | 'keep',
  goal?: Goal,
): Partial<StoredPlace>

/** What the address names, regardless of the page (links.ts, allowedVia): resolveSelection without `group`. */
export function goalOfAddress(d: Dataset, page: Page, sel: Selection | null): Goal | null
export type CardState =
  | { kind: 'goal'; goal: Goal }
  | { kind: 'custom'; id: string; rules: readonly string[] }
  | { kind: 'made-from'; item: LocalizedName; metal: Metal } // a recipe of another metal, or a metal item on Other
  | { kind: 'not-in'; item: LocalizedName; metal: Metal } // the browsed metal does not make it
  | { kind: 'none' }
/** What the card area shows on the open page: today's resolveSelection(…, group) + elsewhere(), one function. */
export function cardState(d: Dataset, page: Page, sel: Selection | null): CardState
/** The identity of what the card plans: goal id, `custom:<id>|<rules>`, or null. */
export function goalKey(c: CardState): string | null
```

`resolveSelection`, `elsewhere` and `Elsewhere` go in P3. `selOf` and `browsePlace` stay until P5, because the
writers keep calling `appState.setUi` until then; P5 removes them with their last callers. `entries.ts` builds
`Entry.sel` with `selKey(selectionOf(g))` / `selKey({ kind: 'family', key })` from P3 (I11: no second encoder; the
template-literal selector of `arch/decode-in-select` rejects `` `recipe:${…}` `` outside `select.ts`). `browseMetal`, `browseMetals`,
`mainMetals`, `groupMetals` stay (they are used by the views). Rules kept exactly: a family on Other shows the alert
(D3 (a), already `select.ts:48`); Favourites shows any recipe; a metal page shows only its own items.

#### 2.2.2 The card view (`data/chain-view.ts`, P4)

```ts
export interface StepView {
  kind: 'forge' | 'weld'
  id: string
  rules: string[]
  /** null: the custom recipe, which the card titles m.custom_title() (rule 2: UI text is not a game name) */
  name: LocalizedName | null
  icon?: number
  times: number
  made: number
  spare: number
  inputs: { name: LocalizedName; icon?: number; count: number }[]
  options: { id: string; via: LocalizedName[]; forgings: number; perRun: number }[]
  tier?: number
  /** the anvil the step needs, from dataset.anvils (F12; StepDetails and WeldStep stop reading the store) */
  anvil?: { name: LocalizedName; icon?: number }
  isGoal: boolean
  plateHint: boolean
}
export interface ChainView {
  steps: StepView[]
  materials: Material[]
  welds: number
  forgings: number
  flux: number
}
// Material: today's ChainView.materials element ({ item, producerGoalId?, name, icon?, count }), named
export interface GoalVariant {
  id: string
  name: LocalizedName
  inputs: LocalizedName[]
  /** chainTo(...).forgings at the card's quantity, without via (today's rule, ChainCard.svelte:131-140) */
  forgings: number
  perRun: number
  current: boolean
}
export interface CardView {
  key: string // goalKey(card)
  custom: boolean // no favourite star, no variants, no materials
  goalId: string
  title: LocalizedName | null // the output name; null for custom (the card says m.custom_title())
  icon?: number
  metal?: LocalizedName
  tier?: number
  chain: ChainView
  variants: GoalVariant[] // the goal and its siblings; [] when it has none
  variantsByInput: boolean // all variants make the same-named item: label them by input (ChainCard.svelte:128-130)
}
export function cardView(
  d: Dataset,
  card: Extract<CardState, { kind: 'goal' | 'custom' }>,
  opts: { quantity: number; via: readonly string[] },
): CardView
```

`cardView` replaces the `card` object of `Calculator.svelte:60-77`, `customView` and ChainCard's
`goalOptions`/`goalVariant`/`canFavourite`. Lookups go through `goalById` and `metalByKey` (F8).

### 2.3 `src/lib/data/view/` (what components may call)

A component may call only these data functions (and must otherwise use `Nav`). Each takes the dataset or a view
plus inputs that live in the component (locale, query text, a toggle, the search panel's `recent` ids). New
folder, its own layer (`view`) in the lint table; its exported names are snapshot-tested (4.1, G15).

| Module      | Exports                                                                                                                                                                                                                                          | Replaces                                                                                                       | Phase  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------ |
| `names.ts`  | re-exports `nameIn`, `altName`, `withAlt`, `isWeld`, `GROUPS`, `LOCALES` from `schema.ts`; `metalNote(title: LocalizedName, metal: LocalizedName \| undefined, locale: Locale): string \| undefined` ("the metal unless the title names it", P4) | value imports of `schema.ts` in 8 components; `SearchBox.svelte:94-100`, `ChainCard.svelte:142-146`            | P1, P4 |
| `card.ts`   | `ForgingPlan`, `planChain`, `WORK_LIMIT` and `MAX_QUANTITY` (re-exports)                                                                                                                                                                         | `ChainCard.svelte:69-90`, core imports of ForgeStep, StepDetails, PlanChips, RuleList, AnvilRuler, both rulers | P4     |
| `picker.ts` | `PickerView`, `pickerView`                                                                                                                                                                                                                       | `RecipePicker.svelte:41-133` (M1)                                                                              | P7     |
| `search.ts` | `searchIndex`, `SearchView`, `SearchRow`, `searchView`                                                                                                                                                                                           | `SearchBox.svelte:51-100` (M2)                                                                                 | P7     |
| `metals.ts` | `MetalNavView`, `metalNavView`                                                                                                                                                                                                                   | `MetalNav.svelte:22-35, 74` (M6)                                                                               | P7     |
| `custom.ts` | `RULE_CHOICES`, `RuleSlot`, `slotsOf`, `CustomCheck`, `checkCustom`                                                                                                                                                                              | `CustomRecipe.svelte:3-4, 20-43`                                                                               | P8     |
| `pack.ts`   | `PackNote`, `packNote`                                                                                                                                                                                                                           | `PackSwitch.svelte:8, 24-25`                                                                                   | P8     |

```ts
// card.ts
export interface ForgingPlan {
  target: number
  hits: StepId[] | null // null: no order of hits meets the rules
  groups: { step: StepId; value: number; icon?: number; start: number; n: number }[] // repeats collapsed (PlanChips)
  workAfter: number[] // workAfter[k] = the work after the first k hits (simulate), workAfter[0] = 0
  legend: { step: StepId; value: number; icon?: number }[] // distinct hits in plan order (StepDetails)
  rules: { type: RuleType; order: RuleOrder; met: boolean }[] // met by the plan's last three hits (RuleList)
  text: string // formatPlan, for the clipboard
}
/** Every forging of the chain, solved for the seed and the hit order. Memoised per (seed, recipe id, rules,
 * order) in a bounded Map (cleared above 512 entries), so a quantity tap solves nothing again (F8). */
export function planChain(
  d: Dataset,
  chain: ChainView,
  seed: bigint,
  order: HitOrder,
): Record<string, ForgingPlan>
// step icons come from d.steps (M7); the memo key stays (seed, id, rules, order) plus the dataset (a WeakMap level)

// picker.ts
export interface PickerEntry extends Entry {
  pressed: boolean
} // RecipePicker.svelte:144
export interface PickerView {
  heading: { kind: 'fav' } | { kind: 'other' } | { kind: 'metal'; metal: Metal } // the component labels it
  favourites: PickerEntry[] // filtered for the page (:43-47)
  favouriteGroups: { key: string; metal?: Metal; items: PickerEntry[] }[] // by metal, then metal-less (:48-63)
  making: PickerEntry[] // "Making the metal", titled by output (:103-114)
  inputGroups: {
    key: string
    label: string
    icon?: number
    cats: { group: Group | null; items: PickerEntry[] }[]
  }[]
}
export function pickerView(
  d: Dataset,
  page: Page,
  sel: Selection | null,
  favourites: readonly string[],
  locale: Locale,
): PickerView

// search.ts
export function searchIndex(d: Dataset, locale: Locale): readonly SearchEntry[] // WeakMap<Dataset, per locale>
export interface SearchRow {
  result: SearchResult
  goal: Goal
  title: string
  alt?: string
  from: { kind: 'weld'; a: string; b: string } | { kind: 'input'; input: string }
  metals: number // the entry's metal count (SearchBox.svelte:266)
  metalNote?: string
  favourite: boolean
}
export interface SearchView {
  metals: Metal[] // metal page rows (metalMatches), only while typing
  rows: SearchRow[] // exact, else relaxed; on an empty field Favourites then recent
  without?: string // the word relaxation dropped
  recentFrom: number | null // index of the first recent row (the "Recent" heading), empty field only
}
/** The browsed metal that search prefers is `page.kind === 'metal' ? page.metal : undefined`: none on Favourites
 * and none on Other, exactly today's SearchBox.svelte:67-69 (coordinator call: no behaviour change). */
export function searchView(
  index: readonly SearchEntry[],
  d: Dataset,
  query: string,
  ctx: { page: Page; favourites: readonly string[]; recent: readonly string[]; locale: Locale },
): SearchView

// metals.ts
export interface MetalNavView {
  showSwitch: boolean // the pack marks main metals
  metals: { metal: Metal; current: boolean }[] // Main keeps the open metal listed (MetalNav.svelte:27-29)
  favourites: { count: number; current: boolean }
  other: { count: number; current: boolean }
}
export function metalNavView(
  d: Dataset,
  page: Page,
  mainOnly: boolean,
  favourites: readonly string[],
): MetalNavView

// custom.ts
export const RULE_CHOICES: { types: readonly RuleType[]; orders: readonly RuleOrder[] }
export interface RuleSlot {
  type: RuleType | ''
  order: RuleOrder
}
export function slotsOf(rules: readonly string[]): RuleSlot[] // three slots, through parseRule
export type CustomCheck =
  | { kind: 'ok'; custom: { id: string; rules: string[] } }
  | { kind: 'invalid' }
  | { kind: 'known'; goalId: string } // D1 (b): refuse a known id, offer to open it
export function checkCustom(d: Dataset, id: string, slots: readonly RuleSlot[]): CustomCheck

// pack.ts
export type PackNote = 'latest' | 'newer' | 'unknown'
export function packNote(newest: string | undefined, upstream: string | null): PackNote
```

**Never:** holds state other than the memo and `WeakMap` caches above; re-exports a `data/` internal or a core
function other than `WORK_LIMIT` and `MAX_QUANTITY` (the export snapshot shows any new one).

### 2.4 `src/lib/state/`

**Does:** the stored document and tab sync (`storage.ts`, `app-state.svelte.ts`), the dataset load
(`dataset.svelte.ts`), the navigation (`nav.svelte.ts`, `links.ts`), view settings (`view.svelte.ts`), the route
(`router.svelte.ts`, P6), modal presence (`modal.svelte.ts`, P9), context (`stores.svelte.ts`).

**Never:** imports `paraglide`, components or `data/view/`; builds UI text; touches `location`/`history` (except
`router.svelte.ts` for the welcome entry).

```ts
// stores.svelte.ts
export interface Stores {
  appState: AppState
  datasetState: DatasetState
  view: ViewState
  nav: Nav // P3
  router: Router // P6
  modal: ModalState // P9
}

// app-state.svelte.ts (target public surface)
interface AppState {
  dispose(): void
  readonly seeds: readonly SeedEntry[]
  readonly activeSeed: SeedEntry | null
  readonly activeSeedValue: bigint | null
  readonly seed: CurrentSeed | null
  addSeed(input: string, name?: string): AddSeedResult
  checkSeed(input: string): SeedCheck // P8: { kind: 'invalid' } | { kind: 'new' } | { kind: 'duplicate'; of: SeedEntry }
  seedByValue(value: bigint): SeedEntry | null // P8: replaces the scans at :93, :105, :182 and MenuDrawer :43-46
  renameSeed(id: string, name: string): void
  deleteSeed(id: string): void
  setActiveSeed(id: string): void
  openSeed(input: string): void
  saveLinkSeed(): void
  readonly favourites: readonly string[]
  isFavourite(id: string): boolean
  toggleFavourite(id: string): void
  /** the stored place: read by nav.svelte.ts and links.ts only (arch/no-raw-ui) */
  readonly ui: UiState
  /** nav.svelte.ts only (arch/state-writers); no chain logic any more */
  setUi(patch: Partial<UiState>): void
  readonly sourceId: string | undefined
  setSourceId(id: string | undefined): void
  readonly persistent: boolean
  readonly newerVersion: boolean
}
// removed: unavailable (get/set), chain, setChain, the chain reset inside setUi (:233-238)  → Nav (P5)

// nav.svelte.ts (new, P3 read side, P5 write side)
export interface LoadedData {
  readonly dataset: Dataset | null
  readonly source: { readonly id: string } | null
}
// P3 read side; P5 adds recent: { addRecent(id: string): void } for intents.
export function createNav(app: AppState, data: LoadedData, recent: { addRecent(id: string): void }): Nav
export interface Nav {
  isSelected(sel: string): boolean // compares through selKey in Nav, not a component
  readonly page: Page // pageOf(dataset, app.ui); { kind: 'metal', metal: undefined } until a dataset loads
  readonly selection: Selection | null
  readonly addressGoal: Goal | null // the goal the address names (links.ts reads it); null for a custom card
  goalById(id: string): Goal | null // the loaded goal index; leaves in P8 with the custom form's id check
  readonly card: CardState
  /** `${datasetState.source.id}|${appState.seed.value}|${goalKey(card) ?? ''}` (the seed in effect, a link's
   * seed included, as Calculator.svelte:103 today): a new key is a new card (ChainCard remounts) */
  readonly cardKey: string
  readonly options: { quantity: number; via: readonly string[] } // the default unless the chain's key is the address goal's id (or the custom rules key)
  readonly view: CardView | null // P5: cardView(dataset, card, options) for a goal or custom card
  readonly customDraft: { id: string; rules: string[] } | undefined // app.ui.custom: the form's initial value
  readonly unavailable: string | null // a recipe link the data lacks (D4 (a)); cleared by every intent
  /** The one writer: at most one setUi when the place changes; chain options change in the same call. */
  commit(target: NavTarget): void // nav.svelte.ts and links.ts only (arch/state-writers)
  openGoal(goal: Goal, opts?: { at?: PageRequest; quantity?: number; via?: readonly string[] }): void
  openGoalById(id: string, opts?: { at?: PageRequest; quantity?: number }): boolean
  openPage(page: PageRequest): void // Favourites clears the selection; Other and a metal page keep it (today's MetalNav)
  openCustom(custom: { id: string; rules: string[] }): void
  setQuantity(n: number): void // clampQuantity
  chooseVia(producerId: string): void // chooseVia(d, goal, options, id)
  showUnavailable(recipeId: string): void // links.ts only (arch/state-writers)
}
export type NavTarget = {
  page: PageRequest | 'home' | 'keep' // 'home': homePage(goal of the selection)
  quantity?: number // default 1 for a new goal key, kept for the same key
  via?: readonly string[] // checked with allowedVia against the new goal; default [] for a new key
} & (
  | { goal: Goal; selection?: never } // commit derives selectionOf(goal), including on Favourites
  | { goal?: never; selection: Selection | null | 'keep' }
)
```

`commit` computes the patch with `placePatch`, the new card with `cardState` on the patched place, the address goal's id
(or `goalKey` for a custom selection), and
sets `chain = { key, quantity, via }` in the same call. So "chain options belong to their goal" holds by
construction: there is no reset effect and no second reset point (App's `previousGoal`/`setChain`,
`App.svelte:45,50,73-77`, and `setUi`'s reset go). A goal that leaves the address and comes back gets the default again because
`commit` ran with a different key in between. Hiding only the card (for example on Other) keeps quantity and
producer choices while the address still names the same goal. Quantity and via changes do not save the stored
place; applying a bare address saves only when the place changed.

`commit` also calls `recent.addRecent(goal.id)` when the resulting card is `{ kind: 'goal' }`, whatever the custom
draft holds (today's `!appState.ui.custom` test at `Calculator.svelte:30` stops Recent for good after any custom
recipe: bug B9). `applyLink` ends every applied address, a bare `#/` or `#/m/<metal>` included, in exactly one
`commit` (with `'keep'` for the parts the link leaves out), so a reload that restores the stored goal still adds it
to Recent, as the route effect does today; a pack switch re-applies the address and re-adds the same id (it is
already first: no visible change).

```ts
// links.ts (P5)
export type Applied = { kind: 'ok' } | { kind: 'unavailable'; recipeId: string }
export function applyLinkSeed(app: AppState, link: Link): void // unchanged
export function applyLink(app: AppState, nav: Nav, link: Link): Applied // exactly one nav.commit per ok link; nothing
//   is applied for an unknown, non-custom recipe (D4 (a), today's behaviour)
export function linkOf(nav: Nav, seed: string | undefined): LinkParts // reads nav.page/selection/options

// view.svelte.ts (P7)
// B10: Main/All metals, Favourites grouping, theme and ruler look follow other tabs live.
// Hit order is read at start and stays local: another tab must never clear hit marks.
export interface ViewState {
  rulerLook: RulerLook
  hitOrder: HitOrder
  metalsMain: boolean // mc-tfg-anvil:metals-main (F11)
  favGrouped: boolean // mc-tfg-anvil:fav-grouped (F11)
  theme: Theme // M3: set → theme.ts setTheme (data-theme, meta theme-color, mc-tfg-anvil:theme)
  readonly recent: readonly string[] // M3: mc-tfg-anvil:recent, newest first; follows other tabs (storage event)
  addRecent(id: string): void // called by Nav.commit when the new card is a goal (replaces Calculator's effect)
  dispose(): void // removes the storage listener; App calls it with appState.dispose()
}
// The theme's first paint stays with index.html's inline script and main.ts (applyTheme(getTheme()) before mount);
// ViewState reads the same key at creation, so the three agree. A tooling test pins that index.html's script
// reads THEME_KEY's value.

// dataset.svelte.ts (P4, M7): what components may read instead of the dataset
//   readonly atlas: { url: string; cols: number; rows: number } | null // from dataset.icons + source.assetUrl
//   readonly packVersion: string | null // Header
// dataset.svelte.ts (P8, M10): takes only what it uses of AppState
export function createDatasetState(saved: {
  readonly sourceId: string | undefined
  setSourceId(id: string | undefined): void
}): DatasetState

// router.svelte.ts (P6, moved from src/lib/router.svelte.ts, F15)
export interface Router {
  readonly name: RouteName
  navigate(name: RouteName): void
  sync(): void
}
export function createRouter(): Router // no listener; App's one hashchange handler calls sync()

// modal.svelte.ts (P9, M9)
export interface ModalState {
  readonly open: boolean
  enter(): () => void
} // a counter; enter() returns leave
```

### 2.5 `src/lib/i18n/`

**Does:** the locale (`locale.ts`), labels for domain values (`labels.ts`).
**Never:** imports `state/` values, `data/` values other than through `data/view/names.ts`.

- `locale.ts`: `currentLocale(): Locale` checks `getLocale()` against `LOCALES` (falls back to `'en'`) instead of
  the cast at :5 (F13, P1).
- `labels.ts`: gains `seedLabel(s: SeedEntry)`, `currentSeedLabel(s: CurrentSeed)` (moved from
  `state/seed-label.ts`, F14, P1) and `stepName(step: StepView, locale: Locale): string` (the custom step's
  `m.custom_title()`, P4). It may import `core` values (`parseSeed`) and `state`/`data` types.
- `labels.ts` also gains `cardTitle(view: CardView, locale: Locale): string` (the output name, or
  `m.custom_title()` for a custom card): App's tab title and ChainCard's heading both call it (P4 for the card, P6
  for App), so the fallback text has one owner.
- `LocaleSwitch.svelte` builds its options from `LOCALES` with a `Record<Locale, () => string>` of labels, so a new
  locale without a label is a type error (F13, P1).

### 2.6 Platform modules (`src/lib/*.ts`)

`github.ts`, `platform.ts`, `offscreen.ts`, `wake-lock.ts`, `version.ts`: one browser API each, no state of the
app. `router.svelte.ts` leaves this group (P6). `wake-lock.ts` stays page-global by design; its header comment says
it expects one ChainCard (F15, P9).

`prefs.ts` and `theme.ts` form the `prefs` layer: storage of view preferences under their own keys. Their values
(every pref object, `getTheme`, `setTheme`, `applyTheme`) may be imported only by `state` (`view.svelte.ts`) and
`main` (the pre-paint `applyTheme`); everyone may import their types (`RulerLook`, `Theme`). This is one table cell
instead of a list of names, so a new pref is covered the day it is written (I4); `no-pref-copy` is not needed.

### 2.7 Routes (`src/routes/`)

- `Calculator.svelte`: layout, the phone picker fold and scroll (`choose`'s `pickerOpen = false; scrollTo`), the
  branches on `nav.card` (card, alert text from `made-from`/`not-in` with `m.card_made_from`/`m.card_not_in_metal`,
  pick note), the `{#key nav.cardKey}` around ChainCard and the footer. The `recentGoals.add` effect goes (M3, P7):
  `Nav.commit` adds the goal to `view.recent`.
  It imports no `data/` values, no `share`, and writes no address.
- `Welcome.svelte`: the hero and `SeedForm` (P8); navigation through `useStores().router` (P6).

### 2.8 Components (`src/lib/components/`)

P4 note: ChainCard also accepts a `dataset: Dataset` pass-through prop solely for `planChain`.

Render a view and call intents. Import `data/view`, `state`, `i18n`, `paraglide`, platform and other components;
`core` and `data` for types only.

| Component                                                                                             | Gets                                                                                           | Calls                                                                                                                                             | Phase                  |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `ChainCard`                                                                                           | `card: CardView`, `seed`, `quantity`, `via`, `onquantity`, `onvia`, `onopen(goalId, quantity)` | `planChain`, `appState.toggleFavourite`; owns hit marks as a writable `$derived` keyed on `quantity`, `via`, `view.hitOrder` (F16); the wake lock | P4                     |
| `ForgeStep`, `ChainCompact`, `PlanChips`, `StepDetails`, `RuleList`, `WeldStep`, `AnvilRuler`, rulers | `StepView` and `ForgingPlan` fields; `WORK_LIMIT` from `data/view/card`                        | —                                                                                                                                                 | P4                     |
| `RecipePicker`                                                                                        | `dataset`, `locale`                                                                            | `pickerView`; `nav.openGoal(goal, isFav ? { at: { kind: 'fav' } } : {})`                                                                          | P7 (view), P5 (intent) |
| `SearchBox`                                                                                           | `dataset`, `locale`                                                                            | `searchIndex`, `searchView` (with `view.recent`); `nav.openGoal`, `nav.openPage`; `modal.open` (P9)                                               | P7, P5, P9             |
| `MetalNav`                                                                                            | `dataset`, `locale`                                                                            | `metalNavView`; `nav.openPage`; `view.metalsMain`                                                                                                 | P7, P5                 |
| `CustomRecipe`                                                                                        | `dataset`, `initial`                                                                           | `slotsOf`, `checkCustom`; `onsubmit`, `onopen`                                                                                                    | P8                     |
| `PackSwitch`                                                                                          | —                                                                                              | `packNote`, `datasetState.selectSource`                                                                                                           | P8                     |
| `SeedForm` (new, from `Welcome.svelte:10-23` and `MenuDrawer.svelte:20-66`)                           | `onadded`                                                                                      | `appState.checkSeed`, `appState.addSeed`                                                                                                          | P8                     |
| `MenuDrawer`                                                                                          | —                                                                                              | `view.theme` (P7), `modal.enter()` (P9)                                                                                                           | P7, P9                 |
| `SideDrawer`                                                                                          | —                                                                                              | `modal.enter()` (P9)                                                                                                                              | P9                     |
| `PlanChips`, `StepDetails`, `WeldStep`, `Icon`, `Header`                                              | plan/step fields; `datasetState.atlas`, `datasetState.packVersion`                             | —                                                                                                                                                 | P4                     |
| `GithubStars`                                                                                         | `view.theme`                                                                                   | —                                                                                                                                                 | P7                     |

No component reads `datasetState.dataset` (M7, `arch/no-dataset-read`): step icons are `ForgingPlan.groups[].icon`
and `legend[].icon`, the anvil is `StepView.anvil`, the pack version is `datasetState.packVersion`. `Icon` keeps
reading the atlas, as `datasetState.atlas` only: the atlas (file URL and grid) is how any cell index is drawn, one
resource of the loaded source shared by every icon on the page, not a fact of a step or an item; threading it
through every view would put a rendering resource into the domain views. `GithubStars` redraws in an `$effect` on
`view.theme` instead of a `MutationObserver` on `html[data-theme]` (M3).
`HeatScale.svelte` is deleted (M8, P1).

### 2.9 `App.svelte` and `main.ts`

App owns: the stores (`createStores`, `provideStores`, `dispose`), the address (apply on load and on `hashchange`,
write back), the tab title and `lang`, the welcome/calculator switch, the menu, the inert page behind a modal.

- The write guards stay exactly today's (`App.svelte:69-72`): the address is written only when `screen ===
'calculator'` (so never over `#/welcome`), nothing is pending, the dataset is `ready`, nothing is unavailable and
  a seed exists (so never a seedless calculator address).
- Address read: `apply(link)` calls `applyLink`. On `{ kind: 'ok' }`, if the guards hold right now, it writes the
  canonical address of the applied state with `history.replaceState` at once (F3 target). If they do not (the
  initial `#/welcome`, no seed yet), it leaves the address alone and sets `inPlace = true`, a **`$state`** flag (not
  today's plain `rewriteInPlace`, whose clearing depended on the effect happening to re-run); the effect's first
  write after that uses `replaceState` and clears it. On `unavailable` nothing is written (D4 (a)).
- Address write: one `$effect`: when the guards hold, `hash = buildHash(linkOf(nav, seed))`; if `location.hash !==
hash`, `replaceState` when `inPlace`, else `pushState`; then `inPlace = false` (P6).
- One `hashchange` listener: `router.sync()`, then the same handler as today (P6, F15); `navigate('calculator')`
  no longer dispatches a synthetic `hashchange` — App's effect on `router.name` runs the handler instead.
- The tab title: `m.title_with_goal({ goal: cardTitle(nav.view, locale), … })` while the card is shown,
  else `m.app_title()`; Calculator no longer writes `document.title` (M5, P6).
- `.behind` is inert while `modal.open` (P9).

### 2.10 Allowed edges (the lint and the graph test share this table)

Layers, first match wins (`eslint.arch.js` `LAYERS`, Appendix A): `paraglide` `src/lib/paraglide/` · `core`
`src/lib/core/` · `view` `src/lib/data/view/` · `data` `src/lib/data/` · `state` `src/lib/state/` · `i18n`
`src/lib/i18n/` · `share` `src/lib/share.ts` · `components` `src/lib/components/` · `routes` `src/routes/` · `app`
`src/App.svelte` · `main` `src/main.ts` · `prefs` `src/lib/prefs.ts`, `src/lib/theme.ts` · `platform` each of
`src/lib/{github,platform,offscreen,wake-lock,version,router.svelte}.ts` by name (until P6 moves the router into
`state`). A file under `src/` in no layer is itself a lint error and a graph-test failure. All of `.js`, `.ts`,
`.svelte` are covered (`allowJs` is on in `tsconfig.app.json`).

| From ↓ may import → | core | data | view | share | state | i18n | paraglide | platform | prefs | components | routes | app |
| ------------------- | ---- | ---- | ---- | ----- | ----- | ---- | --------- | -------- | ----- | ---------- | ------ | --- |
| core                | V    |      |      |       |       |      |           |          |       |            |        |     |
| data                | V    | V    |      |       |       |      |           |          |       |            |        |     |
| view                | V    | V    | V    |       |       |      |           |          |       |            |        |     |
| share               | V    |      |      | V     |       |      |           |          |       |            |        |     |
| state               | V    | V    |      | V     | V     |      |           | V        | V     |            |        |     |
| i18n                | V    | T    | V    |       | T     | V    | V         |          |       |            |        |     |
| platform            | V    |      |      |       | T     |      |           | V        |       |            |        |     |
| prefs               | V    |      |      |       |       |      |           |          | V     |            |        |     |
| components          | T    | T    | V    |       | V     | V    | V         | V        | T     | V          |        |     |
| routes              | T    | T    | V    |       | V     | V    | V         | V        | T     | V          |        |     |
| app                 | T    | T    | V    | V     | V     | V    | V         | V        | T     | V          | V      |     |
| main                |      |      |      |       |       |      |           | V        | V     |            |        | V   |

V = values and types, T = types only, empty = nothing. Bare specifiers must name a package of `package.json`
(no path aliases such as `$lib/…`, I5). `svelte` (any subpath) is forbidden in `core`, `data`, `view`, `share`,
`prefs`; `zod` is allowed only in `data`.

---

## 3. What moves where

Every misplacement of `inventory.md` §3 and every open finding. Lines at `5623633`. F1–F5 are fixed (0.10.1/0.10.2)
and not repeated; F4.3 (via after a switch) is closed by `App.svelte:57-59` re-applying the address.

| ID           | From                                                                                                                                                                          | To                                                                                                                                                                                      | Phase                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| M1           | `RecipePicker.svelte:41-133` (favourites by page, groups by metal, page entries, Making the metal, by-input labels, categories)                                               | `data/view/picker.ts` `pickerView`                                                                                                                                                      | P7                                                |
| M2           | `SearchBox.svelte:51-100` (favourites+recent, browsed metal, exact→relaxed, metal rows, shown metal); `:140-150` (pick writes the page with `browsePlace` + a second `setUi`) | view part → `data/view/search.ts` `searchView`, `searchIndex`; the pick → `nav.openGoal(option.goal)` / `nav.openPage({ kind: 'metal', metal })` (one save)                             | P7 (view), P5 (intent)                            |
| M3           | `Calculator.svelte:29-31` (`recentGoals.add` in a route effect), `SearchBox.svelte:55-58` (read on panel open)                                                                | `ViewState.recent` + `addRecent` (reactive, follows other tabs through the `storage` event); `Nav.commit` adds a goal card's id; SearchBox passes `view.recent` to `searchView`         | P7                                                |
| M3           | `MenuDrawer.svelte:28` (`theme` as a component `$state` copy), `GithubStars.svelte:37` (MutationObserver), `main.ts:13`, `index.html:11`                                      | `ViewState.theme` (set → `setTheme`); GithubStars follows `view.theme`; `main.ts` and `index.html` keep the pre-paint apply (same key, pinned by a tooling test)                        | P7                                                |
| M4           | core value imports in `StepDetails:6-8`, `ForgeStep:5`, `RuleList:2`, `PlanChips:3`, `AnvilRuler:7`, `RulerSimple:3`, `RulerStandard:3`                                       | `ForgingPlan` fields and `WORK_LIMIT` in `data/view/card.ts`                                                                                                                            | P4                                                |
| M4           | `CustomRecipe:3-4, 23-26` (own rule splitter); `PackSwitch:8, 24-25`; `Welcome:3,13`, `MenuDrawer:4,43-46`                                                                    | `data/view/custom.ts`; `data/view/pack.ts`; `SeedForm` + `appState.checkSeed`                                                                                                           | P8                                                |
| M5           | `Calculator.svelte:60-77` (card view model: metal by scan :72, tier, siblings :75, custom name :63-64)                                                                        | `cardView` (`chain-view.ts`); custom title `null` → `m.custom_title()` in the card                                                                                                      | P3 (custom name), P4 (view), P5 (into `nav.view`) |
| M5           | `Calculator.svelte:78-87` + `App.svelte:88` (two `document.title` writers)                                                                                                    | App only                                                                                                                                                                                | P6                                                |
| M6           | `MetalNav.svelte:27-29, 35, 74` (Main/All list rule, Other count, Favourites count)                                                                                           | `data/view/metals.ts` `metalNavView`                                                                                                                                                    | P7                                                |
| M7           | `PlanChips.svelte:53`, `StepDetails.svelte:39` (step icons from `datasetState.dataset`)                                                                                       | `ForgingPlan.groups[].icon`, `legend[].icon` (`planChain(d, …)`)                                                                                                                        | P4                                                |
| M7           | `Icon.svelte:9-18` (atlas from `datasetState.dataset.icons` + `source.assetUrl`); `Header.svelte:28,32` (pack version from the dataset)                                       | `datasetState.atlas`, `datasetState.packVersion`; Icon keeps the atlas (2.8, why)                                                                                                       | P4                                                |
| M8           | `HeatScale.svelte` (no importer)                                                                                                                                              | deleted                                                                                                                                                                                 | P1                                                |
| M9           | `SearchBox.svelte:43`, `MenuDrawer.svelte:100` (DOM queries for modal and opener); `SideDrawer.svelte:42-44` vs `App.svelte:25-28` (two inert mechanisms)                     | `state/modal.svelte.ts` (`modal.open`, `enter()`); App inerts `.behind` for both drawers; Header hands its button to App (`onmenu(button)`) and App passes it to MenuDrawer as `opener` | P9                                                |
| M10          | `dataset.svelte.ts:17,31,45` (reads `app.sourceId` once, writes `setSourceId`; "newest → undefined" twice)                                                                    | `registry.ts` `savedSourceId`; `createDatasetState(saved)` takes the two members it uses                                                                                                | P8                                                |
| M11          | `app-state.svelte.ts:134-139` (public `unavailable` setter), `links.ts:24,27`                                                                                                 | `nav.unavailable` + `nav.showUnavailable` (links only); cleared by `commit`                                                                                                             | P5                                                |
| M12          | `entries.ts:285` (`title.split(/\s+/)`)                                                                                                                                       | `core/search` `words`                                                                                                                                                                   | P1                                                |
| M13          | `entries.ts:129,132,172-177,194,365-377` (`en`/`ru` spelled out)                                                                                                              | `LOCALES` where it enumerates locales; the `LocalizedNameSchema` fields stay explicit (AGENTS "Add a UI language")                                                                      | P1                                                |
| M14 / F7     | `Calculator.svelte:39-48` (`openRecipe` assigns `location.hash`)                                                                                                              | `nav.openGoalById(id, { quantity, at })`; App writes the address                                                                                                                        | P5                                                |
| M15 / F7     | `App.svelte:45,50,73-77`, `app-state.svelte.ts:233-238` (two chain resets)                                                                                                    | `Nav.commit` sets the chain with the new goal key                                                                                                                                       | P5                                                |
| M16 / F6     | page/selection decoding in `SearchBox:68`, `RecipePicker:42,64,144`, `MetalNav:24,66,79`, `Calculator:44,58`, `links.ts:63,65,68,77`                                          | `select.ts` decoders read through `nav.page`, `nav.selection`, `nav.card`                                                                                                               | P3                                                |
| M17 / F6, F7 | page written as a dataset group: `SearchBox:141`, `MetalNav:45`, `RecipePicker:146`, `links.ts:34,39`                                                                         | `placePatch` (metal page = `'tool'`), called only by `Nav.commit`                                                                                                                       | P5                                                |
| M18 / F8     | `ChainCard.svelte:49-52` (favourite eligibility by scan), `:69-90` (solving), `:120-140` (sibling pricing by nested `chainView`, two sibling sources)                         | `CardView.custom`, `planChain`, `CardView.variants`                                                                                                                                     | P4                                                |
| M19 / F9     | `select.ts:5-13` (length heuristic)                                                                                                                                           | frozen dataset; `goalsOf` in `goals.ts` without it                                                                                                                                      | P2                                                |
| M20 / F10    | `entries.ts:124-128, 338, 375, 378` (second tokeniser)                                                                                                                        | `core/search` `normalize`, `words`                                                                                                                                                      | P1                                                |
| M21 / F11    | `MetalNav.svelte:22,30-33`, `RecipePicker.svelte:41,177-180` (pref copies)                                                                                                    | `ViewState.metalsMain`, `ViewState.favGrouped`                                                                                                                                          | P7                                                |
| M22 / F12    | `chain-view.ts:40,81`, `entries.ts:52,177`, `select.ts:108-110`, `RecipePicker.svelte:78`                                                                                     | `goalInputs(g)` in `schema.ts`                                                                                                                                                          | P2 (data), P7 (`RecipePicker`, its weld input with a kind)|
| M23 / F12    | quantity 1…999: `share.ts:82`, `app-state.svelte.ts:146`, `ChainCard.svelte:116,162,170-171,186`, `Calculator.svelte:43`                                                      | `MAX_QUANTITY`, `clampQuantity` in `core/chain.ts`, used by `share.ts`, `AppState.setChain` and ChainCard (through `data/view/card.ts`); from P5 `nav.setQuantity` clamps               | P4, P5 (nav)                                      |
| M23 / F12    | anvils: `RecipePicker.svelte:154`, `WeldStep.svelte:11-13`, `StepDetails.svelte:16-18`                                                                                        | `StepView.anvil` (card); the picker's weld badge gets `PickerEntry`'s goal tier anvil through `pickerView` (`anvil?: { icon?: number }` on the entry)                                   | P4, P7                                            |
| M23 / F12    | metal-in-title: `SearchBox.svelte:94-100`, `ChainCard.svelte:142-146`                                                                                                         | `metalNote` in `data/view/names.ts`                                                                                                                                                     | P4 (card), P7 (search)                            |
| M23 / F12    | seed forms `Welcome.svelte:10-23`, `MenuDrawer.svelte:20-66`; seed-by-value scans `app-state.svelte.ts:93,105,182`, `MenuDrawer.svelte:45`                                    | `SeedForm.svelte`; `appState.checkSeed`, `appState.seedByValue`                                                                                                                         | P8                                                |
| M24 / F13    | `schema.ts:7` (`LOCALES` unused), `LocaleSwitch.svelte:9-12`, `locale.ts:5`                                                                                                   | `LOCALES` drives both; `currentLocale` checks                                                                                                                                           | P1                                                |
| M25 / F14    | `state/seed-label.ts`                                                                                                                                                         | `i18n/labels.ts`                                                                                                                                                                        | P1                                                |
| M26 / F15    | `router.svelte.ts:8-9,34` (module state, import-time listener, synthetic event)                                                                                               | `state/router.svelte.ts` `createRouter()` in `Stores`; App's one listener                                                                                                               | P6                                                |
| M26 / F15    | `wake-lock.ts:6-9,40`                                                                                                                                                         | stays page-global; documented                                                                                                                                                           | P9                                                |
| M27 / F16    | `ChainCard.svelte:56-60` (reset effect) + `Calculator.svelte:103,108` (key split)                                                                                             | writable `$derived` marks in ChainCard keyed on quantity, via, hit order; the card remounts on `nav.cardKey`                                                                            | P4 (marks), P5 (`cardKey`)                        |
| M28 / F17    | `search.ts:91-93` `ruStem`; `rules.ts:20` `stepIsType` export; `search.ts:394` comment; `select.ts:100-101` two comments; `entries.ts:389-396` dead branch; `source.ts:6-8`   | removed / fixed / documented                                                                                                                                                            | P1                                                |
| F3 (rest)    | `App.svelte:43,51,83,99` (`rewriteInPlace`)                                                                                                                                   | `apply()` writes the canonical address in place; the effect only pushes                                                                                                                 | P6                                                |
| §2.14        | name-building in `WeldStep.svelte:21-24` (weld input names) and `ChainCard.svelte:252-254` (variant labels)                                                                   | `StepView.inputs` names and `GoalVariant.inputs`, joined by the component with `nameIn`; no lookup left                                                                                 | P4                                                |
| §2.12        | category counts `RecipePicker.svelte:239`                                                                                                                                     | `PickerView.inputGroups[].cats[].items.length`                                                                                                                                          | P7                                                |
| F8 (lookups) | linear scans `links.ts:22`, `select.ts:39,45,68,97,128`, `chain-view.ts:130,133`, `Calculator.svelte:72,112,116,150,152`, `ChainCard.svelte:49,51,122-123,133`                | `goalById`, `familyByKey`, `metalByKey`                                                                                                                                                 | P2 (data), P4/P5 (callers)                        |

---

## 4. Guarantees

### 4.1 Boundary → mechanism → its own test → residual risk

The rule text below is exactly the config of Appendix A, which is also the config the baseline (5.1) was measured
with.

| #    | Invariant                                                       | Primary guard                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | How the guard is tested                                                                                                                                                                                                                                                                  | Residual risk                                                                                                                                                              |
| ---- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1   | The layer table (2.10)                                          | `arch/layers`: resolves relative specifiers by path and rejects any leaving `src/`; sees `import`, `export … from`, `import()`; an import is type-only when the declaration is `import type`/`export type` or every specifier is `type`; bare specifiers must be packages of `package.json`; a file under `src/` in no layer is reported                                                                                                                                                                                                                                                                                                                                                       | `arch-policy.test.ts` (a bad and a good snippet per T and V cell that matters, an alias `$lib/x`, an unclassified file); `architecture.test.ts` (G1b)                                                                                                                                    | an edge through a package that re-exports app code: none exists. A re-export across layers is reported too (`export … from`, `export { x }` and `export default x` of an import; `REEXPORT`: only `view` passes on `core` and `data`), in lint and in G1b; an `import()` whose specifier is not a constant string is rejected outright; a value passed on by assignment (`export const run = solve`) is not                                                                                                            |
| G1b  | The same table, independent of ESLint                           | `architecture.test.ts` builds the graph itself: `ts.createSourceFile` for `.ts`/`.js` and for the `instance`/`module` scripts of `svelte/compiler` `parse`; for every `ImportDeclaration`, `ExportDeclaration` with a module specifier and `import()` call it records `fromFile → toFile` with kind `type` (`importClause.isTypeOnly`, `exportClause`/declaration `isTypeOnly`, or every specifier `isTypeOnly`) or `value`. Value edges are checked against `ALLOWED`, type edges against `ALLOWED ∪ TYPE_ONLY` (imported from `eslint.arch.js`, one table). The violations must equal `KNOWN_EDGES` exactly (42 file → file value edges at P0, 32 after P3, empty from P9); each frozen edge also lists its permitted original imported value names, and an additional name fails even over the same edge | the test is the guard; one case feeds it a fixture pair (a component importing a core value, then the same as `import type`) to prove both kinds are told apart                                                                                                                          | none for imports; it reads no comments, so no inline config hides an edge                                                                                                  |
| G2   | No host globals in core                                         | `tsconfig.core.json` (`lib: ["ES2023"]`, `types: []`) in `npm run check`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `architecture.test.ts`: `check` runs `tsc -p tsconfig.core.json`, whose `include` is `src/lib/core/**/*.ts`                                                                                                                                                                              | —                                                                                                                                                                          |
| G3   | One address writer                                              | `arch/one-address-writer`: assignments to `location.{hash,href,search,pathname}` and `*.location.…`, to `location` and `window.location`; `*.pushState`/`replaceState`; `location.assign`/`replace`; a markup `href` literal starting `#/` other than `#/` (Header's home link) and `#/welcome` (the menu's About link), which are not calculator state. Off only for `App.svelte` and the router module                                                                                                                                                                                                                                                        | snippets for each form incl. `window.location.href =`, an aliased `h.pushState`, `<a href="#/r/x">`                                                                                                                                                                                      | a dynamic markup `href={…}` building a calculator address; `navigation.navigate()` (Navigation API). Named in the skill                                                    |
| G3b  | App-only DOM                                                    | `arch/app-only-dom`: `svelte:head <title>`, markup `inert`, `setAttribute('lang')`, `document['title'] =`, `window.document.title =`, `document.title =`, `document.documentElement.lang =`, `setAttribute`/`toggleAttribute`/`removeAttribute('inert', …)` outside `App.svelte`; `arch/no-document-query`: `document.querySelector*` in components and routes                                                                                                                                                                                                                                                                                                                                                                                                                   | snippets                                                                                                                                                                                                                                                                                 | `element.inert = true` (property form); named                                                                                                                              |
| G4   | The stored place is decoded and encoded only in `select.ts`     | `arch/decode-in-select` everywhere but `select.ts`: `ui.group ===`, `startsWith('recipe:' \| 'family:')`, template literals that start `recipe:`/`family:`; `arch/no-raw-ui` (`.ui`, `['ui']`, `{ ui }`destructuring) in components, routes,`App.svelte`and`state/`except`nav.svelte.ts`, `links.ts`, `app-state.svelte.ts`, `storage.ts`; the `Page`/`Selection`/`CardState` types   | snippets for member, computed member, destructure, markup (measured: the rule sees Svelte markup, `MetalNav.svelte:66,79`), template literal; unit `select.test.ts` tables | a string concatenation `'recipe:' + id`; a component typed with `UiState` as a prop. Named |
| G5   | One writer per state method                                     | `arch/state-writers`: each method may be called only from its files: `setUi` → `state/nav.svelte.ts`; `setChain` → nowhere (removed in P5; every caller until then is a frozen entry); `setSourceId` → `state/dataset.svelte.ts`; `commit` → `state/nav.svelte.ts`, `state/links.ts`; `showUnavailable` → `state/links.ts`; any assignment to `.unavailable` → nowhere                                                                                                                                                                                                                                                                                          | snippets per method and file                                                                                                                                                                                                                                                             | a method taken off the object first (`const { setUi } = appState`); named. The `WRITERS` map is one place to extend                                                        |
| G6   | Chain options belong to their goal                              | structural: the chain is stored with its goal key and only `commit` writes it; `options` returns the default when the key differs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | unit `tests/unit/state/nav.test.ts`; flow `chain-card.test.ts`                                                                                                                                                                                                                           | —                                                                                                                                                                          |
| G7   | A plan input resets the hit marks                               | `nav.cardKey` (remount) and ChainCard's marks key (quantity, via, hit order)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | flow `hit-progress.test.ts` (one test per input: seed, goal, rules, quantity, via, hit order, pack)                                                                                                                                                                                      | a new plan input added to neither key: the skill names both keys and the flow file                                                                                         |
| G8   | Prefs (theme and recent included) are shown through `ViewState` | `arch/layers`: `prefs` values only for `state` and `main` (2.10); `architecture.test.ts` pins that `index.html`'s pre-paint script reads `THEME_KEY`'s value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | snippets (a component importing `metalsMain`, `recentGoals`, `setTheme`: fail; `import type { RulerLook }`: pass); flows `view-settings.test.ts`, `search-flow.test.ts`                                                                                                                  | none for imports; a component reading `localStorage`/`sessionStorage` directly is reported by `arch/no-document-query` (Appendix A)                                        |
| G8b  | Components do not read the dataset                              | `arch/no-dataset-read`: any `.dataset` member in components except `documentElement.dataset` (so `useStores().datasetState.dataset` and `{ datasetState: ds } … ds.dataset` are caught); `arch/no-dataset-scan`: any member access on an identifier named `dataset` in components and routes (the prop may only be passed to a `data/view` function)                                                                                                                                                                                                                                                                                                            | snippets for the store read, the aliased read, `dataset.metals.find(...)`, `pickerView(dataset, …)` (passes)                                                                                                                                                                             | renaming the prop (`const d = dataset; d.metals`); named in the skill                                                                                                      |
| G9   | A loaded dataset is immutable and validated                     | `validateDataset` deep-freezes; `DatasetState` holds it in `$state.raw`; `DatasetBuilder.build()` returns `validateDataset(...)`; caches are `WeakMap`s without revalidation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | unit `schema.test.ts` "a loaded dataset is frozen"                                                                                                                                                                                                                                       | a test object typed `Dataset` that skips the builder; the frozen object throws at the first late write                                                                     |
| G10  | UI text stays out of data and state, and is never a game name   | `arch/layers` (no `paraglide` edge from `core`, `data`, `view`, `state`, `prefs`); `arch/no-ui-as-game-name` (`{ en: m.x() }`); nullable `StepView.name`/`CardView.title`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | snippets                                                                                                                                                                                                                                                                                 | a UI string reaching a `LocalizedName` through a variable                                                                                                                  |
| G11  | One tokeniser                                                   | `arch/one-tokeniser` in `data/`, `data/view/`, components, routes: `.split(<regex>)`, `.split(<whitespace string>)`, `.match(<regex>)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | snippets; `search-eval.test.ts`, `search-quality.test.ts`                                                                                                                                                                                                                                | `.split(RE)` with a regex in a variable; named                                                                                                                             |
| G12  | One locale list                                                 | `Record<Locale, …>` in LocaleSwitch; `currentLocale` checks `LOCALES`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | browser module `tests/browser/i18n/locale.test.ts`                                                                                                                                                                                                                                       | the generator and `LocalizedNameSchema` name `en`/`ru` by design                                                                                                           |
| G13  | No escape hatches                                               | `@eslint-community/eslint-comments/no-use` with `allow: ['eslint-disable-next-line']` in `src/**` (rejects `/* eslint … */` inline config, `/* global */`, `/* eslint-env */`, `eslint-disable`/`enable` blocks); `no-restricted-disable` for `arch/*` (so no directive at all may name an arch rule); `reportUnusedDisableDirectives: 'error'`; G1b reads no comments                                                                                                                                                                                                                                                                                          | snippets: `/* eslint arch/layers: "off" */`, `/* eslint-disable */`, `// eslint-disable-next-line arch/layers` in `.ts` and in a `.svelte` script, and the one allowed form (`// eslint-disable-next-line svelte/no-dom-manipulating`, `SideDrawer.svelte:48`)                           | editing `eslint.arch.js` itself: a visible diff, and the snippets fail when a rule is weakened                                                                             |
| G13b | No file escapes linting                                         | `architecture.test.ts`: for every file under `src/` except `paraglide/`, `await eslint.isPathIgnored(f)` is false and `calculateConfigForFile(f)` enables every `arch/*` rule its folder must have                                                                                                                                                                                                                                                                                                                                                                                                                                                              | the test                                                                                                                                                                                                                                                                                 | —                                                                                                                                                                          |
| G14  | Known breaks only shrink, then none                             | `eslint-suppressions.json` (bulk suppressions: over its count a file reports all; an unused one fails lint) + `KNOWN_EDGES`; both frozen in one module `tests/unit/tooling/arch-baseline.ts` (counts per file × rule with M/F id and phase, and the edges)                                                                                                                                                                                                                                                                                                                                                                                                      | `suppressions.test.ts`: the file's counts are ≤ the frozen map and every frozen entry is present at most at its count; the `lint` script has neither `--suppressions-location` nor `--pass-on-unpruned-suppressions`; from P9 on, no suppressions file exists and `KNOWN_EDGES` is empty | swapping one syntax violation for another of the same rule in one file keeps the count until P9 (4.3 forbids it; imports are exact through G1b)                            |
| G15  | `data/view/` is a deliberate surface                            | recursive inline snapshot of each `data/view/**` module's export names (Node `import()`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | the snapshot                                                                                                                                                                                                                                                                             | a reviewer approving a diff that re-exports an internal                                                                                                                    |
| G16  | Every source file has a layer and a known kind                  | `arch/layers` reports an unclassified file; `architecture.test.ts`: every code file under `src/` (`.ts`, `.js`, `.svelte`) matches `LAYERS`, every file is one of those or `.css`, `.svelte.ts` is rejected and only plain `.ts`/`.js` are allowed under `core/` and `data/` (including `data/view/`), and every layer has an `ALLOWED` row. `app.css` and the generated `paraglide/` sit outside the layer check: CSS imports no code, and paraglide is never linted, so it has no `ALLOWED` row                                                                                                                                                                                                                                                                                                                                                                                                                                                             | the test                                                                                                                                                                                                                                                                                 | —                                                                                                                                                                          |
| G17  | Stored document rules (rule 7, tabs)                            | unchanged: `tests/unit/state/storage.test.ts`, `tests/browser/state/app-state.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | they are tests                                                                                                                                                                                                                                                                           | no format change in this plan                                                                                                                                              |

**Known evasions (residual, named).** Three spellings pass the measured guards: a computed member read
`s.datasetState['dataset']`, an aliased location write (`const h = location; h.hash = …`), and
`window.document.title = …`. Phase 0 adds selectors for them where cheap (computed `['dataset']`,
`window.document.title`); an aliased `location` is left to the skill and review, as data-flow is out of reach of
a syntax rule.

Release-1 hardening adds the I4 and M1 cheap syntax selectors: head titles, markup inert, `setAttribute('lang')`,
computed document title writes, writer `.call`/`.apply`/`.bind`, anchored recipe/family regexes, `getElementById`,
dataset destructuring, regex `matchAll`, and computed locale keys. Each has reject/accept policy cases.
The remaining review spellings are listed in the skill's "What the guards cannot see" section.

### 4.2 The guard files

- `eslint.arch.js` (Appendix A, verbatim), wired in `eslint.config.js` as `...arch` before `...tests`. It exports
  `LAYERS`, `ALLOWED`, `TYPE_ONLY`, `PACKAGES`, `WRITERS`, `layerOf`, `isTypeOnly` for the tests. Every invariant is
  its own rule id (option arrays of one rule id do not merge across config objects).
- One devDependency: `@eslint-community/eslint-plugin-eslint-comments` (peer `eslint ^10`).
- `tsconfig.core.json` as in `enforcement.md` 4.3, with the `TextEncoder` shim **outside** `src/lib/core`
  (`tsconfig.core.env.d.ts` at the root, in its `files`): a `declare class TextEncoder` inside `src/` would collide
  with `lib.dom` in `tsconfig.app.json`. `npm run check` appends `&& tsc -p tsconfig.core.json`.
- `eslint-suppressions.json` at the root, added to `.prettierignore` (`npm run lint` runs `prettier --check .`).
- Tests in `tests/unit/tooling/` (the `writing-tests` skill applies; ESLint is loaded once in `beforeAll`, as
  `test-policy.test.ts` does, to stay inside the 2 s cap): `arch-policy.test.ts`, `architecture.test.ts` (G1b,
  G2, G8's `index.html` pin, G13b, G15, G16), `suppressions.test.ts`, and the frozen data `arch-baseline.ts`.

### 4.3 How the baseline shrinks to zero and stays there

1. P0 runs `npx eslint src --suppress-rule arch/layers --suppress-rule arch/no-raw-ui --suppress-rule
arch/state-writers --suppress-rule arch/decode-in-select --suppress-rule arch/no-dataset-read --suppress-rule
arch/one-tokeniser --suppress-rule arch/no-dataset-scan --suppress-rule arch/app-only-dom --suppress-rule
arch/no-document-query --suppress-rule arch/no-ui-as-game-name --suppress-rule arch/one-address-writer` and
   commits the file (128 findings, 5.1). `arch-baseline.ts` freezes the same counts, each with its M/F id and the
   phase that removes it, and the 42 `KNOWN_EDGES`.
2. Each phase removes what it fixes: `npx eslint src --prune-suppressions`, then deletes the same entries from
   `arch-baseline.ts`; two files change with the code. Lint fails while a fixed entry is still listed; the tests
   fail if an entry grows or a new one appears. A file's count may only go down inside a phase, so a builder never
   swaps a fixed violation for a new one to keep a count.
3. P9 ends at zero: the suppressions file is deleted, `KNOWN_EDGES` is empty, and `suppressions.test.ts` asserts
   both stay so. Re-adding either means editing a test whose message says why it is forbidden.
4. `--suppress-all`, a hand-edited count or a moved file cannot pass: the frozen module is the reference, and the
   `lint` script is pinned.

### 4.4 How the guards meet `svelte-check`, `tsc` and CI

- `npm run verify` = `check` (svelte-check ×2, `tsc` node/e2e, **`tsc -p tsconfig.core.json`**) + `lint`
  (`eslint .`, which applies the suppressions file, then Prettier) + `i18n:check` + `test` (the tooling tests run in
  the `unit` project). CI's `build` job runs `verify` on every push and pull request; deploy needs `build`,
  `visual` and `coverage`, so a guard failure keeps the site on the old version. The active "Protect Main"
  ruleset requires an up-to-date pull request with `build`, `visual`, `coverage`, `audit` and `dependency-review`,
  with no bypass. Release tags `v*` cannot be moved or deleted.
- The arch rules are syntactic and path-based: they need no type information. `.svelte` markup is linted through
  `eslint-plugin-svelte` (measured: selectors match template expressions and `SvelteAttribute`s).
- G1b parses files itself and records value and type edges separately, so a weakened ESLint config, an ignored path
  or a comment cannot hide a value import that the table forbids.
- Branded types are **not** used for `Page`/`Selection` (an `enforcement.md` E8 option): components legitimately
  build a `PageRequest`, and the raw-`ui` ban plus the decoders give the guarantee without casts.

### 4.5 The agent-facing layer (explains, points to the guards)

**`.claude/skills/app-architecture/SKILL.md`** is rewritten (P0 for the guards, then each phase updates its
section). It must say:

- the layer table (2.10) in words, with "the table lives in `eslint.arch.js`; a new folder or root file needs a
  `LAYERS` row, or `architecture.test.ts` fails";
- where new things go: a number on the card → a `CardView`/`StepView`/`ForgingPlan` field; a list a component
  shows → a `data/view/` function; a new page kind or selection kind → `select.ts` types and `placePatch`, never a
  string compare; opening something → a `Nav` wrapper over `commit`; a new chain option → `NavTarget` and `options`; a
  new shown pref → a `ViewState` setting; a new link parameter → `share.ts` + `applyLink` + `linkOf` round trip; a
  new dataset assumption → `superRefine`; a new dataset cache → a `WeakMap` in `goals.ts` or the view module;
- each invariant with **its guard** (rule id or test file, from 4.1) instead of today's "Check: grep …" lines;
- the forbidden list with the rule that rejects each item and the shape to use instead;
- the accepted exceptions by name: `Icon` reading `datasetState.atlas` (and why), `wake-lock.ts` page-global,
  `chain_plate_hint` (AGENTS rule 2);
- the ratchet: never add to `eslint-suppressions.json` or `KNOWN_EDGES`, never disable an `arch/*` rule, never
  raise a frozen count; if a guard blocks a needed change, change the design or ask the owner;
- "Before you reply": name the layer of each new piece, the invariants touched and the guard or test that covers
  each, and the phase or M/F id if the change touches a known break.

**`AGENTS.md`**: the module map adds `src/lib/data/view/`, `src/lib/data/goals.ts`, `src/lib/state/nav.svelte.ts`,
`state/router.svelte.ts` (P6), `state/modal.svelte.ts` (P9), `eslint.arch.js`, `tsconfig.core.json` and drops
`HeatScale`/`seed-label.ts`; rule 11 becomes: "Keep the layers. The allowed imports are the table in
`eslint.arch.js` (`npm run lint` and `tests/unit/tooling/architecture.test.ts` enforce it). Components render
views from `src/lib/data/view/` and `Nav`, and open things through `Nav`; only `App.svelte` writes the calculator's
address. `eslint-suppressions.json` only shrinks (gone after P9); never disable an `arch/*` rule. Load the
`app-architecture` skill before adding a feature, state, a link parameter, a preference or a dataset field." The
"How to" for a UI language mentions `LOCALES` driving LocaleSwitch. Neither document restates a rule's logic; they
name the rule and say why.

**What documents cannot do**: make an agent load the skill or make a reviewer read a snapshot diff. The active
"Protect Main" ruleset stops direct pushes and requires an up-to-date pull request with `build`, `visual`,
`coverage`, `audit` and `dependency-review`, with no bypass; `v*` release tags are protected against moving and
deletion. CI also gates deployment on `build`, `visual` and `coverage`. See 6, Q1.

---

## 5. Migration plan

Every phase ends releasable: `npm run verify`, `npm run build`, `npm run e2e`, and `npm run visual` for phases that
touch components (no PNG is expected to change; a changed one is a bug of the phase), then the `release` skill
(version, CHANGELOG, tag). Tests follow `tests/README.md` (unit for data and state logic, components and flows
only for display contracts; caps never raised; no sleeps or retries). Every bug fix in a phase gets a regression
test that fails first (rule 5).

### 5.1 Baseline at P0 (measured with Appendix A) and the phase that removes each entry

| File                                                                                                        | Rule: count (phase)                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/App.svelte`                                                                                            | no-raw-ui 3 (P5), state-writers 1 (`setChain`, P5)                                                                                                                                                                                                  |
| `routes/Calculator.svelte`                                                                                  | layers 5 (schema P1; share, chain-view, select P5; prefs P7), no-raw-ui 13 (P3), state-writers 3 (P5), one-address-writer 1 (P5), decode-in-select 1 (P3), no-ui-as-game-name 2 (P3), no-dataset-scan 1 (P4), app-only-dom 2 (`document.title`, P6) |
| `routes/Welcome.svelte`                                                                                     | layers 1 (core/seed, P8)                                                                                                                                                                                                                            |
| `components/ChainCard.svelte`                                                                               | layers 6 (schema P1; chain-view, select, target, rules, solver P4), no-dataset-read 5 (P4)                                                                                                                                                          |
| `components/ForgeStep.svelte`                                                                               | layers 2 (schema P1; solver P4)                                                                                                                                                                                                                     |
| `components/StepDetails.svelte`                                                                             | layers 4 (schema P1; rules, solver, steps P4), no-dataset-read 2 (P4)                                                                                                                                                                               |
| `components/WeldStep.svelte`                                                                                | layers 1 (schema P1), no-dataset-read 1 (P4)                                                                                                                                                                                                        |
| `components/PlanChips.svelte`                                                                               | layers 1 (core, P4), no-dataset-read 1 (P4)                                                                                                                                                                                                         |
| `components/RuleList.svelte`, `AnvilRuler.svelte`, `ruler/RulerSimple.svelte`, `ruler/RulerStandard.svelte` | layers 1 each (core, P4)                                                                                                                                                                                                                            |
| `components/Icon.svelte`                                                                                    | no-dataset-read 1 (P4)                                                                                                                                                                                                                              |
| `components/Header.svelte`                                                                                  | no-dataset-read 2 (P4)                                                                                                                                                                                                                              |
| `components/HeatScale.svelte`                                                                               | layers 1 (P1, deleted)                                                                                                                                                                                                                              |
| `components/MetalNav.svelte`                                                                                | layers 3 (schema P1; select, prefs P7), no-raw-ui 4 (P3), state-writers 3 (P5), decode-in-select 3 (P3)                                                                                                                                             |
| `components/RecipePicker.svelte`                                                                            | layers 4 (schema P1; entries, select, prefs P7), no-raw-ui 4 (P3), state-writers 1 (P5), decode-in-select 2 (P3), no-dataset-scan 2 (P7)                                                                                                            |
| `components/SearchBox.svelte`                                                                               | layers 4 (schema P1; select P5; entries, prefs P7), no-raw-ui 2 (P3), state-writers 2 (P5), no-dataset-scan 1 (P7), no-document-query 1 (P9)                                                                                                        |
| `components/CustomRecipe.svelte`                                                                            | layers 2 (core/ids, core/rules, P8)                                                                                                                                                                                                                 |
| `components/PackSwitch.svelte`                                                                              | layers 1 (core/semver, P8)                                                                                                                                                                                                                          |
| `components/MenuDrawer.svelte`                                                                              | layers 2 (theme P7; core/seed P8), no-document-query 1 (P9)                                                                                                                                                                                         |
| `components/SideDrawer.svelte`                                                                              | app-only-dom 2 (`inert`, P9)                                                                                                                                                                                                                        |
| `state/seed-label.ts`                                                                                       | layers 1 (paraglide, P1)                                                                                                                                                                                                                            |
| `state/links.ts`                                                                                            | state-writers 6 (`setUi` ×3, `setChain`, `.unavailable =` ×2, P5), decode-in-select 2 (P3)                                                                                                                                                          |
| `data/entries.ts`                                                                                           | one-tokeniser 6 (P1), decode-in-select 5 (template literals, P3)                                                                                                                                                                                    |

Totals: layers 42, no-raw-ui 26, state-writers 16, decode-in-select 13, no-dataset-read 12, one-tokeniser 6,
no-dataset-scan 4, app-only-dom 4, no-document-query 2, no-ui-as-game-name 2, one-address-writer 1 = **128**.
`KNOWN_EDGES` = the 42 `arch/layers` findings as file → file value edges. Per phase: P1 16, P3 38, P4 27, P5 24,
P6 2, P7 12, P8 5, P9 4.

Calculator’s metal scan moves from P5 to P4 because `cardView` replaces the card assembly that contains it.

### 5.2 Phase 0: guards with the frozen baseline

- **Goal:** from this commit on, nothing new breaks the target architecture; every existing break is listed.
- **Moves:** none in `src/`.
- **New:** `eslint.arch.js` (Appendix A), `tsconfig.core.json`, `tsconfig.core.env.d.ts`, `eslint-suppressions.json`,
  `.prettierignore` entry, `package.json` (`check`, devDependency), the tooling tests and `arch-baseline.ts`, the
  rewritten skill and AGENTS.md rule 11 (4.5; the skill marks each not-yet-built target "from P<n>").
- **Tests:** `arch-policy.test.ts`: one bad and one good snippet per guard of 4.1, including every evasion the
  review found (inline config, aliased `datasetState`, `$lib` alias, a `.js` component file, markup `href`,
  `window.location.href`, a template-literal selection, a per-method writer from the wrong state file). The cases
  run in `docs/superpowers/specs/2026-12-29-target-architecture/probe.reference.mjs.txt` are the starting table; probes of a
  `.svelte`/`.svelte.ts` path must use an existing file name (the project service rejects unknown ones).
  `architecture.test.ts`: G1b (with its type/value fixture case), G2, the `index.html` theme key, G13b, G15
  (tolerates a missing `data/view/` until P1), G16. `suppressions.test.ts`: 4.3.
- **Gate:** `npm run verify` green with the 128 suppressed; a scratch-branch run with one added violation fails lint
  (noted in the commit message; this repository pushes to `main`, there is no PR).
- **Size:** M, about a day. **Risk:** low; lint time grows by about 1 s. **Shippable:** no runtime change.

### 5.3 Phase 1: small owners (names facade, tokeniser, locales, labels, leftovers)

- **Goal:** the trivially misplaced pieces move, so later phases start from a clean data layer.
- **Moves:** F10/M12/M20, F13/M13/M24, F14/M25, F17/M28, M8; components' value imports of `schema.ts` switch to
  `data/view/names.ts`.
- **New/changed:** `core/search.ts` exports `normalize`, `words`; `data/view/names.ts`; `i18n/labels.ts` gains
  `seedLabel`, `currentSeedLabel`; `state/seed-label.ts` and `HeatScale.svelte` deleted; `locale.ts`,
  `LocaleSwitch.svelte`.
- **Suppressions removed:** 16 (5.1).
- **Tests:** unit `search-quality.test.ts`: a punctuated query ("кирка,медь") relaxes like a spaced one
  (regression, fails first); `search-eval.test.ts` must not regress (run `search-eval:update` only if a rank
  improves and the owner agrees); browser module `tests/browser/i18n/locale.test.ts` (it needs
  `localStorage`, tests/README A1): `currentLocale()` ∈ `LOCALES` with an unknown stored locale; component `LocaleSwitch` is covered by the menu flow (no new component test).
- **Gate:** verify; search-eval unchanged or better.
- **Size:** S, half a day. **Risk:** search behaviour (guarded by eval and quality tests).

### 5.4 Phase 2: frozen dataset and goal indexes

- **Goal:** one rule for every dataset cache, before any new cache is added (P4, P7 add some).
- **Moves:** F9/M19, M22 (`goalInputs`), the data half of the F8 lookups.
- **New/changed:** `data/goals.ts` (indexes moved from `select.ts`; `goalById`, `familyByKey`, `metalByKey`);
  `deepFreeze` in `validateDataset`; `DatasetBuilder.build()` returns `validateDataset(...)`; callers in `data/`
  and `links.ts` use the indexes. `select.ts` re-exports the moved names (`export { goalsOf, siblingsOf, favouriteGoals, … }
from './goals'`) until their last component importer goes (P4, P5, P7), so no component import changes and no
  suppression count or `KNOWN_EDGES` entry moves (I6).
- **Tests:** unit `schema.test.ts` "a loaded dataset is frozen" (fails first); unit `goals.test.ts`: `goalById`,
  `metalByKey`; fix every test that mutates a dataset after building it (`select.test.ts`, `entries.test.ts`,
  `chain-view.test.ts` are the candidates): build fully first. `schema.test.ts` builds invalid documents on purpose:
  it uses a new `DatasetBuilder.json()` that returns an unfrozen, unvalidated copy, for schema tests only. No browser test changes.
- **Gate:** verify; no `$state(` (proxied) holds a dataset (grep in the PR; `DatasetState` uses `$state.raw`).
- **Size:** S–M, half a day, mostly tests. **Risk:** a hidden write to the dataset in production code throws in the
  browser; the flow suite runs against frozen data and finds it.

### 5.5 Phase 3: page and selection decoders, `Nav` read side

- **Goal:** the stored strings are decoded in one module; components read decoded values.
- **Moves:** F6, M16, M5 (custom name), the `no-ui-as-game-name` pair.
- **New/changed:** `select.ts` 2.2.1 (`Page`, `PageRequest`, `Selection`, `StoredPlace`, `pageOf`,
  `parseSelection`, `selectionOf`, `selKey`, `homePage`, `placePatch`, `goalOfAddress`, `cardState`, `goalKey`;
  `resolveSelection`/`elsewhere` removed); `state/nav.svelte.ts` with the read side (`page`, `selection`, `card`,
  `customDraft`) and `Stores.nav`; `links.ts` uses the decoders; MetalNav, RecipePicker, SearchBox and Calculator
  read `nav.*`; `customView` loses its name parameter and the custom step's `name` is `null`, rendered through
  `i18n` `stepName` (ForgeStep, ChainCard, WeldStep, Calculator title; ChainCompact shows no step name). Writes still go through `appState.setUi`.
- **Suppressions removed:** 38. `entries.ts` encodes `Entry.sel` through `selKey`; `links.ts` decodes and
  encodes through `parseSelection`/`selKey` (it still writes with `setUi` until P5); `selOf`/`browsePlace` stay
  (2.2.1).
- **Tests:** unit `select.test.ts`: `pageOf` for every stored shape (`tool`, `armor`, `part`, `fav`, `other`,
  missing, an unknown metal); `parseSelection`/`selKey` round trip; `placePatch` (metal page writes `'tool'`, a
  non-custom selection keeps the draft); `cardState` table: a family item and a recipe without a family, on a metal
  page that makes it, one that does not, Other (D3 (a)), Favourites; `placePatch` with a goal: "a favourite of
  another metal opens that metal's item and stays on Favourites" (C3), while an explicit metal page
  keeps the page's metal rather than the goal's metal; `goalOfAddress`. Unit `nav.test.ts` (read
  side) with a fake `LoadedData`. Existing `links.test.ts` keeps passing unchanged (it is the address contract).
  Flow `metal-pages.test.ts` stays the end-to-end check.
- **Gate:** verify, visual.
- **Size:** M, a day. **Risk:** the readers disagree today (review F6: SearchBox treats Favourites as no browsed
  metal, other readers do not); 2.3 names the answer (the browsed metal applies on metal pages only) and the `select.test.ts` tables pin it; the old readers go in the same change.

### 5.6 Phase 4: the card view and forging plans in data

- **Goal:** ChainCard and its leaves render views; nothing in them imports `core` or computes a domain value.
- **Moves:** F8/M18, M4 (card leaves), M5 (view), M7, F12 (anvil, metal note, quantity limit), F16/M27 (marks).
- **New/changed:** `chain-view.ts` `cardView`, `CardView`, `GoalVariant`, `StepView.anvil`; `data/view/card.ts`
  (`ForgingPlan`, `planChain` with its memo, `WORK_LIMIT`, `MAX_QUANTITY`); `core/chain.ts` `MAX_QUANTITY`,
  `clampQuantity`, used by `share.ts`, `AppState.setChain` and the card's stepper; `data/view/names.ts` `metalNote`; ChainCard props as in 2.8;
  Calculator builds `cardView(dataset, nav.card, appState.chain)` and hands `onopen` (still its `openRecipe`) to the
  card; ForgeStep (`workAfter[done]`), PlanChips (`groups`), StepDetails (`legend`, `text`, `anvil`), RuleList
  (`rules` with `met`), WeldStep (`anvil`), AnvilRuler and rulers (`WORK_LIMIT`); step icons in `groups`/`legend`
  (`planChain(d, …)`); `DatasetState.atlas` and `packVersion`, read by Icon and Header.
- **Suppressions removed:** 27.
- **Tests:** unit `chain-view.test.ts`: `variants` prices (the current rule: quantity, no via), `variantsByInput`,
  `custom`, `anvil`, materials unchanged; unit `tests/unit/data/view/card.test.ts`: `planChain` targets and plans
  against `tests/fixtures/targets/` and `game-rules.ts` (the game's verdict), `workAfter` equals `simulate` for every
  prefix, `groups`, `legend`, rule verdicts, and the memo (a second call with another quantity returns the same plan
  objects), step icons in `groups` and `legend`; unit `names.test.ts`: `metalNote`; unit `chain.test.ts`: `clampQuantity` bounds; browser module `tests/browser/state/dataset.test.ts`: `atlas` and
  `packVersion` follow a pack switch. Flow `hit-progress.test.ts`: the marks reset on quantity, via and
  hit order (after each change no chip is marked). Component tests of ChainCard are not added; the existing flows
  cover its display.
- **Gate:** verify, visual (no PNG change).
- **Size:** M, a day. **Risk:** performance regressions in solving are impossible to see in tests; `planChain`'s
  memo test and the flows' 10 s cap catch a hang, not a slowdown.

### 5.7 Phase 5: navigation intents and the goal-keyed chain

- **Goal:** one writer of place and chain; Calculator writes no address; App resets nothing.
- **Moves:** F7, M14, M15, M17, M11, M2 (pick), M5 (`nav.view`).
- **New/changed:** `Nav` write side (`commit`, wrappers, `options`, `view`, `cardKey`, `unavailable`,
  `showUnavailable`); `AppState` loses `chain`, `setChain`, `unavailable` and the reset in `setUi`; `links.ts`
  `applyLink(app, nav, link): Applied`, `linkOf(nav, seed)`; App's `previousGoal` and its `setChain` go; Calculator's
  `choose`/`openRecipe` become `nav.openGoal`/`openGoalById`/`openCustom` plus the phone fold; SearchBox, RecipePicker
  and MetalNav call `nav.openGoal`/`openPage` (one save per pick); `nav.setQuantity` uses `clampQuantity`.
- **Suppressions removed:** 24. Also gone: `selOf`, `browsePlace` (2.2.1), (`select.ts`'s re-export of `goals.ts` names stays until Phase 7, where MetalNav and RecipePicker stop importing
  them; see 5.4).
- **Tests:** unit `nav.test.ts` (write side): each wrapper's stored place, `options` and `linkOf`; a metal switch
  within a family gives the default options; a goal that leaves the address and comes back gets the default;
  hiding the card while the address goal stays keeps quantity and via; a
  custom recipe whose rules change gets the default (behaviour change B2, fails first); `openGoalById` keeps
  Favourites when asked and carries the quantity; `setQuantity` clamps; `via` checked against the new goal.
  Unit `links.test.ts`: existing cases with the new signature, plus `Applied` for an unknown id (nothing changes).
  Unit `nav.test.ts` also: opening a favourite of another metal from Favourites stores that goal's metal
  and stays on Favourites (C3, today's behaviour); a bare-address `applyLink` commits exactly once.
  Flows `chain-card.test.ts`: opening a material carries its count
  and keeps Favourites; `metal-pages.test.ts`: a favourite of another metal opened on Favourites, then the metal
  menu, shows that metal (C3); Back restores the previous quantity; `address-and-history.test.ts`: a pick is one history
  entry (no extra entry from a second save).
- **Gate:** verify, visual, e2e (real Back/Forward).
- **Size:** M–L, one to one and a half days. **Risk:** history behaviour (push vs replace) is the most fragile
  part; the address flows and e2e are the gate. `rewriteInPlace` stays until P6, unchanged.

### 5.8 Phase 6: the address writer and the shell

- **Goal:** App applies and writes the address without hidden flags; one title owner; the router belongs to the
  stores.
- **Moves:** F3 (rest), M5 (title), F15/M26 (router).
- **New/changed:** App `apply()` writes the canonical address with `replaceState` after an `ok`; the writer effect
  only pushes when the hash differs; `rewriteInPlace` removed; `state/router.svelte.ts` `createRouter()` in
  `Stores`, one `hashchange` listener in App, no synthetic event; Welcome and MenuDrawer use
  `useStores().router`; App owns `document.title`; the `LAYERS` row for the old router path goes.
- **Suppressions removed:** 2 (`document.title` in Calculator); the `one-address-writer` exception moves to
  `src/lib/state/router.svelte.ts`. The write guards are kept exactly (2.9).
- **Tests:** flow `address-and-history.test.ts`: "Back to an entry, pick another recipe, Back returns to that
  entry" and "a bare address is rewritten in place, Back leaves the app" (both exist in spirit; add what is
  missing first); one case per guard: the first visit stays on `#/welcome` (no rewrite), a seedless `#/` is not
  rewritten, an unknown recipe link is not rewritten, and after the welcome screen's seed the first written
  address replaces rather than pushes (the `inPlace` flag); flow `tab-title.test.ts`: the title with an unknown-recipe notice is the app title (B4);
  `first-visit.test.ts`/`menu.test.ts` cover welcome entry and exit. Browser module `tests/browser/state/
router.test.ts`: `navigate('welcome')` pushes one entry, leaving it from the app goes back.
- **Gate:** verify, e2e (real history).
- **Size:** S–M, half a day. **Risk:** history; the e2e Back/Forward specs gate it.

### 5.9 Phase 7: picker, search and metal views; prefs, theme and recent in ViewState

- **Goal:** the three browsing components render views; shown prefs are shared.
- **Moves:** M1, M2 (view), M3, M6, F11/M21, F12 (picker anvil, search metal note).
- **New/changed:** `data/view/picker.ts`, `search.ts` (`searchIndex` cached per frozen dataset and locale),
  `metals.ts`; `ViewState.metalsMain`, `favGrouped`, `theme`, `recent`, `addRecent`, `dispose`; `Nav.commit` calls
  `addRecent` (createNav gets the sink); Calculator's recent effect goes; MenuDrawer's theme copy goes; GithubStars
  follows `view.theme`; RecipePicker, SearchBox, MetalNav lose their data-root imports and pref copies.
- **Suppressions removed:** 12. Depends on P5 (its picks call `nav.openGoal`); it no longer may run before it.
- **Tests:** unit `tests/unit/data/view/picker.test.ts` (favourites by page, groups by metal, Making the metal
  order, input groups and categories, `pressed`), `search.test.ts` (empty field: Favourites then recent without
  duplicates, `recentFrom`; exact vs relaxed and `without`; metal rows; `here` from the page), `metals.test.ts`
  (Main keeps the open metal, counts, `current`). Flow `view-settings.test.ts`: Main/All in the drawer updates the
  sidebar (regression B5, fails first), the Favourites grouping, a theme pick redraws the star button. Browser module
  `tests/browser/state/view.test.ts`: `recent` follows a `storage` event for its key, `addRecent` moves an id to the
  front and caps at eight, `theme` writes the key and `data-theme`. Unit `nav.test.ts` (P6 added the two cases against the deferred no-op sink; P7 replaces that no-op with `ViewState.addRecent` and deletes `deferredRecentWriter`): "openGoal calls the recent writer"; `commit` to a goal card calls
  `addRecent`, a custom card does not, and a goal card after a custom one still does (B9, regression, fails first
  against today's `!ui.custom` rule); flow `search-flow.test.ts`: after a custom recipe was opened, opening an item
  puts it in Recent (B9); a reload with a bare address adds the restored goal (kept behaviour). Tooling: `index.html` reads `THEME_KEY`. Existing component tests of RecipePicker,
  SearchBox and MetalNav keep passing; trim cases that now duplicate unit tables (display contracts stay).
- **Gate:** verify, visual, search-eval unchanged.
- **Size:** M, a day. **Risk:** subtle row order differences; the component tests and search-eval pin them.

### 5.10 Phase 8: forms and policies

- **Goal:** the last core imports leave components; the last components lose their core imports (the ratchet becomes a ban in Phase 9).
- **Moves:** M4 (CustomRecipe, PackSwitch, Welcome, MenuDrawer), F12 (seed form, seed by value), M10.
- **New/changed:** `data/view/custom.ts`, `data/view/pack.ts`, `SeedForm.svelte`, `AppState.checkSeed`,
  `AppState.seedByValue`, `registry.ts` `savedSourceId`, `createDatasetState(saved)`.
  `Nav.goalById` leaves Nav for `data/view/custom.ts` when CustomRecipe's known-id check moves here.
- **Suppressions removed:** 5.
- **Tests:** unit `custom.test.ts` (`slotsOf` through `parseRule`, `checkCustom` invalid/known/ok, D1 (b)), unit
  `pack.test.ts` (`packNote`), unit `registry.test.ts` (`savedSourceId`); browser module `app-state.test.ts`
  (`checkSeed`, `seedByValue`); component `SeedForm.test.ts` replaces the seed-form cases of the Welcome and menu
  flows (keep one flow case each that the form is there); existing `CustomRecipe.test.ts`, `PackSwitch.test.ts`
  keep passing.
- **Gate:** verify.
- **Size:** S–M, half a day. **Risk:** low.

### 5.11 Phase 9: modal presence and the wake-lock note; the baseline reaches zero and is locked

- **Goal:** no component finds the modal or the menu button through the DOM; one inert mechanism.
- **Moves:** M9, F15 (wake lock, documentation only).
- **New/changed:** `state/modal.svelte.ts`, `Stores.modal`; MenuDrawer and SideDrawer call `modal.enter()` on
  mount; App inerts `.behind` while `modal.open`; SideDrawer keeps the move to `<body>` but drops its own sibling
  inert; Header passes its button to `onmenu`, App hands it to MenuDrawer as `opener`; SearchBox reads
  `modal.open`, and Header no longer needs `document.querySelector` for it (MenuDrawer's opener likewise). Last
  step: `eslint-suppressions.json` deleted, `KNOWN_EDGES` emptied, `suppressions.test.ts` asserts both stay so; the
  skill drops every "until P<n>" note.
- **Suppressions removed:** 4 (SideDrawer `inert` 2, `document.querySelector` in SearchBox and MenuDrawer), to zero.
- **Tests:** layout or flow: Ctrl+K is ignored while the metal drawer and while the menu is open (flow
  `search-flow.test.ts`); focus returns to the opener (flow `menu.test.ts`, exists); the page behind the drawer is
  inert (flow `metal-pages.test.ts`, assert a button behind it is not focusable by Tab).
- **Gate:** verify, e2e (axe), visual; verify with no suppressions file and an empty `KNOWN_EDGES`.
- **Size:** S, two to three hours. **Risk:** focus handling on touch screens; the e2e phone project covers it.

### 5.12 Intended behaviour changes (all of them)

| #   | Phase | Change                                                                                                                                         | Why                                           |
| --- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| B1  | P1    | A query with punctuation between words ("кирка,медь") relaxes like one with spaces                                                             | F10 bug                                       |
| B2  | P5    | A custom recipe whose rules change under the same id starts at quantity 1                                                                      | F7 bug (the card is a new plan)               |
| B3  | P5    | A metal switch within a family renders the new goal once, with the default quantity (no intermediate render with the old one)                  | F7 bug, invisible except for one flush        |
| B4  | P6    | While the unknown-recipe notice shows, the tab title is the app's title, not the previous goal's                                               | M5; the card is hidden then                   |
| B5  | P7    | Main/All in the drawer updates the sidebar at once; the Favourites grouping is shared the same way                                             | F11 bug                                       |
| B8  | P7    | The search panel's Recent list updates while it is open when another tab opens an item (today it is read when the panel opens)                 | M3: one reactive owner                        |
| B9  | P7    | Recent keeps updating after a custom recipe was opened (today `Calculator.svelte:30` skips every goal once `ui.custom` is set, which persists) | bug (coordinator call); regression test in P7 |
| B10 | P7 | Main/All metals, Favourites grouping, theme and the work bar's look follow other tabs live. Hit order is read at start and stays local to the tab. | ViewState owns shown prefs; another tab must never clear hit marks or reset a plan in progress |
| B6  | P5    | A pick stores the metal page as `group: 'tool'` (was `'armor'`/`'part'` after some picks); no format change, every build reads both            | M17; not visible                              |
| B7  | P8    | The welcome form asks to confirm a duplicate seed, as the menu does (possible only when seeds exist but none is active)                        | one `SeedForm`                                |

Nothing else changes for the user. In particular: the address format, the stored document, history entries per
pick (one), the Favourites selection reset on opening Favourites, the alert rules (D3 (a)) and the per-tab pack
(D2 (a)) stay as they are.

### 5.13 Order and dependencies

```
P0 ─▶ P1 ─▶ P2 ─▶ P3 ─▶ P4 ─▶ P5 ─▶ P6
                                 └──▶ P7 (needs P5's intents, P3's Nav.page, P2's frozen caches)
      P1 ─────────────────────────▶ P8 (independent after P1)
      P0 ─────────────────────────▶ P9 (its moves any time after P0; its lock step last, after P1–P8)
```

P9's lock step runs only when every other entry is gone; if P9's moves ship earlier, the lock ships as its own
small commit at the end.

---

## 6. Risks and open questions

**Risks** (decided, with mitigation): history handling in P5/P6 (e2e Back/Forward gate, one phase each); search
order in P1/P7 (search-eval and quality tests); a reviewer approving a snapshot diff that widens `data/view` or an
edge (G15, G1: the diff is small and named); count-based suppressions allow a same-rule swap inside one file until
P9 (4.3 point 2 forbids it; `KNOWN_EDGES` is exact for imports).

**Coordinator calls** (round 2, recorded): the search prefers the browsed metal only on a metal page, as today
(I8); B9, Recent after a custom recipe, is a bug fix, and a bare-address reload keeps adding the restored goal
(I10); a goal opened on Favourites stores its own metal, as today (C3); P6 keeps today's address-write guards (I9);
the guard list of 4.1 (type/value graph edges, no inline config, wider scopes, per-method writers, markup and
`location.*` address writes, `document.title`, aliases, `isPathIgnored`, the `prefs` layer) and its measurement
(Appendix A, 128).

**My calls** (owner may overturn): no branded types (4.4); `data/view/` as a sub-layer instead of a list of
allowed names; `Nav` as a store instead of intents taking `(app, d)` (the review's `navigation.ts`): it also owns
the decoded reads and the chain, so a component never sees `app.ui`; hit marks stay in ChainCard (moving them to
state would keep them across a trip to the welcome screen, a behaviour change); `MAX_QUANTITY` lives in
`core/chain.ts`, not `share.ts`; B2, B4 and B7 above.

**Questions only the owner can decide:**

**Owner answers (2026-12-29):** Q1 — "Protect Main" is active for `main`, requires an up-to-date pull request with `build`, `visual`, `coverage`, `audit` and `dependency-review`, and allows no bypass; release tags `v*` cannot be moved or deleted. Q2 — four
releases as recommended: P0–P3, P4–P6, P7, P8–P9. Q3 — the coordinator's call: unify the seed form fully (the
welcome screen gains the duplicate confirmation, B7).

- **Q1.** Require the `build` (and `visual`) check in branch protection for `main`? Without it a direct push with
  red guards still lands in `main` (the deploy stays blocked). It is the only hard stop the plan cannot install.
- **Q2.** Release cadence. Recommended: group by what the user sees, four releases: P0–P3 (guards and invisible
  data work), P4–P6 (card and address), P7 (browsing views, B5, B8, B9), P8–P9 (forms, modal, the lock). The
  alternative is one release per phase (ten, as the `release` skill does today).
- **Q3.** B7: unify the seed form fully (the welcome screen gains the duplicate confirmation), or keep the welcome
  form without it through a `SeedForm` prop?

---

## Appendix A: `eslint.arch.js` (authoritative, measured)

This appendix preserves the original measured P0 candidate. The repository `eslint.arch.js` is authoritative
for the shipped guards, including the release-1 hardening described in section 4.1 and tested by the policy cases.

Phase 0 adds two selectors to this text, as 4.1 says: `window.document.title` in `arch/app-only-dom` and a
computed `['dataset']` read in `arch/no-dataset-read`. Neither changes the baseline. The file in the repository is
the authority from Phase 0 on.

Copied verbatim from the measured candidate; P0 commits it as `eslint.arch.js` and reads `PACKAGES` from the
repository's `package.json` (the `ARCH_PKG` variable exists only for the scratch measurement). 4.1 describes it;
where the two differ, this text wins and 4.1 is fixed.

```js
// eslint.arch.js: the layer table and the architecture rules (docs/superpowers/specs/2026-12-29-target-architecture.md).
import fs from 'node:fs'
import path from 'node:path'
import comments from '@eslint-community/eslint-plugin-eslint-comments'

const ROOT = import.meta.dirname
const PKG = JSON.parse(fs.readFileSync(process.env.ARCH_PKG ?? path.join(ROOT, 'package.json'), 'utf8'))
/** Bare specifiers must name a package of package.json (no path aliases such as $lib/…). */
export const PACKAGES = new Set([
  ...Object.keys(PKG.dependencies ?? {}),
  ...Object.keys(PKG.devDependencies ?? {}),
])
const EXT = /\.(svelte\.ts|svelte\.js|ts|js|svelte)$/

/** Every file under src/ belongs to exactly one layer; the first match wins. */
export const LAYERS = [
  ['paraglide', 'src/lib/paraglide/'],
  ['core', 'src/lib/core/'],
  ['view', 'src/lib/data/view/'],
  ['data', 'src/lib/data/'],
  ['state', 'src/lib/state/'],
  ['i18n', 'src/lib/i18n/'],
  ['share', 'src/lib/share.ts'],
  ['components', 'src/lib/components/'],
  ['routes', 'src/routes/'],
  ['app', 'src/App.svelte'],
  ['main', 'src/main.ts'],
  ['prefs', 'src/lib/prefs.ts'],
  ['prefs', 'src/lib/theme.ts'],
  // browser glue, one by one so a new root file has to be classified (the router moved to state/ in P6)
  ...['github', 'platform', 'offscreen', 'wake-lock', 'version'].map((f) => [
    'platform',
    `src/lib/${f}.ts`,
  ]),
]
/** Layers a layer may import values (and types) from. */
export const ALLOWED = {
  core: ['core'],
  data: ['core', 'data'],
  view: ['core', 'data', 'view'],
  share: ['core', 'share'],
  state: ['core', 'data', 'share', 'state', 'platform', 'prefs'],
  i18n: ['core', 'view', 'paraglide', 'i18n'],
  platform: ['core', 'platform'],
  prefs: ['core', 'prefs'],
  components: ['view', 'state', 'i18n', 'paraglide', 'components', 'platform'],
  routes: ['view', 'state', 'i18n', 'paraglide', 'components', 'platform'],
  app: ['view', 'state', 'share', 'i18n', 'paraglide', 'components', 'routes', 'platform'],
  main: ['app', 'platform', 'prefs'],
}
/** Layers a layer may import types only from. */
export const TYPE_ONLY = {
  components: ['core', 'data', 'prefs'],
  routes: ['core', 'data', 'prefs'],
  app: ['core', 'data', 'prefs'],
  i18n: ['data', 'state'],
  platform: ['state'],
}
/** Packages a layer may not import (any subpath). */
const BARE = {
  svelte: ['core', 'data', 'view', 'share', 'prefs'],
  zod: ['core', 'view', 'share', 'state', 'i18n', 'platform', 'prefs', 'components', 'routes', 'app', 'main'],
}

export const relOf = (abs) => path.relative(ROOT, abs).split(path.sep).join('/')
export const layerOf = (abs) => {
  const rel = relOf(abs).replace(EXT, '')
  return LAYERS.find(([, p]) => (p.endsWith('/') ? rel.startsWith(p) : rel === p.replace(EXT, '')))?.[0]
}
export const pkgOf = (spec) =>
  spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]
/** An import is type-only when the declaration says so or every specifier does. */
export const isTypeOnly = (n) =>
  n.importKind === 'type' ||
  n.exportKind === 'type' ||
  (n.specifiers?.length > 0 && n.specifiers.every((s) => s.importKind === 'type' || s.exportKind === 'type'))

const layers = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      layer:
        "{{from}} may not import {{kind}} from {{to}} ('{{spec}}'): the table is in eslint.arch.js, the why in .claude/skills/app-architecture/SKILL.md",
      bare: "{{from}} may not import '{{spec}}' (AGENTS.md rule 4)",
      alias: "'{{spec}}' is neither relative nor a package of package.json: no path aliases",
      unclassified: '{{file}} is in no layer: add it to LAYERS in eslint.arch.js',
    },
  },
  create(context) {
    const from = layerOf(context.filename)
    if (!from) {
      if (relOf(context.filename).startsWith('src/'))
        return {
          Program: (node) =>
            context.report({ node, messageId: 'unclassified', data: { file: relOf(context.filename) } }),
        }
      return {}
    }
    const check = (node, spec, typeOnly) => {
      if (typeof spec !== 'string') return
      if (!spec.startsWith('.')) {
        const pkg = pkgOf(spec)
        if (!PACKAGES.has(pkg)) return context.report({ node, messageId: 'alias', data: { spec } })
        if (BARE[pkg]?.includes(from)) context.report({ node, messageId: 'bare', data: { from, spec } })
        return
      }
      const to = layerOf(path.resolve(path.dirname(context.filename), spec))
      if (!to || ALLOWED[from].includes(to)) return
      if (typeOnly && TYPE_ONLY[from]?.includes(to)) return
      context.report({
        node,
        messageId: 'layer',
        data: { from, to, spec, kind: typeOnly ? 'types' : 'values' },
      })
    }
    return {
      ImportDeclaration: (n) => check(n, n.source.value, isTypeOnly(n)),
      ExportNamedDeclaration: (n) => n.source && check(n, n.source.value, isTypeOnly(n)),
      ExportAllDeclaration: (n) => check(n, n.source.value, n.exportKind === 'type'),
      ImportExpression: (n) => n.source.type === 'Literal' && check(n, n.source.value, false),
    }
  },
}

/** One rule per invariant, each its own id (no-restricted-syntax options replace, never merge, across objects). */
const selectorRule = (message, selectors) => ({
  meta: { type: 'problem', schema: [] },
  create: (context) =>
    Object.fromEntries(selectors.map((s) => [s, (node) => context.report({ node, message })])),
})
const SKILL = '(.claude/skills/app-architecture/SKILL.md)'

/** Methods that change shared state, and the only files that may call them. */
export const WRITERS = {
  setUi: ['src/lib/state/nav.svelte.ts'],
  setChain: [], // removed in P5; listed so it cannot return
  setSourceId: ['src/lib/state/dataset.svelte.ts'],
  commit: ['src/lib/state/nav.svelte.ts', 'src/lib/state/links.ts'],
  showUnavailable: ['src/lib/state/links.ts'],
}
const stateWriters = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const rel = relOf(context.filename)
    const msg = (name) =>
      `${name} may only be called from ${WRITERS[name].join(', ') || 'nowhere (being removed)'} ${SKILL}`
    return {
      'CallExpression > MemberExpression.callee'(node) {
        const name = node.property.name ?? node.property.value
        if (Object.hasOwn(WRITERS, name) && !WRITERS[name].includes(rel))
          context.report({ node, message: msg(name) })
      },
      "AssignmentExpression > MemberExpression.left[property.name='unavailable']"(node) {
        context.report({ node, message: `unavailable is set through nav.showUnavailable ${SKILL}` })
      },
    }
  },
}

const arch = {
  rules: {
    layers,
    'state-writers': stateWriters,
    'one-address-writer': selectorRule(`Only App.svelte writes the address: open it through Nav ${SKILL}`, [
      "AssignmentExpression > MemberExpression.left[property.name=/^(hash|href|search|pathname)$/]:matches([object.name='location'], [object.property.name='location'])",
      "AssignmentExpression > Identifier.left[name='location']",
      "AssignmentExpression > MemberExpression.left[property.name='location']",
      'CallExpression[callee.property.name=/^(pushState|replaceState)$/]',
      "CallExpression[callee.property.name=/^(assign|replace)$/]:matches([callee.object.name='location'], [callee.object.property.name='location'])",
      // markup links into the calculator; "#/" (home) and "#/welcome" are not calculator state
      "SvelteAttribute[key.name='href'] > SvelteLiteral[value=/^#\\/(?!$|welcome$)/]",
    ]),
    'app-only-dom': selectorRule(`Only App.svelte sets the tab title, the page language and inert ${SKILL}`, [
      "SvelteElement[name.name='svelte:head'] SvelteElement[name.name='title']",
      "SvelteAttribute[key.name='inert']",
      "AssignmentExpression > MemberExpression.left[property.value='title'][object.name='document']",
      "CallExpression[callee.property.name='setAttribute'][callee.object.property.name='documentElement'] > Literal.arguments:first-child[value='lang']",
      "AssignmentExpression > MemberExpression.left[property.name='title'][object.name='document']",
      "AssignmentExpression > MemberExpression.left[property.name='title'][object.property.name='document']",
      "AssignmentExpression > MemberExpression.left[property.name='lang'][object.property.name='documentElement']",
      "CallExpression[callee.property.name=/^(setAttribute|toggleAttribute|removeAttribute)$/] > Literal.arguments:first-child[value='inert']",
    ]),
    'no-document-query': selectorRule(
      `Components read app state from the stores, not the DOM or storage ${SKILL}`,
      [
        "CallExpression[callee.object.name='document'][callee.property.name=/^(querySelector|querySelectorAll|getElementsByClassName)$/]",
        'Identifier[name=/^(localStorage|sessionStorage)$/]',
      ],
    ),
    'decode-in-select': selectorRule(
      `Decode and encode the page and the selection in data/select.ts ${SKILL}`,
      [
        "BinaryExpression[operator=/^[!=]==?$/] > MemberExpression[property.name='group'][object.property.name='ui']",
        "CallExpression[callee.property.name='startsWith'] > Literal.arguments[value=/^(recipe|family):$/]",
        'TemplateLiteral > TemplateElement.quasis:first-child[value.raw=/^(recipe|family):$/]',
      ],
    ),
    'no-raw-ui': selectorRule(`Read the page and the selection from Nav, never the stored ui ${SKILL}`, [
      "MemberExpression[property.name='ui']",
      "MemberExpression[computed=true][property.value='ui']",
      "ObjectPattern > Property[key.name='ui']",
    ]),
    'no-dataset-read': selectorRule(
      `Components render views; the dataset reaches them only as an argument ${SKILL}`,
      ["MemberExpression[property.name='dataset']:not([object.property.name='documentElement'])"],
    ),
    'no-dataset-scan': selectorRule(
      `Pass the dataset to a data/view function; do not read it here ${SKILL}`,
      ["MemberExpression[object.name='dataset']"],
    ),
    'one-tokeniser': selectorRule(`Split and normalise words with core/search.ts words() ${SKILL}`, [
      "CallExpression[callee.property.name='split'] > Literal.arguments[regex]",
      "CallExpression[callee.property.name='split'] > Literal.arguments[value=/^\\s+$/]",
      "CallExpression[callee.property.name='match'] > Literal.arguments[regex]",
    ]),
    'no-ui-as-game-name': selectorRule(`UI text is not a LocalizedName (AGENTS.md rule 2) ${SKILL}`, [
      "Property[key.name=/^(en|ru)$/] > CallExpression.value[callee.object.name='m']",
    ]),
  },
}

const SRC = 'src/**/*.{js,ts,svelte}'
const UI = ['src/lib/components/**/*.{js,ts,svelte}', 'src/routes/**/*.{js,ts,svelte}']
export default [
  {
    files: [SRC],
    ignores: ['src/lib/paraglide/**'],
    plugins: { arch, '@eslint-community/eslint-comments': comments },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'arch/layers': 'error',
      'arch/state-writers': 'error',
      'arch/one-address-writer': 'error',
      'arch/app-only-dom': 'error',
      'arch/decode-in-select': 'error',
      'arch/no-ui-as-game-name': 'error',
      // no inline config (/* eslint … */, /* global */, /* eslint-env */); only eslint-disable-next-line, and never for arch/*
      '@eslint-community/eslint-comments/no-use': ['error', { allow: ['eslint-disable-next-line'] }],
      '@eslint-community/eslint-comments/no-restricted-disable': ['error', 'arch/*'],
    },
  },
  {
    files: ['src/App.svelte', 'src/lib/state/router.svelte.ts'],
    rules: { 'arch/one-address-writer': 'off' },
  },
  { files: ['src/App.svelte'], rules: { 'arch/app-only-dom': 'off' } },
  { files: ['src/lib/data/select.ts'], rules: { 'arch/decode-in-select': 'off' } },
  {
    files: [...UI, 'src/App.svelte', 'src/lib/state/**/*.{js,ts}'],
    ignores: [
      'src/lib/state/nav.svelte.ts',
      'src/lib/state/links.ts',
      'src/lib/state/app-state.svelte.ts',
      'src/lib/state/storage.ts',
    ],
    rules: { 'arch/no-raw-ui': 'error' },
  },
  { files: UI, rules: { 'arch/no-dataset-scan': 'error', 'arch/no-document-query': 'error' } },
  { files: ['src/lib/components/**/*.{js,ts,svelte}'], rules: { 'arch/no-dataset-read': 'error' } },
  { files: ['src/lib/data/**/*.{js,ts}', ...UI], rules: { 'arch/one-tokeniser': 'error' } },
]
```

## Appendix B: review dispositions (`docs/superpowers/specs/2026-12-29-target-architecture/spec-review.md`)

- C1 → fixed: G1b records file → file edges with a type/value kind; `KNOWN_EDGES` is the 42 value edges, exact.
- C2 → fixed: `eslint-comments/no-use` allows only `eslint-disable-next-line`; `no-restricted-disable` bans it for
  `arch/*` (G13; probe cases pass).
- C3 → fixed: `placePatch(page, sel, goal?)` stores the goal's metal on Favourites, Other or a kept page; an explicit metal page keeps its own metal; unit and
  flow cases in P3/P5.
- I1 → fixed: 4.1 is Appendix A verbatim, re-measured (109 → 128).
- I2 → fixed: `.js`/`.svelte.ts` scopes, per-method writer files, unclassified files reported, G13b
  (`isPathIgnored`).
- I3 → fixed: `no-dataset-read` matches any `.dataset` in components; `no-dataset-scan` bans member access on a
  `dataset` prop in components and routes.
- I4 → fixed: `prefs` is a layer (2.6, 2.10); the name list and `no-pref-copy` are gone.
- I5 → fixed: aliases, markup `href`, `location.*` forms, `document.title`, `lang`, `inert`, `document.query*`
  are guarded; what remains is named in 4.1.
- I6 → fixed: `select.ts` re-exports the moved names until P5/P7 (5.4).
- I7 → fixed: `selOf`/`browsePlace` stay until P5.
- I8 → fixed (coordinator call): browsed-metal preference only on a metal page, today's behaviour.
- I9 → fixed: today's guards spelled out, a `$state` `inPlace` flag, one flow case per guard (2.9, 5.8).
- I10 → fixed: B8 kept; B9 added (custom-recipe bug); `applyLink` commits once, so a reload still adds.
- I11 → fixed: `entries.ts` uses `selKey` from P3; template-literal encodes are a lint error.
- m1 → fixed (principle 1). m2 → fixed (`cardTitle`). m3 → fixed (browser module). m4 → fixed
  (`DatasetBuilder.json()`). m5 → fixed (script flags pinned; "in the commit message"). m6 → fixed (computed `ui`,
  whitespace split and `.match` are now caught; the destructured setter and a regex variable are named residuals).
  m7 → fixed (`go` → `commit`). m8 → fixed (`appState.seed.value`). m9 → fixed (P7 after P5, diagram).
- m10 → partly fixed: one baseline module (`arch-baseline.ts`) holds the counts and the edges, so a phase edits two
  files; grouped releases recommended in Q2 (four, by what the user sees, not the reviewer's three pairs).
  Rejected: dropping `data/view/pack.ts` and the `names.ts` facade, because without them components would need a
  value import from `data`, against the fixed type-only ruling.
- Completeness (§2.14, §2.12) → fixed: rows added in section 3.
