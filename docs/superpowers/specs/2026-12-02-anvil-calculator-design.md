# TFG Anvil Calculator: design

Status: approved by the author (2026-12-02)

## 1. Intent

TerraFirmaCraft gives every anvil recipe a hidden target value (0–150) that depends on the world seed and the recipe id. Players hammer blindly, or use a calculator. A calculator already exists as a single-page Claude artifact ("Наковальня TFGM1"). It hardcodes one world's seed, mixes Russian UI text into the code, and its sources live only in a temporary scratch folder that a reboot can wipe.

This project turns it into a real, maintained static web app:
- it is hosted on **GitHub Pages**, public for anyone who finds it, but built mainly for the author and friends;
- it is made for **TerraFirmaGreg-Modern** (TFG), Minecraft 1.20.1;
- it supports many worlds through a **named seed library** stored in the browser;
- it is **localized** (Russian and English) with translations that are easy to edit;
- it is **AI-agent friendly**: an agent can find its way, change things and verify them without asking.

## 2. Goals

1. Pick a recipe, see its target for the active seed and the shortest hit sequence that meets the recipe's rules. Feature parity with the current page is the baseline (see §6.6).
2. **Seed library** in `localStorage`: add, name, rename, delete and switch seeds. No seed is hardcoded.
3. **Welcome screen** on first visit, when the library is empty. It says what the project is and which TFG version the data is for, and it takes the first seed with an optional name.
4. **Localization**: the UI in Russian and English. Item and metal names in both languages, coming from the game's own lang files with a hand-fix layer.
5. A **`DataSource` interface** for recipe data. It ships one bundled source now and is designed so that a user-uploaded `/kubejs export` can be added later without touching the UI.
6. A reproducible **data generator** in the repo that rebuilds the dataset from a TFG instance.
7. Automated **tests**, including a check of the target formula against values produced by the game's own Java code.
8. **Deploy** to GitHub Pages from CI.
9. **Mobile first.** The site must be comfortable on a phone. A typical use is a phone lying next to the PC while the player hammers in game (§6.13).

## 3. Non-goals (for now)

- Importing a user's kubejs export. Only the interface for it is built (§6.3).
- Several pack versions shown at once. The data format and the source registry allow it, but only one bundled dataset ships.
- Accounts, sync between devices or a server. Everything stays in the browser.
- Languages beyond Russian and English. Adding one must be just new files, though.
- Welding, heating or other smithing steps. The project covers anvil working only.

## 4. Anti-goals (would make it a failure even if it "works")

- A **wrong target** for any recipe. The formula must keep matching the game; a mismatch is worse than no calculator.
- A **hit plan that destroys the workpiece** (work below 0 or above 150) or does not meet the recipe's rules.
- **Losing the user's seeds** on an app update. The storage format is versioned and migrated, never silently reset.
- **UI strings hardcoded** in components, or a missing translation showing up as a raw key.
- A codebase an agent can't navigate: no map, no commands, no fast check.
- A phone layout where you must zoom, scroll sideways or hit tiny targets to follow the plan.

## 5. Constraints

- Static hosting only (GitHub Pages under the `/mc-tfg-anvil/` base path). No backend.
- Item icons and names are extracted from mod jars. They belong to their mods' authors; the repo should credit them (see §9).
- Code, comments and docs in English. The Russian UI text lives only in the translation files.
- The author's rule: **every bug fix gets a regression test**.
- Node 24 / npm 11 are available locally.

## 6. Decisions

### 6.1 Approaches considered (stack)

| Approach | Trade-off | Verdict |
|---|---|---|
| **Svelte 5 + TypeScript + Vite** | Reactive state without manual DOM rebuilding, small bundle (~15–25 KB), good TS support | **Chosen** by the author |
| Vanilla TS + Vite | Ports the current code almost as is, but the manual `innerHTML` re-rendering grows with each new screen (welcome, seed library) and that is where bugs live | Rejected |
| React / Preact | Agents know it best, but it is heavier and adds nothing for a page this size | Rejected |

No SvelteKit: a single-page app with a tiny hash router is enough for GitHub Pages and avoids adapter and prerender setup.

### 6.2 Localization: Paraglide JS (inlang)

> Implemented with Paraglide 3.x, the current major at build time; the reasoning below still holds.

Chosen because:
- translations are plain JSON per language (`messages/en.json`, `messages/ru.json`), easy to edit by hand;
- messages compile to typed functions (`m.seed_add()`), so a missing or misspelled key fails the type check and the build;
- plural forms use `Intl.PluralRules`, so «1 удар / 2 удара / 5 ударов» works without a hand-written helper;
- only the messages that are used are bundled, and it works with plain Vite.

