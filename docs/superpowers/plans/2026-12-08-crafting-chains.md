# Crafting Chains Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the crafting chain the calculator's card: pick any anvil recipe or weld result as a goal and see every step from the ingot to it, with targets, hit tiles, quantity, variants and a bill of materials.

**Architecture:** The Python generator ships welds, canonical item ids, an item table and metal-by-input (dataset schema 2). A pure core module walks a producer graph to a goal. The data layer maps the dataset into that graph and into display rows; new Svelte components render the full chain card, the hit tiles and the compact sticky view. Quantity and variants live in the address only.

**Tech Stack:** Svelte 5 (runes), TypeScript strict, Zod, Paraglide, Vitest (unit + browser), Playwright, Python 3 unittest.

**Spec:** `docs/superpowers/specs/2026-12-08-crafting-chains-design.md` (read it first). Mockups: `docs/superpowers/specs/assets/2026-12-08-crafting-chains/chain-mockup.html` and `hit-tile.html` (grid mode 2).

**Reference code:** branch `worktree-agent-aaf20cdec871e52b2` (spike A) has working versions of the generator changes, `src/lib/core/chain.ts`, a Zod v2 schema and fixtures. Read it with `git show worktree-agent-aaf20cdec871e52b2:<path>`; port what fits, do not merge the branch. Branch `worktree-agent-a18b459fb019d678e` (spike B), `tools/datagen/chains.py` class `Canon`, has the narrowest-tag-first canonicalisation.

## Global Constraints

- AGENTS.md rules 1–9 apply to every task: no hardcoded UI strings (keys in `messages/en.json` and `messages/ru.json`), game names only from the dataset, data only through `DataSource`, `src/lib/core` pure, every bug fix with a regression test, `public/data/` only regenerated, `StoredState` unchanged (no new `version`), English in code and docs, no horizontal overflow at 360 px, touch targets ≥ 44×44 px, nothing hover-only.
- Regenerate data only with: `python3 tools/datagen/generate.py --instance /home/d3i0/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances/TerraFirmaGreg-Modern/minecraft --pack-version 0.13.19 --generated-at <the generatedAt currently in public/data/0.13.19/dataset.json>`.
- There is no "current step": nothing in the UI highlights, moves or advances because of marked hits.
- Every forging keeps its own target `computeTarget(seed, recipeId)`; plans are never merged.
- Before each commit: `npm run verify` passes (and `python3 -m unittest discover -s tools/datagen/tests -v` for generator tasks).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A step with no hit plan** (`solve` returns null for its target and rules): that step shows the existing "no plan" message inline; every other step still renders. Test in Task 8.
2. **A bad address**: `n=0`, `n=-3`, `n=abc`, `n=100000`, `via=` naming an unknown or unrelated producer. Expected: `n` outside 1…999 or not an integer is ignored (quantity 1); unknown `via` entries are dropped. Test in Task 6.
3. **A loop or dead end in the data** (an item that is its own ancestor, an input nothing makes and that is not an ingot, a `#tag` with no items): the chain still ends; the dead end appears in the bill by its item name. Test in Task 4.
4. **Long Russian names at 360 px** ("Недоделанный нагрудник", "Слиток высокоуглеродистой чёрной стали") in step headers, weld rows and the bill: they ellipsize or wrap inside their card, no horizontal overflow. Test in Task 8.
5. **Old addresses**: `#/m/andesite?seed=…` (page removed) opens the first metal; `#/r/tfc:anvil/wrought_iron_from_bloom` (now on Wrought Iron) opens on its new page. Test in Task 6.

---

### Task 1: Generator — welds, canonical items, item table

**Files:**
- Modify: `tools/datagen/extract.py`, `tools/datagen/generate.py`
- Test: `tools/datagen/tests/test_extract.py`

**Interfaces:**
- Produces (Python): `load_weld_recipes(export_dir) -> dict[str, dict]`; class `Items(tags, materials, produced)` with `canon(item)`, `canon_input(input_json)`, `metal(item)`, `form(item)`; `build_dataset(..., tags=None, welds=None)` returning `schema: 2` with `welds` and `items` (shapes in Task 3).
- Canonical rule: union items over forge material tags (`FORM_TAG`, `TAG_KINDS`), processing tags **from the fewest members to the most** (spike B) so `forge:ingots/any_bronze` never merges distinct metals; the canonical member is the one a recipe outputs, then `gtceu:`, then `tfc:`, then alphabetical (spike A `Items.rank`).

