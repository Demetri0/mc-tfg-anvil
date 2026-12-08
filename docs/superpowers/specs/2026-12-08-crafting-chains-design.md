# Crafting chains: from the ingot to the goal

Status: draft for review, 2026-12-08. Builder check done; owner answers folded in.

Mockups (open in a browser): `assets/2026-12-08-crafting-chains/chain-mockup.html` (the card, screens a–g) and
`assets/2026-12-08-crafting-chains/hit-tile.html` (the hit tile, grid mode 2 is the chosen one). Screenshots in
`assets/2026-12-08-crafting-chains/shots/`. The spike this builds on: branch `worktree-agent-aaf20cdec871e52b2`
("spike: chains approach A"), throwaway code but a working reference.

## Why

The first chain feature (commit 3857c8f, "earlier anvil stages") works badly:

- **Welding is missing.** The generator reads only `tfc:anvil` recipes; the 164 `tfc:welding` recipes in the
  export are ignored. A sword blade needs a double ingot, a shield a double plate, and both are welded, so every
  such chain stops before it starts.
- **Tag inputs never link.** 146 of 780 anvil recipes ask for a tag (`#forge:sheets/wrought_iron`), and the chain
  builder matches exact item ids. The axe head shows a chain, the chisel head with the same input shows none.
- **Recipes sit on the wrong metal page.** The metal comes from the recipe id, not from what is forged:
  `waterflasks:anvil/unfinished_iron_flask` (made from a wrought iron plate) and both `createdeco_iron_bars_overlay`
  recipes sit under Iron, the bloom recipes are hand-mapped to Iron (`INPUT_METAL`), and the whole "Andesite"
  page is really tin alloy input.
- **The chain is an add-on.** Only the stages before the open recipe are shown above the card; nothing after the
  anvil (a chestplate is welded from an unfinished chestplate and a double plate) and nothing about quantities.

The owner wants the chain to be the centre of the calculator: the player picks what they want to make, and the
screen shows the whole way there, every step with its own target and hits, readable at a glance while the metal
cools.

## Goals

- The player picks a **goal**: any anvil recipe or any weld result (helmet, chestplate, shears, gear...). The goal
  expresses intent: "many plates" means the goal is the plate; "a sword" means the chain runs to the sword blade.
- The card shows the **whole chain** from the ingot to the goal, all steps expanded at once, in working order.
  Each forging step shows its target and hit plan; each weld step shows its two inputs and output.
- A **quantity** ("20 bolts", "3 shields") recalculates how many times each step runs, the ingots and welds
  needed, and the spare output.
- Where an item can be made in more than one way, a **variant switch** on that step picks the way.
- A **bill of materials** at the top: ingots (and any other outside inputs), welds, flux.
- Every recipe sits on the page of the metal it is **made from**.

## Non-goals

- The bloomery (how much iron and charcoal), alloying, casting, GregTech machines that can replace an anvil step.
- Spares of one chain offered as inputs to another chain.
- Better Russian names for weld inputs and intermediate items: a separate task. Until then names come from the
  data as they are (the English fallback is acceptable).
- Recovery after a wrong hit ("I slipped", ideas.md §3).

## Anti-goals (it fails even if it technically works when...)

- The player must tap anything in the app while working the chain. There is **no "current step"**: the app cannot
  know progress. Tap-to-mark hits stays an optional extra that nothing depends on; nothing moves, highlights or
  advances because of it.
- Steps are hidden or collapsed.
- Several steps' hits are merged into one plan: every forging has its own target (seed + recipe id).
- The card is crumpled: wrapping everywhere, no hierarchy, accents shouting.

## Constraints

AGENTS.md applies in full. In particular: no hardcoded UI strings (Paraglide keys in en and ru); game names come
from the dataset; data only through `DataSource`; `src/lib/core` stays pure; every bug fix gets a regression test;
`public/data/` only regenerated; stored state changes need a new `version` and `migrate()`; mobile first (no
horizontal overflow at 360 px, touch targets ≥ 44 px, nothing hover-only).

## Approaches

Two were built as spikes (same data fixes, same chains and targets for seed 12345):

- **A — recipe graph in the app (chosen).** The generator fixes the data and ships welds and an item table; the
  pure core builds a graph and walks it to any goal. Goals made by welding, variant switches and quantities are
  plain functions of the graph. Cost: a schema bump and a bigger dataset diff.
- **B — the generator precomputes each recipe's chain.** The app only renders. Smaller app code, but the route
  is fixed at build time: no runtime variants, no weld goals or quantities without new data, and every recipe
  stores a copy of its chain.
- **C — patch the old `chainOf`** with welds and tags, keep the card. Fastest, but the chain stays an add-on.

A was picked. Three things from B are taken over: the goal is the last step of the chain (not a separate card
below it); an ingot is expanded only when the goal is that ingot itself (bloom → wrought iron ingot, pig iron →
high carbon steel → steel); tags are matched from the narrowest to the widest so `any_bronze` never absorbs
other metals.

