# "Making the metal" section and the plate hint

Owner decisions, 2026-12-23.

1. **Making the metal.** A metal page lists, right under Favourites, the recipes of that metal that make its own
   ingot (dataset item with `form: 'ingot'` and that `metal`) and, recursively, the recipes of that metal that
   make their inputs, producers first. They leave their usual input groups. Derived from data
   (`makingGoals` in `src/lib/data/entries.ts`), no hand list: in 0.13.19 it is wrought iron (bloom steps),
   steel (high carbon steel), black, blue and red steel (high carbon weld, then the ingot).
2. **Plate hint, variant A.** A forging that turns a double ingot into a plate (`form: 'sheet'`) shows a short
   fixed note in its chain step: a Rolling Mill or an LV Bender makes a plate from 1 ingot, a Steam Forge Hammer
   makes 2 plates from 3 ingots. The text is a UI message (`chain_plate_hint`), owner's choice over a
   data-driven list; in 0.13.19 all 33 plate recipes have all three machine recipes.
