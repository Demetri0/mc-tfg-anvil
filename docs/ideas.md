# Ideas

Not planned yet: each one gets a design and a plan before it is built.

## 1. Recipe chains: from the ingot to the item

Searching for a spindle head should show the whole path at once: copper ingot → rod ×2 → spindle head.

**Built (2026-12-07), first part:** the earlier stages show above the card as compact rows (`ChainStages.svelte`,
`chainOf` in `select.ts`), each with its own target and hit chips; tapping a stage's name opens it. Still open:
adding a next stage forward ("+ next step", `&then=` in the address), fork switches, quantities.

What the data says (0.13.19):

- 213 of 780 anvil recipes have an input made on the anvil too: one step before (157), two (47), three (9).
- Every step has its own target (seed + recipe id), so a chain is several anvil sessions, never one
  merged hit plan.
- 113 items have more than one anvil recipe, e.g. a ring straight from an ingot (×4) or from a rod (×2).

Proposal:

- **Always visible on the card** when the recipe has a chain: a row of stages above the hit plan, the
  current one highlighted. Tapping a stage shows its plan; finishing a stage's last hit moves to the next.
  It generalises the clickable input badge.
- Alternative: a separate "Whole chain" button, with the card unchanged by default. One more tap exactly
  where the chain is wanted, so it is the weaker option.
- **Forks:** default to the path with the fewest anvil sessions (a ring straight from the ingot), with a
  switch to the other path.
- **Quantity (later):** "3 spindle heads" → 3 rods → 2 ingots, one rod spare.
- **Off-anvil steps** (welding, casting) end the chain: shown greyed out as "not on the anvil".

Open question: does the player work the whole chain in one go at the anvil? That decides whether the
card moves on to the next stage by itself.

## 2. Favourites / bookmarks

Mark recipes to reach them in one tap: a star on the card and in the picker, and a Favourites list
(e.g. a page beside the metals, or at the top of the picker). Stored in the versioned localStorage
document, so it needs a new `version` and a `migrate()` step. Open: per seed (world) or global;
whether a bookmark holds a recipe or a whole family (the item in any metal).

## 3. "I slipped": recover after a wrong hit

A mis-tap on the anvil leaves the plan wrong and the player unsure how to get back. A "Made a mistake"
button lets them say where the piece is now, then plans from there:

- **enter the current work value** directly, or
- **pick the hits actually made** (chips, like the plan), and the app works out the value.

Then `solve(goal, rules, start)` (the solver already takes a start value) gives the new shortest plan.

Open questions:

- The rules apply to the last three hits. If a wrong hit lands among them, must the new plan always
  redo the last three, or may hits made before the slip count towards the rules? Needs checking against
  the game (`AnvilBlockEntity`/`ForgeRule`).
- The game shows the work as a pointer, not a number: entering the hits is likely the main path, and
  the number field the shortcut.
- A plan that leaves 0…150 is impossible: say so instead of offering one.