- [ ] **Step 1: Write the failing tests** in `test_extract.py`:
  - `test_weld_recipes_loaded`: a fixture export with one `tfc:welding` json (`gtceu:wrought_iron_plate` ×2 → `gtceu:double_wrought_iron_plate`) → `load_weld_recipes` returns it under `tfc:welding/wrought_iron_doubleplate`.
  - `test_tag_input_links_to_producer`: anvil recipe A outputs `gtceu:wrought_iron_plate`; recipe B takes `{"tag": "forge:sheets/wrought_iron"}` whose members are `["tfc:metal/sheet/wrought_iron", "gtceu:wrought_iron_plate"]` → `B.input.item == "gtceu:wrought_iron_plate"` and `B.input.tag == "forge:sheets/wrought_iron"`.
  - `test_any_bronze_does_not_merge_metals`: tags `forge:ingots/bronze=[tfc:metal/ingot/bronze]`, `forge:ingots/bismuth_bronze=[tfc:metal/ingot/bismuth_bronze]`, `forge:ingots/any_bronze=[both]` → `canon` keeps the two ingots distinct.
  - `test_items_table`: every `input.item`, `output.item` and weld input/output appears in `items` with `name`; ingots carry `metal` and `form: "ingot"`; material items carry `kind` (the localized form name from `KINDS`, e.g. `{"en": "Plate", "ru": "Пластина"}`).
  - `test_welds_in_dataset`: `welds[0] == {"id", "inputs": [{"item","name","icon"?,"kind"?}×2], "output": {"item","name","count","icon"?}, "tier", "group", "family"?, "metal"?}` with canonical ids.
- [ ] **Step 2:** Run `python3 -m unittest discover -s tools/datagen/tests -v` → the new tests FAIL.
- [ ] **Step 3: Implement.** Port `load_recipes`/`load_weld_recipes`, `Items` (with the narrowest-tag order) and the welds/items output from spike A; weld group: `armor` for `helmet|chestplate|greaves|boots` finished items (extend `GROUP_ARMOR` to match `/(helmet|chestplate|greaves|boots)/<metal>$` outputs), `tool` for `shears`, else `part`. Weld families: group weld ids with `group_families` (template from the metal in the id, ≥ 2 metals), family keys prefixed as anvil ones are (`slug(template)`), appended to `families` with a localized name taken from the representative member's output name with the metal removed (as anvil families do). `generate.py` passes `X.load_weld_recipes(export)` and prints the weld and item counts.
- [ ] **Step 4:** Run the generator tests → PASS.
- [ ] **Step 5: Commit** `feat(datagen): welds, canonical item ids and the item table`.

### Task 2: Generator — metal by input

**Files:**
- Modify: `tools/datagen/extract.py`
- Test: `tools/datagen/tests/test_extract.py`

**Interfaces:**
- Consumes: `Items` from Task 1.
- Produces: `recipe_metal(rid)` inside `build_dataset` (spike A): input's metal, else output's (metals only), else that of the recipe its output feeds, else (families only) the metal in the id. `INPUT_METAL` removed. `group_families(recipes, keys, metal_fn)` places each member under its real metal.

- [ ] **Step 1: Write the failing tests:**
  - `test_flask_files_under_wrought_iron`: `waterflasks:anvil/unfinished_iron_flask` with input tag `forge:sheets/wrought_iron` → `metal == "wrought_iron"`.
  - `test_bars_overlay_under_wrought_iron`: `tfg:anvil/createdeco_iron_bars_overlay` with input `forge:ingots/wrought_iron` → `wrought_iron`.
  - `test_andesite_recipes_under_tin_alloy`: `tfg:anvil/create_andesite_bars` with input `forge:ingots/tin_alloy` → `tin_alloy`, and no metal `andesite` in `metals`.
  - `test_bloom_under_wrought_iron`: raw bloom → refined bloom → `gtceu:wrought_iron_ingot` → both bloom recipes `metal == "wrought_iron"`.
  - Update the existing iron/bloom expectations in `test_extract.py` that assumed `INPUT_METAL`.
- [ ] **Step 2:** Run → new tests FAIL.
- [ ] **Step 3:** Implement as in spike A's `recipe_metal`; welds get metal the same way from their inputs.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `fix(datagen): a recipe sits under the metal it is made from` (this is a bug fix: the tests above are its regression tests).