Rejected: `svelte-i18n` (untyped keys; a typo silently shows the key), `typesafe-i18n` (unmaintained).

Rules:
- **Base locale is English**, so a missing Russian string falls back to English.
- **The UI language** defaults to the browser language (`ru*` → Russian, else English). A switcher stores the choice in `localStorage` through Paraglide's own `localStorage` strategy, so the choice is not part of the app state document of §6.5.
- **UI strings vs. game names.** UI strings go through Paraglide. **Game names** (items, metals, inputs) are data: they come from the dataset per locale (§6.4), never from Paraglide.

### 6.3 Data source abstraction

```ts
interface DataSource {
  id: string;            // "bundled:tfg-<packVersion>"; later "user:<uuid>"
  kind: 'bundled' | 'user';
  label: string;         // shown in the UI
  packVersion: string;   // TFG-Modern version the data was taken from
  load(): Promise<Dataset>;
}
```

- **Now:** `BundledSource` fetches `data/<packVersion>/dataset.json` (+ an icon atlas) from the site's own static files.
- **Validation.** `Dataset` is defined once as a **Zod schema**. Every `load()` result is parsed through it, so a future user upload passes the same validation as the bundled file.
- **Everything is async.** `load()` is async, and so is the registry: `listSources(): Promise<DataSource[]>`. A future user source will list and read its data from browser storage, and that storage is asynchronous, so the UI must never assume a source or its list is available synchronously. The UI has loading and error states for both the list and the dataset.
- **Registry.** A small `sources` registry lists available sources and remembers the selected one. With one bundled source the selector is hidden; the welcome screen just shows its `packVersion`.
- **Storage for user uploads (later).** Use **IndexedDB**. If SQL queries are ever wanted, use SQLite compiled to WASM on top of OPFS. Not WebSQL: browsers have removed it (Chrome since v119). User sources will be stored separately from the small `localStorage` state of §6.5; `localStorage` keeps only the id of the selected source.
- **Later (not built now):** `UserExportSource` would convert an uploaded kubejs export in the browser. It would reuse the extraction rules of the generator (§6.7), ported to TS. To make that possible, the dataset never *requires* anything an export lacks: icons and Russian names are optional, and the UI falls back to placeholder icons and English names.

### 6.4 Dataset format (v1)

```ts
type Locale = 'en' | 'ru';
type LocalizedName = { en: string } & Partial<Record<Locale, string>>;

interface Dataset {
  schema: 1;
  packVersion: string;            // e.g. "0.9.36"
  generatedAt: string;            // ISO date
  icons?: { atlas: string; cell: number; cols: number }; // path relative to dataset.json
  steps: Record<StepId, { icon?: number }>;
  metals: { key: string; name: LocalizedName; tier: number; icon?: number }[];
  recipes: Recipe[];              // one entry per real recipe id
  families: Family[];             // UI grouping: "Pickaxe Head" across metals
}

interface Recipe {
  id: string;                     // "tfc:anvil/copper_pickaxe_head", the target hash input
  rules: RuleId[];                // "hit_last", "bend_not_last", ...
  tier: number;                   // minimum anvil tier
  input: { item: string; name: LocalizedName; count?: number };
  output: { item: string; name: LocalizedName; count: number; icon?: number };
  family?: string;                // Family.key when it belongs to a metal family
  metal?: string;                 // Metal.key
  group: 'tool' | 'armor' | 'part' | 'other';
}

interface Family { key: string; name: LocalizedName; group: Recipe['group'] }
```

- **Rules are kept raw** (`type_order` strings) and parsed by core code. Unknown rule strings are a validation error, not a silent skip.
- **One flat list of recipes.** This replaces the current `items` + `other` split: families group the metal-variant recipes, and the rest are plain recipes with group `other`.

### 6.5 Seed library

Storage key: `mc-tfg-anvil:v1:state`. It holds one JSON document:

```ts
interface StoredState {
  version: 1;
  seeds: { id: string; name: string; input: string; createdAt: string }[];
  activeSeedId: string | null;
  sourceId?: string;
  ui?: { group?: string; metal?: string; selected?: string; custom?: { id: string; rules: string[] } };
}
```