## Data (generator, dataset schema 2)

As in spike A, plus the B rules above:

- **Welds.** Load every `tfc:welding` recipe: `first_input`, `second_input` (item or tag), `result.stack`, `tier`.
  Ship them as `welds: [{id, inputs: [a, b], output, count, tier}]` with canonical item ids. Welds get families
  and metals the same way anvil recipes do (id template shared by several metals), so a welded chestplate has a
  metal chip and a metal page.
- **Canonical items.** Every item and tag that names the same material form maps to one canonical id (prefer the
  item some recipe outputs, then gtceu, then tfc), so `#forge:sheets/wrought_iron`, `gtceu:wrought_iron_plate`
  and `tfc:metal/sheet/wrought_iron` are one node. A recipe's `input.item` is the canonical id; the original tag
  is kept in `input.tag`.
- **Items table.** `items: {id: {name, icon?, metal?, form?}}` for every item of the graph that is not already a
  recipe output with a name and icon (weld inputs and outputs, starting items).
- **Metal by input.** A recipe's metal is the metal of its input; failing that, of its output; failing that, of the
  recipe its output feeds. The recipe id is only a fallback for family templates. `INPUT_METAL` is removed.
  Expected moves: the flask and both iron bars overlays to Wrought Iron; the bloom recipes to Wrought Iron; the
  8 "andesite" recipes to Tin Alloy (the Andesite page disappears); `high_carbon_steel_ingot` to Steel.
