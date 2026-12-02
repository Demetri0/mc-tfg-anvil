# AGENTS.md

Guide for AI agents and humans working on this repository. Read it before changing anything.

## What this is

A static Svelte 5 web app, hosted on GitHub Pages at `/mc-tfg-anvil/`, that computes TerraFirmaCraft anvil targets for TerraFirmaGreg-Modern:

- target = `40 + Xoroshiro(seed).forkPositional().fromHashOf(recipeId).nextInt(74)`, the formula of TFC's `AnvilRecipe.computeTarget`;
- the shortest hit plan that ends exactly on the target, never leaves work 0…150, and meets the recipe's rules on its last three hits.

The design is in `docs/superpowers/specs/2026-12-02-anvil-calculator-design.md`. The implementation plan is in `docs/superpowers/plans/`.

## Commands

| Command                                                  | What it does                                                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`                                            | Vite dev server                                                                     |
| `npm run build` / `npm run preview`                      | production build into `dist/` / serve it                                            |
| `npm run check`                                          | `svelte-check` + `tsc` (strict)                                                     |
| `npm run lint`                                           | ESLint + Prettier check (`npm run format` fixes formatting)                         |
| `npm run i18n:check`                                     | `messages/en.json` and `messages/ru.json` have the same keys                        |
| `npm test`                                               | Vitest unit and component tests                                                     |
| `npm run e2e`                                            | Playwright flow on phone (360×740) and desktop viewports; run `npm run build` first |
| `npm run verify`                                         | everything except e2e; run it before every commit                                   |
| `python3 -m unittest discover -s tools/datagen/tests -v` | data generator tests                                                                |

## Module map

```
src/lib/core/        pure logic, no DOM, no Svelte: target formula, rules, solver, seed parsing, search
src/lib/data/        DataSource interface, async source registry, Zod dataset schema, bundled source
src/lib/state/       versioned localStorage document, seed library, UI state (Svelte 5 runes)
src/lib/i18n/        locale detection/switching around Paraglide
src/lib/components/  Svelte components
src/routes/          screens: Welcome, Calculator (hash router)
messages/            UI translations (Paraglide), one JSON file per locale
public/data/<ver>/   generated dataset.json + icon atlases, committed
tools/datagen/       Python generator of public/data from a TFG instance
tools/java-oracle/   Java program that produced the target fixtures from the game's own code
tests/               Vitest tests; tests/fixtures/targets = ground-truth targets from the game
e2e/                 Playwright tests
legacy/              the original single-page artifact and scratch scripts; read-only reference
```

## Rules

1. **No hardcoded UI strings.** Every text a user sees comes from `m.*()` (Paraglide). Add the key to both `messages/en.json` and `messages/ru.json`. English is the base locale.
2. **Game names are data, not UI strings.** Item, metal and input names come from the dataset (`nameIn(name, locale)`), never from `messages/`.
3. **Data only through `DataSource`.** The UI never imports dataset files directly. Everything about sources is async, including `listSources()`.
4. **`src/lib/core` stays pure.** No imports from Svelte, the DOM or `src/lib/state`.
5. **Every bug fix gets a regression test** that fails before the fix.
6. **Never edit `public/data/` by hand.** Regenerate it with the generator. Fix names through `tools/datagen/overrides/names.<locale>.json`.
7. **Never reset users' stored state.** Change `StoredState` only with a new `version` and a `migrate()` step plus a test.
8. **Code, comments and docs in English.** Russian lives only in `messages/ru.json`, dataset names and name overrides.
9. **Mobile first.** No horizontal overflow at 360 px, touch targets at least 44×44 px, nothing only on hover.

## How to

- **Add a UI language:** add the locale to `project.inlang/settings.json`, create `messages/<locale>.json` with every key, extend `Locale` in `src/lib/data/schema.ts`, and add `--locale` support to the generator if game names should be translated too.
- **Regenerate data for a pack version:**
  `python3 tools/datagen/generate.py --instance <prism instance>/minecraft --pack-version <version>`.
  The instance needs a fresh `/kubejs export` (in game). Then add the version to `BUNDLED_PACK_VERSIONS` in `src/lib/data/registry.ts` and run `npm run verify`.
- **Fix an item name:** add `"<item id or family key>": "<name>"` to `tools/datagen/overrides/names.<locale>.json` and regenerate.
- **Check the target formula against a new game version:** see `tools/java-oracle/README.md`.