- **Seed parsing as in Minecraft.** A decimal 64-bit signed integer is used as is. Any other text is hashed with Java's `String.hashCode`, exactly like the current `parseSeed`. The original text is stored in `input`, and the parsed value is derived from it each time.
- **Names are optional.** An unnamed seed shows its number. Duplicate values are allowed, but the add dialog warns about them.
- **Operations:** add, rename, delete (with confirm; deleting the active seed activates another one or returns to the welcome screen), switch.
- **Versioning.** The state document carries `version`, and a `migrate()` function upgrades older documents. If the stored JSON is corrupt, it is kept under a `…:corrupt:<timestamp>` key and the app starts empty. It is never silently discarded.
- **Legacy migration.** If the old artifact's `anvil:seed` key is present (same origin only, so in practice not on GitHub Pages), import it once as a seed named "Imported". Low priority; drop it if it complicates things.
- **Storage failure.** All access goes through one `storage` module that tolerates `localStorage` being unavailable (private mode). The app then runs in memory and shows a notice.

### 6.6 Screens and behaviour

- **Welcome** (`#/welcome`). Shown automatically when the library is empty; also reachable from the "About" link. It contains:
  - what the tool does (2–3 sentences);
  - the TFG-Modern version of the loaded data and Minecraft 1.20.1;
  - how to get a seed (`/seed` needs operator rights; ask the server admin);
  - a seed input with an optional name, and the language switcher.
- **Calculator** (`#/`). Feature parity with the current page:
  - group tabs with counts;
  - metal chips with tiers;
  - fuzzy search (exact, prefix, substring, small typos, initials, letters in order), ported with its scoring;
  - recipe grid with icons;
  - the forging card:
    - target number on a heat-coloured scale;
    - the rules, each marked as met by the plan's last three hits;
    - the hit plan as chips, with repeated hits collapsed into ×N;
    - click-to-mark progress with undo;
    - the current work value;
    - copy the recipe id;
  - custom recipe (id + up to 3 rules).
- **Seed switcher.** In the header, a compact dropdown of named seeds plus "Manage seeds", which opens a seed library dialog for add, rename and delete.
- **Theme.** Light and dark follow the system setting. A manual toggle is optional and is left to the builder.

### 6.7 Data generator

- Location: `tools/datagen/` (Python 3, Pillow). It is a cleaned-up port of the current `gen2.py`.
- Inputs: the path to a TFG instance and an explicit `--pack-version`.
- Outputs: `public/data/<packVersion>/dataset.json` and `icons.png`.
- It reads recipes from `minecraft/local/kubejs/export/` (the final loaded recipes), names from all lang files (resource packs > kubejs > mods, the same priority as now), and renders icons from item models and GT material colours like the current script.
- **Hand fixes** live in `tools/datagen/overrides/names.<locale>.json`, keyed by item id or family key. They start from the Russian names the current page already has, because the pack's ru_ru has errors.
- The output is deterministic (sorted keys and stable icon order), so a regeneration shows as a readable git diff.
- The generated files are **committed**. CI does not run the generator, because it needs a local Minecraft instance.

### 6.8 Core logic (`src/lib/core/`)

This is pure TS with no DOM and no Svelte, ported from the current `core.js`:
- `xoroshiro.ts`, `md5.ts`: the target computation `40 + Xoroshiro(seed).forkPositional().fromHashOf(recipeId).nextInt(74)`, using BigInt;
- `rules.ts`: the rule parser and `ruleOk`;
- `solver.ts`: a BFS for the fewest hits, ties broken by the fewest switches; the work never leaves 0…150, and there is no negative first hit at 0;
- `seed.ts`: seed parsing;
- `search.ts`: fuzzy search and scoring.

### 6.9 Testing

- **Vitest unit tests for core.**
  - **Target oracle.** The 830-line fixtures `java_0.txt`, `java_12345.txt` and `java_-7347267541319917241.txt` were produced by Minecraft's own `XoroshiroRandomSource` through `T.java`. They move to `tests/fixtures/`, and the test asserts every line. `T.java` moves to `tools/java-oracle/` with a README on how to regenerate the fixtures.
  - **Solver.** For every recipe in the bundled dataset and for several seeds, the plan exists, stays within 0…150, ends exactly on the target and meets all rules. This is the current `solveall.js`/`chk.js` idea.
  - **Seed parsing, search scoring, storage migration and corrupt-state handling.**
- **Dataset test.** The bundled `dataset.json` parses through the Zod schema, and every family, metal and icon reference resolves.
- **i18n check.** `ru.json` has every key that `en.json` has. A script fails CI when one is missing.
- **Component smoke tests.** Testing Library with Vitest (jsdom) covers: the welcome flow → first seed → the calculator shows a target; and switching the seed changes the target.
- **Python generator tests** (`unittest`) on small hand-made export fixtures, for the extraction rules.

### 6.10 Agent friendliness

- **`AGENTS.md`** at the root, the canonical guide. **`CLAUDE.md`** contains only `@AGENTS.md`. `AGENTS.md` holds:
  - what the project is;
  - a module map;
  - the commands;
  - the rules: no hardcoded UI strings; data only through `DataSource`; core stays pure; every bug fix gets a test; English in code; regenerate data only with the generator, never by hand;
  - how to add a language, a pack version or a recipe override.