### Task 3: Dataset schema 2 in the app, regenerated data

**Files:**
- Modify: `src/lib/data/schema.ts`, `tests/fixtures/datasets.ts`, `tests/unit/data/schema.test.ts`, `tests/unit/data/bundled-dataset.test.ts`, `tests/unit/data/bundled.test.ts`
- Regenerate: `public/data/0.13.19/dataset.json`, `public/data/0.13.19/icons.png`

**Interfaces:**
- Produces (TypeScript, `schema.ts`):
  - `input` of a recipe gains optional `tag: string`.
  - `WeldSchema`: `{ id: string; inputs: [WeldInput, WeldInput]; output: { item; name; count; icon? }; tier; family?; metal?; group: Group }` where `WeldInput = { item; name: LocalizedName; icon?; kind?: LocalizedName }`.
  - `ItemSchema`: `{ name: LocalizedName; icon?; metal?; form?: string; kind?: LocalizedName }`.
  - Dataset: `schema: z.literal(2)`, `welds: Weld[]`, `items: Record<string, Item>`; superRefine checks weld `family`/`metal` known and every icon inside the atlas.
  - Types: `Weld`, `Item`, `Goal = Recipe | Weld`, `isWeld(g: Goal): g is Weld` (`'inputs' in g`).
  - Fixtures: `minimalDataset()` becomes schema 2 with `welds: []` and `items` for its items; new `chainDataset()`: copper-free wrought iron set with ingot, double ingot (weld), plate (forge from double ingot, rules `hit_last,hit_second_last,hit_third_last`), double plate (weld), shield (forge from double plate), unfinished chestplate (forge from double plate), chestplate (weld unfinished chestplate + double plate), rod (forge ingot → 2), bolt from ingot (×8) and bolt from rod (×4), raw bloom → refined bloom → wrought iron ingot. Later tasks use it.

- [ ] **Step 1: Write the failing tests:** `schema.test.ts`: a v2 dataset with a weld whose family is unknown fails with `unknown family`; `chainDataset()` parses. `bundled-dataset.test.ts`: in the bundled data, `waterflasks:anvil/unfinished_iron_flask`, both `createdeco_iron_bars_overlay` recipes and both bloom recipes have `metal === 'wrought_iron'`; no metal `andesite`; `welds.length >= 160`; weld `tfc:welding/wrought_iron_chestplate` exists with `group === 'armor'` and `metal === 'wrought_iron'`.
- [ ] **Step 2:** Run `npm run test:unit` → FAIL.
- [ ] **Step 3:** Implement the schema; regenerate the data with the Global Constraints command.
- [ ] **Step 4:** Run `npm run verify` → PASS (fix callers broken by `schema: 2` only where the type demands it; `chainOf` stays until Task 5).
- [ ] **Step 5: Commit** `feat(data): dataset schema 2 with welds and items; regenerate 0.13.19`.

### Task 4: Core — the chain to a goal

**Files:**
- Create: `src/lib/core/chain.ts`
- Test: `tests/unit/core/chain.test.ts`

**Interfaces:**
- Produces:
```ts
export interface Producer { kind: 'forge' | 'weld'; id: string; inputs: string[]; output: string; count: number; metal?: string }
export interface ItemInfo { metal?: string; form?: string }
export interface Graph { producers: Map<string, Producer[]>; items: Record<string, ItemInfo> }
export interface ChainOptions { quantity?: number; via?: string[] } // via: producer ids chosen instead of the default
export interface ChainStep {
  producer: Producer
  times: number         // runs
  made: number          // times × producer.count
  spare: number         // made − needed
  options: Producer[]   // same-metal producers of this step's output, chosen one included; length > 1 → switch. Always [] for the goal.
}
export interface Chain { steps: ChainStep[]; materials: { item: string; count: number }[]; welds: number; forgings: number }
export function buildGraph(producers: Producer[], items: Record<string, ItemInfo>): Graph
export function chainTo(g: Graph, goal: Producer, opts?: ChainOptions): Chain
```
- Rules (from the spec):
  - **Base item:** `form === 'ingot'` with a `metal`, or an item with no producer. Exception: when `items[goal.output].form === 'ingot'`, ingots that have a producer are expanded too (stop at ingots nothing makes).
  - **Default producer per item:** minimise per unit of output, lexicographically, `(base items consumed, anvil actions)` where a forging weighs 2 and a weld 1; compare with a 1e-9 tolerance; data order on a tie. Per unit, so it never depends on `quantity`. A producer whose inputs include an item already on the current path is skipped (loops).
  - **via:** for an item whose producers include an id in `via` (same metal), that producer is used instead of the default.
  - **Quantity:** `times(goal) = quantity ?? 1`; demand flows back: `times = ceil(needed / count)`, each run needs one of each input; steps deduplicated by producer id, ordered so inputs' steps come first, goal last.
  - `welds`/`forgings` = sums of `times` by kind; `materials` = base items with total counts, in order of first use.