- **Iron stays.** In TFG "Iron" is GregTech iron (`minecraft:iron_ingot`, TFC's cast iron): the bloomery input.
  Its own anvil parts (rods, bolts, screws, rings, small gear, springs, sheet, nuggets, coins) are real and used by
  other recipes, so the page keeps them. Nothing links it to the wrought iron chain.
- **Schema.** `schema: 2`, Zod in `src/lib/data/schema.ts` checks welds and items (icons inside the atlas, known
  metals). Regenerate `public/data/0.13.19` with the generator; never by hand.

## The chain (pure core, `src/lib/core/chain.ts`)

- **Graph:** item → producers. A producer is a forging (one input, an anvil recipe) or a weld (two inputs).
- **Goal:** a producer (anvil recipe or weld). The chain is every producer needed to make the goal's inputs,
  walked back until a **base item**: an ingot of a metal, or an item nothing makes. When the goal's output is
  itself an ingot (refining), intermediate ingots of the refining line are expanded down to a cast ingot or a
  bloom: steel = pig iron → high carbon steel → steel; black steel includes the weld weak steel + pig iron. Steps are deduplicated and ordered so every step comes after the steps that make its inputs;
  the goal is last.
- **Default producer per item:** fewest base ingots per unit of output, then fewest anvil actions (a forging
  counts more than a weld), then data order. Computed per unit, independent of the quantity, so changing the
  quantity never flips a route.
- **Variants:** a step before the goal whose output item has more than one producer **of the same metal** shows a
  switch (two or more parts). Choosing one reshapes only the steps before it. Producers in other metals are never
  variants: they are separate goals on their own metal pages.
- **The goal itself is never switched inside the card** (owner's decision): "bolt from ingot" and "bolt from
  rod" stay two tiles on the metal page and two goals, as today. On the goal step the card shows a link-style
  switch to the sibling recipe(s) making the same item; it opens that recipe as the goal (a new address, a new
  history entry), it is not a `via` entry.
- **Quantity:** demand flows back from the goal: `times = ceil(needed / output count)`; each run needs one of each
  input. Spare output per step = `times × count − needed`.
- **Bill:** base items with counts (in order of first use), number of welds, flux. Flux is shown as one per weld;
  verify this against TFC's `AnvilBlockEntity.weld()` before shipping the number (if it differs, show the right
  count; if it cannot be verified, show "flux" without a number).

## The card

The chosen mockup is `chain-mockup.html`; screen letters below refer to it.

**Full view** (top of the page, room for everything; screens a, b, c, f, g):

1. Header: goal icon, name, "metal · T3", quantity stepper (`−` n `+`, tapping the number opens a numeric field).
2. One line "Нужно": base items with counts, welds, flux. A muted spare line when there are spares.
3. The steps, each its own compact card, in working order, separated by a small ▼. No numbered rail on the left.
   - **Forging step:** item icon, short name, run count as a "×N" pill (only when N > 1), target on the right
     (green marker + number, like the game). Below, the hit plan as tiles.
   - **Weld step:** one line, dashed outline: output icon and name, ×N, on the right a small anvil glyph and the
     two input icons. No tiles, no target.
   - **Goal step:** the last card, with a lighter outline. No other accent.
   - **Variant switch:** a segmented control on the step it affects (a step before the goal), each part with its
     cost, e.g. "из слитка · 3 ковки · по 8" | "из стержня · 8 ковок · по 4"; the steps before it rebuild. On the
     goal step the same control switches to the sibling recipe as a new goal (screen b shows it there).
4. Details that today's goal card shows (rules, recipe id, copy, input, tier) move into a small panel that opens
   when the step's target is tapped. No legend, no "9 ударов", no hint text, no 0–150 gradient bar inside a chain.
   A single-step recipe (screen f) keeps a thin track with the green marker.

**Hit tile** (`hit-tile.html`, variant "Count band", grid mode 2):

- Tinted tile (green for +, red for −): small step icon on top, the large value in the middle, and a dark band at
  the bottom with a large white "×N" when N > 1. The value is the first thing read, the count second, the icon is
  a helper.
- **Grid:** a fixed column width shared by all steps of the chain, so columns line up across steps: 6 columns on a
  360 px phone, 8 on desktop. A longer plan wraps on the same grid (8 groups → 6 + 2, 11 → 6 + 5).
- **Continuation:** a narrow "↳" column is reserved on the left of every row and shows ↳ only on continuation
  rows. The last tile of a plan has a small finish corner (a calm orange folded corner).
- **Marked** tiles (optional tap) are dimmed. Marks live in the tab's memory per step and are cleared when the
  seed, goal, quantity or a variant changes.

**Compact view** (sticky while the metal page below scrolls; screens e-1…e-3): only what we are making and the
hits. One row per forging step: item icon with its run count, the target, the hit tiles (compact size, values and
×N, up to 8 per row on a phone). Weld steps stay in their place in the sequence as one thin line (output icon,
×N, the two input icons), so the order of work is complete (owner's decision). No bill, no names. On desktop the block spans the content column, rows
stacked, tiles on a shared grid stretched to the right edge (not a single horizontal strip).

**Desktop** (screen d): the existing metal list stays on the left; the chain card is in the content column. No
second rail.

## Picking a goal

- Metal pages and search list weld results next to the forged items of their group (a helmet next to the other
  armour), with a small weld badge on the tile. A search row's subtitle names the weld ("Сварка: незаконченный
  шлем + пластина").
- The wrought iron ingot from bloom is a goal on the Wrought Iron page (raw bloom → refined bloom → ingot).

## Address

- `#/r/<producer id>?seed=…` opens a goal; a weld id (`tfc:welding/…`) is accepted as well as an anvil recipe id.
  Old links keep working.
- `&n=<quantity>` only when it is not 1.
- `&via=<item>:<producer id>,…` only for variants (steps before the goal) that differ from the default; entries
  that no longer apply are dropped when the goal changes. Switching the goal's own recipe changes the path.
- Marks are never in the address. The stored document does not change (`ui.selected` already holds
  `recipe:<id>`), so no new `version`; quantity and variants live only in the address.

## Removed

- `ChainStages.svelte` and `chainOf` (replaced by the chain card and `chainTo`).
- From today's goal card: the "ИЗ" badge (the previous step is the input), the big tier block (now "T3" by the
  metal), the wide gradient bar inside chains, the rules list, the legend, the hit count, the hint text, the
  recipe id line (all but the first three go into the details panel).

## Tests

- Generator: welds loaded; canonical ids link tags and items; metal by input for the listed cases; weld families.
- Core: chains for wrought iron sword blade, shield, chestplate (weld goal), unfinished flask, plate, bolts ×20 in
  both variants (ingot: 3 runs, 3 ingots, 24 bolts, 4 spare; rod: 3 rod runs, 6 rods with 1 spare, 5 bolt runs,
  20 bolts), wrought iron ingot from bloom, steel ingot; default independent of quantity.
- Bundled data: the expected metal page moves; every weld goal reaches base ingots.
- Browser: chain card renders all steps; weld row has no target; variant switch rebuilds earlier steps; quantity
  updates runs and bill; no horizontal overflow at 360 px; tiles 6 per row and wrap with ↳; compact view shows
  forgings only; marking a tile changes nothing else.
- e2e: the shield and chestplate flows on phone and desktop.

## Left to the builder

- Short step names ("Пластина" rather than "Кованое железо (Пластина)"): derive from the item's form where the
  dataset has one, otherwise the full name.
- Exact sizes and tokens, following the mockups and `src/app.css`.
- How the details panel opens and closes (it must work by tap and keyboard, not hover).
- The weld glyph: the anvil icon from the atlas, as in the mockup, unless something better exists there.

## Calls made in the discussion, not by the owner

- Default producer order (fewest ingots, then fewest anvil actions) and its independence from quantity.
- Variants only within one metal; ingot goals expand down to a cast ingot or a bloom.
- Flux one per weld, pending verification.
- Quantity and variants in the address only, never stored.
- Details moved behind a tap on the target, instead of a hover tooltip as the mockup notes say.