- **One command to verify everything:** `npm run verify` runs `svelte-check` with strict TS, ESLint, Prettier check, the i18n key check and Vitest.
- **Fast, deterministic tests** with no network.
- **Small modules** with a header comment saying what each one owns.
- **Committed generated data,** so an agent can work on the UI without a Minecraft install.

### 6.11 Project layout

```
mc-tfg-anvil/
  AGENTS.md  CLAUDE.md  README.md  LICENSE  NOTICE.md
  package.json  vite.config.ts  svelte.config.js  tsconfig.json  project.inlang/
  messages/en.json  messages/ru.json
  src/
    main.ts  App.svelte
    lib/core/        # pure logic (§6.8)
    lib/data/        # DataSource, registry, Zod schema, BundledSource
    lib/state/       # storage, seed library, UI state (Svelte 5 runes)
    lib/i18n/        # locale detection/switching around Paraglide
    lib/components/  # Svelte components
    routes/          # Welcome.svelte, Calculator.svelte (hash router)
  public/data/<packVersion>/dataset.json, icons.png, steps.png
  tests/  tests/fixtures/
  tools/datagen/  tools/java-oracle/
  legacy/            # rescued artifact + scratch sources, read-only reference
  .github/workflows/deploy.yml
  docs/superpowers/specs/
```

### 6.12 Deploy

- **Build and publish.** A GitHub Actions workflow runs on push to `main`: `npm ci` → `npm run verify` → `vite build` with `base: '/mc-tfg-anvil/'` → `actions/deploy-pages`.
- **Routing.** A hash router means no 404 fallback is needed.
- **Bump-only deploys.** A data update is just a new commit of the generated files.

### 6.13 Mobile layout

- **Design for 360 px wide first**, then widen. No horizontal scrolling at 360 px and no zoom needed. Use the `viewport-fit=cover` safe-area insets.
- **The forging card comes first on a phone.**
  - Target, rules and hit plan sit at the top.
  - Once a recipe is chosen, the picker collapses to a compact "change recipe" bar. Tapping it opens the search, tabs and grid.
  - The plan's progress chips are the main control, so they stay reachable while scrolling: they are sticky, or the card is pinned to the top.
- **Touch targets of at least 44×44 px** for hit chips, tabs, metal chips and grid items. Nothing depends on hover: everything a `title` tooltip shows today must also be visible or reachable by tap.
- **Seed switcher.** The seed dropdown and the seed library open as a bottom sheet on narrow screens.
- **Inputs.** The seed field uses `inputmode` and `autocomplete="off"`. The search field must not trigger the zoom-on-focus that iOS does on inputs under 16 px font.
- **The screen stays on while hammering.** Use the Screen Wake Lock API while a plan is in progress, where the browser supports it. This is a nice-to-have and the builder may drop it.
- **Verification.** A Playwright smoke test runs at 360×740 and 1280×800 viewports. It goes from welcome to first seed to a chosen recipe to marking hits, and asserts there is no horizontal overflow at 360 px. Screenshots of both viewports are kept as CI artifacts for review.

### 6.14 First step: rescue the sources

Before any new code, copy these into `legacy/` so nothing is lost:
- the current artifact files (`index.html`, `core.js`, `data.js`, `items.png`, `steps.png`);
- the scratch sources: `gen2.py`, `gen.py`, `data.old.js`, `chk.js`, `solveall.js`, the Java oracle `T.java` and the `java_*.txt` fixtures.

## 7. Left to the builder

- The visual design. Keep the current look (heat scale, step chips) as the starting point.
- The hash router implementation (a tiny hand-rolled one is fine).
- The ESLint and Prettier configs.
- Whether the component smoke tests use jsdom or happy-dom.
- Sticky chips vs. a pinned card on mobile (§6.13), chosen by trying both on a real phone.
- The exact atlas packing in the generator.

## 8. Settled with the author

- Repo name `mc-tfg-anvil`, so the Pages base path is `/mc-tfg-anvil/`.
- The code licence is MIT.

## 9. Risks

- **Asset licensing.** Icons are mod textures, and names come from mod lang files. Credit the mods in `NOTICE.md`, and remove anything an author objects to. The welcome and about texts say the project is unofficial.
- **Formula drift.** A future TFC version could change `computeTarget`. The Java oracle fixtures make that visible when they are regenerated against a new jar.
- **Pack version labels.** The instance shows different version strings: Core jar 0.9.36, while Prism's managed pack name is something else. The generator takes `--pack-version` explicitly, so the label is the author's choice, not a guess.
