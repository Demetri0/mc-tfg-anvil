# Java oracle for the anvil target formula

`T.java` calls Minecraft's own `XoroshiroRandomSource` through reflection, so its output is the ground truth for `src/lib/core/target.ts`.

For each recipe id passed on the command line it prints `<recipeId> <target>`, where
`target = 40 + XoroshiroRandomSource(seed).forkPositional().fromHashOf(recipeId).nextInt(74)`
(the formula of TFC's `AnvilRecipe.computeTarget`).

The method names are SRG names (`m_188582_` = `forkPositional`, `m_214111_` = `fromHashOf`, `m_188503_` = `nextInt(int)`), as found in the Forge 1.20.1 runtime jar.

## Regenerate the fixtures

1. Compile against a Minecraft 1.20.1 jar with SRG names on the classpath (for example the Forge-patched client jar from a Prism instance's `libraries/`):
   `javac -cp <client-srg.jar> T.java`
2. Run once per seed with the recipe ids, one per argument:
   `java -cp <client-srg.jar>:. T <seed> <id1> <id2> ... > ../../tests/fixtures/targets/seed_<seed>.txt`
3. Run `npm test`. `tests/unit/core/target.test.ts` checks every line.

Regenerate after a Minecraft or TFC update to catch any change in the formula.
