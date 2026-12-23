# Main metals switch, metal tiers and order

Owner decisions, 2026-12-23.

## Why

The left metal list has 37 metals; most players work through about 16 of them in progression order.
The metal tier badge was one lower than the anvil the metal needs (copper showed T0, the stone anvil),
which disagreed with the tier shown in the chain card.

## Decisions

1. **Metal tier** is the anvil most of the metal's forging recipes need: the most common `tier` among its
   anvil recipes (family recipes first, standalone ones only if it has no family recipe; ties go to the higher
   tier). Welds do not count: TFC welds are one tier below the metal. Result: copper T1, bronzes and brass T2,
   wrought iron T3, steel T4, black steel T5, blue and red steel T6, vanadium steel T7, ultimet and boron
   carbide T8, tungsten carbide and ostrum iodide T9.
2. **Main metals** are pack knowledge and live in `tools/datagen/overrides/progression.json`, in progression
   order: copper, brass, bronze, bismuth bronze, black bronze, iron (TFG's cast iron), wrought iron, steel,
   black steel, blue steel, red steel, vanadium steel, ultimet, boron carbide, tungsten carbide, ostrum iodide.
   Each main metal gets `main: true` in the dataset (optional field).
3. **Metal order** in every list: by tier, then main metals in progression order, then the rest by recipe
   count, then English name.
4. **Switch** "Main / All" above Favourites in the metal menu (desktop column and phone drawer). Default
   **Main**. Stored under its own localStorage key `mc-tfg-anvil:metals-main`, like the favourites grouping
   preference; not part of `StoredState`.
5. In Main mode the menu lists only main metals. The metal currently open stays listed even when it is not
   main. Search, links and favourites still reach every metal. Other and Favourites are always shown.
   A dataset with no main metal shows all metals and no switch.
6. The Russian name of the tier-6 anvil ("Наковальня (Красной сталь)") is fixed through an `item:<id>` name
   override; the generator gains `item:` overrides for anvil names.

## Approaches

- Main list in the dataset (chosen): it is pack data, regenerated per pack version (rule 2 spirit).
- A constant list of keys in the UI: rejected, ties UI code to one pack's metal keys.
