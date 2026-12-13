# Ideas

Built ideas are recorded below; new ideas get a design and a plan before implementation.

## 1. Recipe chains: from the ingot to the item

**Built (2026-12-08):** the full crafting chain replaces the earlier-stage rows. See
[the design](superpowers/specs/2026-12-08-crafting-chains-design.md).

- Forging and welding steps stay expanded in working order, each forging with its own target and hit plan.
- The goal can be a forged item or a weld result. Quantities update runs, base materials, welds, flux and spares.
- Intermediate producer variants reshape the route; sibling recipes open as separate goals.
- Quantity and variants are shareable in the address. Optional hit marks never advance the chain automatically.

Remaining open points:

- The card and compact view use the existing PlanChips chips; compact chips are tappable and share full-card marks (owner’s decision, 2026-12-08).
- Better Russian names for weld inputs and intermediate items remain a separate data task.
- Casting, alloying, bloomery costs and machine alternatives are outside the current chain graph.
- Reusing one chain's spares in another chain is not implemented.

## 2. Favourites / bookmarks

**Built (2026-12-13):** concrete recipe and weld goals can be starred in the chain card header. See
[the design](superpowers/specs/2026-12-13-favourites-design.md).

- Favourites appear in empty search, first in matching search results, on their own page and above the metal and Other lists.
- List rows carry a ★ marker; the toggle lives only in the card header.
- Goal ids are global, shared between tabs and stored in the version 2 localStorage document; missing ids are kept but hidden.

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