- [ ] **Step 1: Write the failing tests** (graph built inline from `Producer` literals mirroring `chainDataset()`):
  - `sword blade`: steps `[weld double_ingot ×1, forge sword ×1]`, materials `[{ingot, 2}]`, welds 1.
  - `shield`: `[weld double_ingot ×2, forge plate ×2, weld double_plate ×1, forge shield ×1]`, ingots 4, welds 3.
  - `shield ×3`: plate `times 6`, double_ingot weld `times 6`, double_plate weld `times 3`, ingots 12, welds 9.
  - `chestplate (weld goal)`: `[weld double_ingot ×4, forge plate ×4, weld double_plate ×2, forge unfinished_chestplate ×1, weld chestplate ×1]`, ingots 8, welds 7, forgings 5.
  - `bolts ×20 from ingot`: `times 3`, made 24, spare 4, ingots 3.
  - `bolts ×20 from rod`: rod `times 3`, made 6, spare 1; bolts `times 5`, made 20; ingots 3.
  - `rod alternatives`: a third producer making rods from the same metal → the rod step has `options.length === 2`; with `via: [<other id>]` the other is used.
  - `default does not depend on quantity`: same producers chosen for quantity 1 and 50.
  - `wrought iron ingot from bloom`: `[refined bloom, wrought iron ingot]`, materials `[{raw_bloom, 1}]`.
  - `steel ingot`: pig iron → high carbon steel → steel (two forgings), materials `[{pig_iron, 1}]`.
  - `loop and dead end` (Review Focus 3): A made from B, B made from A → the chain ends; an input `#forge:x` with no producer appears in `materials`.
