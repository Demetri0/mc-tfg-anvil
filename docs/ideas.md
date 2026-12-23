# Ideas

Open ideas, not built yet. Built features are in `CHANGELOG.md`; their designs in `docs/superpowers/specs/`.
An idea gets a design and a plan before implementation.

## "I slipped": recover after a wrong hit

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

## Switching metal by item, not by recipe family

Switching metal keeps the recipe family. When the new metal has no such family but makes the same form of
itself by another recipe (the steel ingot from high carbon steel → the wrought iron ingot from a bloom), open
that recipe when it is the only one, instead of the "not made here" alert.

## Smaller ones

- A clearer weld step: which two inputs go in, and that it needs flux.
- A chain with several goals at once (a set of armour, a tool kit), sharing materials.
- Reusing one chain's spares in another.
- Casting, alloying, bloomery costs and machine alternatives in the chain graph.
- Long card titles break mid-word on a phone ("Пластин / а"): hyphenation or a smaller font.
- Check every metal's data for the kind of errors already found (wrong icons, merged items, wrong tiers).
- The pack version in the address: a link opens in the reader's chosen version, which may lack the recipe (foil on
  0.13.19) or differ in its rules.
- One Russian name for cupronickel: the metal menu says "мельхиор" (our override), GT's items say "Купроникель".