- [ ] **Step 2:** Run `npm run test:unit -- chain` → FAIL.
- [ ] **Step 3:** Implement (spike A's `choose`/`chainTo` are a starting point; its cost order is different, follow the rules above).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(core): the crafting chain to a goal, with quantity and variants`.

### Task 5: Data layer — goals, graph, display rows

**Files:**
- Modify: `src/lib/data/select.ts`, `src/lib/data/entries.ts`
- Create: `src/lib/data/chain-view.ts`
- Test: `tests/unit/data/select.test.ts`, `tests/unit/data/chain-view.test.ts`, `tests/unit/data/entries.test.ts` (create if missing)

**Interfaces:**
- Consumes: `Goal`, `isWeld`, `Weld`, `Item` (Task 3); `buildGraph`, `chainTo`, `Producer`, `Chain` (Task 4).
- Produces:
  - `select.ts`: `resolveSelection(d, selected, storedMetal): Goal | null` (welds resolve by `recipe:<id>` and by `family:<key>` like recipes); `producerOfGoal(g: Goal): Producer`; `graphOf(d: Dataset): Graph` (memoised per dataset object with a `WeakMap`); `siblingsOf(d, g: Goal): Goal[]` (other recipes/welds with the same `output.item` and `metal`); `browsePlace(g: Goal)`, `selectionOf(g: Goal)` accept goals. `chainOf` and `producerOf` are deleted.
  - `chain-view.ts`:
```ts
export interface StepView {
  kind: 'forge' | 'weld'
  id: string
  rules: string[]            // [] for welds
  name: LocalizedName        // short: items[output].kind when the item has one, else the output name
  icon?: number
  times: number; made: number; spare: number
  inputs: { name: LocalizedName; icon?: number }[]   // weld rows and the details panel
  options: { id: string; via: string; ingots: number; forgings: number; perRun: number }[]  // ≥ 2 → switch; cost for the current quantity
  isGoal: boolean
}
export interface ChainView { steps: StepView[]; materials: { name: LocalizedName; icon?: number; count: number }[]; welds: number; forgings: number; flux: number }
export function chainView(d: Dataset, goal: Goal, opts: ChainOptions): ChainView
```
  - `flux = welds` — first verify in TFC's `AnvilBlockEntity.weld()` (TerraFirmaCraft repo, branch 1.20.x) that one flux is consumed per weld; if it is not exactly one, set the right number; if unverifiable, set `flux` to `null` and the UI shows "flux" without a count. Record the finding in a code comment with the source line URL.
  - `entries.ts`: picker and search entries include welds (group, family, metal as for recipes); `Entry.recipe` becomes `Entry.goal: Goal`; the metal-page heading form of a weld = the `kind` of its first input that has one, else no heading form (same bucket as recipes without a kind).
- [ ] **Step 1: Write the failing tests:** `resolveSelection` returns the chestplate weld for `recipe:tfc:welding/wrought_iron_chestplate`; `siblingsOf(bolt from ingot)` = `[bolt from rod]`; `chainView(shield, {quantity: 3})` gives 4 steps, the plate step `name.en === 'Plate'`, `times 6`; options of the bolt-from-rod chain's rod step carry costs; picker entries for wrought iron armor include `Chestplate`; search finds `chestplate` and its entry is a weld.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; update callers in `Calculator.svelte`, `RecipePicker.svelte`, `SearchBox.svelte`, `links.ts` for the `Goal` type only (behaviour changes come later). Until Task 8, `Calculator` renders the existing `ForgingCard` for recipes and, for a weld goal, the existing `card_pick` note (no crash, no new UI); the old backward stages are dropped here (`ForgingCard` gets `stages=[]`).
- [ ] **Step 4:** `npm run verify` → PASS.
- [ ] **Step 5: Commit** `feat(data): goals include welds; the chain as display rows`.

### Task 6: Address — quantity and variants

**Files:**
- Modify: `src/lib/share.ts`, `src/lib/state/links.ts`, `src/lib/state/app-state.svelte.ts`, `src/App.svelte`
- Test: `tests/unit/lib/share.test.ts`, `tests/browser/ui/history.test.ts`, `tests/browser/ui/links.test.ts`

**Interfaces:**
- Produces:
  - `Link` gains `quantity?: number` and `via?: string[]`; `buildHash` writes `&n=<quantity>` only when ≠ 1 and `&via=<producer id>,<producer id>` (comma-separated, ids URI-encoded) only when non-empty. Spec refinement: `via` lists producer ids only (an id determines its output item), which avoids the ambiguous `item:id` split.
  - `parseHash`: `n` accepted only as an integer 1…999, else dropped; `via` entries kept only if `isRecipeId`.
  - `AppState` gains runtime (never stored) `chain: { quantity: number; via: string[] }` and `setChain(patch)`. `applyLink` sets it from the link (defaults `{1, []}`) and drops `via` ids that are not options of the opened goal's chain; `linkOf` writes it. Changing the goal resets it to defaults.
  - Weld ids in `#/r/<id>` resolve like recipe ids.
- [ ] **Step 1: Write the failing tests:** `share.test.ts`: round trip `{recipeId, seed, quantity: 20, via: ['tfc:anvil/wrought_iron_rod']}`; Review Focus 2 cases (`n=0`, `n=-3`, `n=abc`, `n=100000` → no quantity; unknown `via` id dropped by `applyLink`). `history.test.ts`: changing quantity pushes a history entry and Back restores the previous quantity. `links.test.ts` (Review Focus 5): `#/m/andesite?seed=1` opens the first metal; `#/r/tfc:anvil/wrought_iron_from_bloom?seed=1` browses Wrought Iron; `#/r/tfc:welding/wrought_iron_chestplate?seed=1` opens the chestplate.
- [ ] **Step 2:** Run `npm run test:unit` and `npm run test:browser` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run verify` → PASS.
- [ ] **Step 5: Commit** `feat: quantity and variants in the address`.

### Task 7: Hit tiles

> Superseded by the owner on 2026-12-08: the hit plan uses the existing PlanChips chips in the card and the compact view; HitTiles was removed.

**Files:**
- Create: `src/lib/components/HitTiles.svelte`
- Delete: `src/lib/components/PlanChips.svelte` (after Task 8/9 stop using it; delete in Task 9)
- Test: `tests/browser/ui/hit-tiles.test.ts`

**Interfaces:**
- Produces: `HitTiles` props `{ plan: StepId[]; done: number; onmark: (done: number) => void; cols: number; size: 'full' | 'compact' }`. Groups consecutive equal steps (as `PlanChips` does). Tap semantics identical to `PlanChips.tap` (marks are optional and only dim tiles).
- Look (`hit-tile.html`, mode 2): tinted tile (green +, red −), small step icon top, large value middle, dark bottom band with a large white `×N` only when N > 1; fixed column width `cols` shared by all steps of a card (callers pass the same `cols`); a reserved narrow left column per row, showing `↳` only on continuation rows; a small folded corner on the last tile. Each tile has an `aria-label` "<step label> <value> ×N" from `stepLabel`.
- [ ] **Step 1: Write the failing tests:** 8 groups with `cols=6` render 2 rows (6 + 2) and one `↳`; 5 groups render 1 row and no `↳`; the last tile has `data-last`; a group of 3 shows `×3` and a single shows none; tapping the first tile calls `onmark` with the same value `PlanChips` gave; at 360 px viewport the component's `scrollWidth <= clientWidth`.
- [ ] **Step 2:** Run `npm run test:browser -- hit-tiles` → FAIL.
- [ ] **Step 3:** Implement; reuse tokens from `src/app.css`; numbers use the existing mono font.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): hit tiles with a count band and grid wrapping`.

### Task 8: Chain card (full view)

**Files:**
- Create: `src/lib/components/ChainCard.svelte`, `src/lib/components/ForgeStep.svelte`, `src/lib/components/WeldStep.svelte`, `src/lib/components/StepDetails.svelte`
- Modify: `src/routes/Calculator.svelte`, `messages/en.json`, `messages/ru.json`
- Delete: `src/lib/components/ChainStages.svelte`, `src/lib/components/ForgingCard.svelte` (its pieces move: `RuleList`, copy and anvil tier into `StepDetails`; `HeatScale` thin track only for a single-step chain; wake lock and compact logic into `ChainCard`/Task 9)
- Test: `tests/browser/ui/chain.test.ts` (rewrite), `tests/browser/ui/card.test.ts` (adapt)

**Interfaces:**
- Consumes: `chainView` (Task 5), `AppState.chain`/`setChain` (Task 6), `HitTiles` (Task 7), `siblingsOf` (Task 5).
- Produces: `ChainCard` props `{ view: ChainView; goalName: LocalizedName; goalIcon?: number; metalName?: LocalizedName; tier?: number; seed: bigint; quantity: number; onquantity: (n: number) => void; onvia: (id: string) => void; siblings: { id: string; name: LocalizedName }[]; onsibling: (id: string) => void }`. Marks: `done: Record<string, number>` inside the card; Calculator wraps it in `{#key seed|goal|quantity|via}` so they reset. The custom recipe is a one-step chain (a forge `StepView` with its own id and rules).
- Layout per spec "The card" and mockup screens a, b, c, f, g: header (icon, name, "metal · T<tier>", stepper `−` n `+` with a numeric field on tapping the number, 1…999); one "need" line (materials with counts, welds, flux); steps as separate compact cards with a small ▼ between them (no numbered rail); forge step = icon, short name, `×N` pill when times > 1, target on the right (green marker + number; tapping it toggles `StepDetails`: rules, input, anvil tier, recipe id, copy plan), `HitTiles` below with `cols` 6 (≤ 720 px) or 8; weld step = one dashed line with output icon/name, `×N`, anvil glyph (the atlas anvil icon of the weld's tier from `dataset.anvils`) and the two input icons; goal step = lighter outline; variant switch (segmented, each part "<from input> · <forgings> · per <perRun>") on steps with `options.length > 1`; on the goal step the same control lists `siblings` and calls `onsibling`. Wake lock held while any step is partially marked.
- i18n keys to add (en/ru): `chain_need`, `chain_ingots` (plural), `chain_welds` (plural), `chain_flux`, `chain_spare`, `chain_quantity`, `chain_quantity_less`, `chain_quantity_more`, `chain_weld_step` ("Weld"), `chain_variant` ("from {input} · {forgings} · per {perRun}"), `chain_details`, `search_weld` ("Weld: {a} + {b}"). Remove keys only `ChainStages`/`ForgingCard` used; `npm run i18n:check` must pass.
- [ ] **Step 1: Write the failing tests** (`renderApp` with `chainDataset()` and a fixed seed): the shield goal renders 4 step cards in order, weld rows have no target element, forge steps show their own `computeTarget` value; quantity `+` twice → plate step shows `×6` and the need line shows 12 ingots; on the bolt-from-rod goal the rod step has no switch but the goal step lists "bolt from ingot" and choosing it changes the address to that recipe; a forced unsolvable step (custom rules that cannot be met) shows the no-plan message while the other steps render (Review Focus 1); at 360 px with the Russian locale the chestplate chain has no horizontal overflow (Review Focus 4); marking a tile changes no other element's classes except that tile.
- [ ] **Step 2:** Run `npm run test:browser -- chain` → FAIL.
- [ ] **Step 3:** Implement; follow `chain-mockup.html` for sizes and tokens.
- [ ] **Step 4:** `npm run verify` → PASS.
- [ ] **Step 5: Commit** `feat(ui): the chain is the card`.

### Task 9: Compact sticky view

**Files:**
- Create: `src/lib/components/ChainCompact.svelte`
- Modify: `src/lib/components/ChainCard.svelte`
- Delete: `src/lib/components/PlanChips.svelte`
- Test: `tests/browser/ui/chain-compact.test.ts`, `e2e/flow.spec.ts` (adapt the sticky-bar checks)

**Interfaces:**
- Consumes: `ChainView`, `HitTiles` (`size: 'compact'`), `watchScrolledAbove` from `src/lib/offscreen.ts`, the same `done` record as the full card.
- Produces: `ChainCompact` props `{ view: ChainView; targets: Record<string, number>; done: Record<string, number>; onmark: (id: string, n: number) => void }`. Shown while the card's steps are scrolled up under the search bar (as today's compact card). One row per step in order: forge rows = item icon with its run count, target, `HitTiles` compact (`cols` 8 on phone; on desktop the block spans the content column, `cols` 12); weld rows = one thin line (output icon, `×N`, input icons). No bill, no names. Desktop: rows stacked, not one strip (mockup e-3).
- [ ] **Step 1: Write the failing tests:** after scrolling the card out of view the compact view appears with one row per step (shield: 4 rows, 2 of them weld lines); marking a tile in the compact view dims the same tile in the full view; no names are rendered in the compact view.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run verify` and `npm run build && npm run e2e` → PASS.
- [ ] **Step 5: Commit** `feat(ui): compact chain view while browsing`.

### Task 10: Weld goals in the picker and search

**Files:**
- Modify: `src/lib/components/RecipePicker.svelte`, `src/lib/components/SearchBox.svelte`
- Test: `tests/browser/ui/picker.test.ts`, `tests/browser/ui/search-box.test.ts`

**Interfaces:**
- Consumes: `Entry.goal` (Task 5), `isWeld`, `search_weld` key (Task 8).
- Produces: weld entries render as normal tiles in their group with a small weld badge (the atlas anvil icon, corner, `aria-label` from `chain_weld_step`); a search row for a weld has the subtitle `search_weld({a, b})` with the inputs' localized names.
- [ ] **Step 1: Write the failing tests:** the Wrought Iron page of `chainDataset()` shows a "Chestplate" tile with the weld badge in the armour group; picking it opens the chestplate chain; searching "chestplate" shows a row whose subtitle names both inputs.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run verify` → PASS.
- [ ] **Step 5: Commit** `feat(ui): weld goals in the metal pages and search`.

### Task 11: End-to-end and docs

**Files:**
- Modify: `e2e/flow.spec.ts`, `AGENTS.md` (module map: `core/chain.ts`, `data/chain-view.ts`, new components; behaviour: the chain card, `n`/`via` in the address), `docs/ideas.md` (idea 1 marked built, remaining open points), `docs/superpowers/specs/2026-12-05-address-is-the-state-design.md` (address table rows for `n` and `via`)

- [ ] **Step 1: Write the failing e2e:** on phone and desktop, open `#/r/tfc:welding/wrought_iron_chestplate?seed=12345` from the bundled data → 5 step cards; plate step shows target 74 (seed 12345, `tfc:anvil/wrought_iron_sheet`); set quantity 3 on the shield → the need line shows 12 ingots; screenshots saved as today.
- [ ] **Step 2:** `npm run build && npm run e2e` → FAIL, then fix whatever the flow reveals.
- [ ] **Step 3:** Update the docs listed above.
- [ ] **Step 4:** `npm run verify`, `python3 -m unittest discover -s tools/datagen/tests -v`, `npm run build && npm run e2e` → all PASS.
- [ ] **Step 5: Commit** `test(e2e): chain flows; docs: chains`.
