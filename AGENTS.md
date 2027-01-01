# AGENTS.md

Guide for AI agents and humans working on this repository. Read it before changing anything.

## What this is

A static Svelte 5 web app, hosted on GitHub Pages at `/mc-tfg-anvil/`, that computes TerraFirmaCraft anvil targets for TerraFirmaGreg-Modern:

- target = `40 + Xoroshiro(seed).forkPositional().fromHashOf(recipeId).nextInt(74)`, the formula of TFC's `AnvilRecipe.computeTarget`;
- the shortest hit plan that ends exactly on the target, never leaves work 0…150, and meets the recipe's rules on its last three hits.

The design is in `docs/superpowers/specs/2026-12-02-anvil-calculator-design.md`. The implementation plan is in `docs/superpowers/plans/`.

## Commands

| Command                                                                                                        | What it does                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                                                                                  | Vite dev server                                                                                                                                     |
| `npm run build` / `npm run preview`                                                                            | production build into `dist/` / serve it                                                                                                            |
| `npm run check`                                                                                                | `svelte-check` + `tsc` (strict)                                                                                                                     |
| `npm run lint`                                                                                                 | ESLint + Prettier check (`npm run format` fixes formatting)                                                                                         |
| `npm run i18n:check`                                                                                           | `messages/en.json` and `messages/ru.json` have the same keys, every key is used                                                                     |
| `npm test`                                                                                                     | all Vitest tests: `unit` (Node) and `browser` (real Chromium and Firefox)                                                                           |
| `npm run test:unit` / `npm run test:browser`                                                                   | one Vitest project only                                                                                                                             |
| `npm run e2e`                                                                                                  | Playwright on phone (360×740), desktop Chrome and Firefox; run `npm run build` first                                                                |
| `npx playwright install chromium firefox`                                                                      | one-time browser download for e2e and the browser test suite                                                                                        |
| `npm run visual`                                                                                               | Build and check screenshots via `bash scripts/visual.sh` (Docker, pinned Playwright image); run after CSS or data changes                           |
| `npm run visual:update`                                                                                        | Rewrite visual baselines in the same Docker image; inspect every changed PNG                                                                        |
| `npm run search-eval:update`                                                                                   | Record ranks after an intended ranking change or a new bundled version                                                                              |
| `npm run coverage`                                                                                             | v8 coverage of the unit and Chromium browser runs into `coverage/` (HTML); fails under the thresholds in `vite.config.ts`; caps ×3 in this run only |
| `npm run verify`                                                                                               | everything except e2e and visual; run it before every commit                                                                                        |
| `pip install -r tools/datagen/requirements.txt`, then `python3 -m unittest discover -s tools/datagen/tests -v` | data generator tests                                                                                                                                |

## Module map

```
src/lib/core/        pure logic, no DOM, no Svelte: target formula, rules, solver, seed parsing, search, recipe-id check,
                     version comparison (semver.ts); recovery.ts corrects known hits and replans a piece;
                     chain.ts builds the producer graph (buildGraph) and resolves quantities and variants (chainTo)
src/lib/data/        DataSource interface, async source registry (registry.ts: BUNDLED_PACK_VERSIONS, newest first),
                     Zod dataset schema, bundled source,
                     select.ts: decoders (pageOf, parseSelection, selKey, placePatch, goalOfAddress, cardState) and browse lists;
                     entries.ts: picker, search and favourite entries, makingGoals;
                     plan-groups.ts groups adjacent hits for plan and recovery rows;
                     chain-view.ts turns the core chain into named steps, materials and variant choices (and via rules), which view/card.ts (`cardView`) assembles into the card;
                     goals.ts: the goal indexes (goalById, familyByKey, metalByKey), WeakMaps of the frozen dataset
src/lib/data/view/   the only data functions components may call; a fixed, snapshot-tested list. names.ts (nameIn,
                     altName, withAlt, isWeld, GROUPS, LOCALES), card.ts (cardView, ForgingPlan); picker.ts, search.ts, metals.ts render browse lists; custom.ts and pack.ts validate forms and pack notes; recovery.ts renders forging rows and correction panels
src/lib/state/       versioned localStorage document, view settings (view.svelte.ts: shown preferences and Recent, plus the tab's hit order), seed library, UI state (Svelte 5 runes); stores.svelte.ts: App
                     creates the state and hands it down by context (useStores()), so each App or test has its own;
                     links.ts maps the address to the state and back; nav.svelte.ts (the read side and the intents) the open page,
                     selection and chain options and the intents that change them; router.svelte.ts: the hash router
                     (#/welcome, everything else is the calculator); modal.svelte.ts owns modal presence
src/lib/i18n/        locale detection/switching around Paraglide, labels for steps and rules, seeds (labels.ts: seedLabel names a seed)
src/lib/paraglide/   generated by Paraglide (git-ignored); `npm run paraglide` rebuilds it
src/lib/platform.ts  Apple-platform check for the ⌘K hint, reduced-motion check
src/lib/prefs.ts     small view preferences under their own localStorage keys (Favourites grouping, Main/All metals,
                     recently opened items, the work bar's look, the hit order)
src/lib/offscreen.ts watches when an element scrolls up under the sticky search bar (the compact sticky card)
src/lib/wake-lock.ts keeps the phone screen on while a plan is in progress
src/lib/theme.ts     auto/light/dark theme under its own localStorage key; index.html applies it before paint
src/lib/github.ts    the pack's latest GitHub release, cached 6 h, and the project's repository link
src/lib/version.ts   the release from package.json (Vite `define`) and the changelog link, shown in the footer
src/lib/share.ts     the address format (pure): recipe, metal page, Other page, Favourites, seed, quantity and producer
                     variants; src/lib/state/links.ts maps it to the state
src/lib/components/  Svelte components: SeedForm is shared by Welcome and the menu; ChainCard owns the full chain and progress; ForgeStep, WeldStep,
                     StepDetails and PlanChips render steps; FixPanel corrects a hit or run; WorkEditor sets a lost-count origin with a native slider; ChainCompact renders sticky rows with tappable chips;
                     PackSwitch picks the pack version (menu); GithubStars is the star button (github-buttons);
                     AnvilRuler is a forging's work bar, laid out like the game's ruler, in the look the menu
                     picks (ruler/: RulerStandard, RulerSimple)
src/routes/          screens: Welcome, Calculator (hash router)
messages/            UI translations (Paraglide), one JSON file per locale
public/data/<ver>/   generated dataset.json + icons.png (items and step icons, 32 px cells), committed, one folder
                     per bundled pack version
tools/datagen/       Python generator of public/data from a TFG instance
exports/<ver>/       git-ignored local backup of each bundled version's `/kubejs export` (+ instance.cfg, options.txt)
tools/java-oracle/   Java program that produced the target fixtures from the game's own code
tests/README.md      how to write tests here: levels, queries, waiting, data, helpers (read it before adding a test)
tests/unit/          Vitest in Node: pure logic (core, data, share links, state/links, migrate); no DOM; 2 s cap
                     tooling/ checks that pinned versions and test rules agree, and the architecture guards
                     (arch-policy, architecture, suppressions; the locked empty baseline in arch-baseline.ts)
tests/browser/       Vitest Browser Mode in Chromium and Firefox: lib/, state/, i18n/ (browser APIs), components/
                     (one component), flows/ (the App), layout/ (360 px, 44 px); 10 s cap; support/ (render, network, fakes,
                     queries, matchers, actions)
tests/fixtures/      dataset-builder.ts and datasets.ts, targets/ = ground truth from the game, game-rules.ts =
                     the game's verdict on a plan, search-eval judgments and rank snapshots
e2e/                 Playwright tests
scripts/             check-i18n.mjs (locale key parity, unused keys)
eslint.arch.js       the layer table (LAYERS, ALLOWED, TYPE_ONLY) and the arch/* lint rules; the suppression file
                     stays absent and the frozen architecture baseline stays empty
tsconfig.core.json   checks src/lib/core without the DOM or Node types (part of `npm run check`)
.claude/skills/      project skills (see Skills below)
legacy/              the original single-page artifact and scratch scripts; read-only reference
```

## Skills

Project skills in `.claude/skills/`, for the work that keeps coming back:

- `release`: ship to the live site (every merge into `main` deploys): version, CHANGELOG, tag, the deploy.
- `regenerate-data`: rebuild `public/data` from the game instance and check the result.
- `visual-check`: screenshot the built app in Russian and dark theme, on desktop and phone.
- `writing-tests`: add, move or fix a test the way `tests/README.md` says, including regression tests and slow tests.
- `app-architecture`: where new logic, state, link parameters, preferences and dataset checks belong, and the
  invariants a change must keep (migration record: `docs/superpowers/specs/2026-12-29-target-architecture.md`).

## Rules

1. **No hardcoded UI strings.** Every text a user sees comes from `m.*()` (Paraglide). Add the key to both `messages/en.json` and `messages/ru.json`. English is the base locale.
2. **Game names are data, not UI strings.** Item, metal and input names come from the dataset (`nameIn(name, locale)`), never from `messages/`. The one exception is `chain_plate_hint`, which names GregTech machines by the owner's decision.
3. **Data only through `DataSource`.** The UI never imports dataset files directly. Everything about sources is async, including `listSources()`.
4. **`src/lib/core` stays pure.** No imports from Svelte, the DOM or `src/lib/state`.
5. **Every bug fix gets a regression test** that fails before the fix.
6. **Never edit `public/data/` by hand.** Regenerate it with the generator. Fix names through `tools/datagen/overrides/names.<locale>.json`.
7. **Never reset users' stored state.** Change `StoredState` only with a new `version` and a `migrate()` step plus a test.
8. **Code, comments and docs in English.** Russian lives only in `messages/ru.json`, dataset names and name overrides (`tools/datagen/overrides/names.ru.json`, form nouns included as `kind:<form>`) and search synonyms (`tools/datagen/overrides/synonyms.json`). The one exception is the Russian adjective endings the search strips (`src/lib/core/search.ts`): they are matching rules, not text.
9. **Mobile first.** No horizontal overflow at 360 px, touch targets at least 44×44 px, nothing only on hover. The GitHub star button keeps its original size (owner's decision).
10. **Tests follow tests/README.md.** Load the `writing-tests` skill before adding, changing or fixing a test. ESLint enforces part of it (eslint.tests.js).
11. **Keep the layers.** The allowed imports are the table in `eslint.arch.js` (`npm run lint` and
    `tests/unit/tooling/architecture.test.ts` enforce it). Components render views from `src/lib/data/view/` and `Nav`,
    and open things through `Nav`; only `App.svelte` writes the calculator's address.
    `eslint-suppressions.json` must stay absent, `FROZEN` and `KNOWN_EDGES` empty; never add a suppression or
    disable an `arch/*` rule. Load the
    `app-architecture` skill before adding a feature, state, a link parameter, a preference or a dataset field.

## How to

- **Add a UI language:** add the locale to `project.inlang/settings.json`, create `messages/<locale>.json` with every key, extend `LOCALES` in `src/lib/data/schema.ts`, and add its label to the `labels` record in `src/lib/components/LocaleSwitch.svelte` (the options come from `LOCALES`; a locale without a label is a type error). Game names in that language need more: `LocalizedNameSchema` (`schema.ts`) names `en` and `ru` explicitly (the search index in `src/lib/data/entries.ts` follows `LOCALES`), and the generator writes only `('en', 'ru')` (`generate.py`, `extract.py`) with Russian form nouns from `overrides/names.ru.json`.
- **Regenerate data for a pack version:**
  `python3 tools/datagen/generate.py --instance <prism instance>/minecraft --pack-version <version>`.
  The instance needs a fresh `/kubejs export` (in game) and must be of that pack version: keep the old version's
  instance while its data is bundled, and copy its export to `exports/<version>/` (git-ignored backup). Then add the version to the front of `BUNDLED_PACK_VERSIONS` in
  `src/lib/data/registry.ts` and run `npm run verify`. Run `npm run visual`; inspect every changed PNG before
  `npm run visual:update`, and run `npm run search-eval:update` for a new version or an intended rank change. A generator change is rebuilt and checked for every bundled
  version (`.claude/skills/regenerate-data/SKILL.md`).
  When regenerating a version that is already bundled (a generator fix), pass `--generated-at` with the current
  `generatedAt` from its `dataset.json`, so the diff shows only what the fix changed. A full run takes a few minutes.
  Every icon is drawn from the canonical item the dataset names (TFG replaces many TFC items with GT ones), so an
  item has one icon everywhere.
- **Russian family names come from the game:** the item name without its metal, as most of the family's metals
  give it ("Оголовье кирки (Медь)" → "Оголовье кирки"; `game_family_name` in `extract.py`), like the English ones.
  A `family:` override is only for what the game cannot give: a name no metal-free form exists for, or a mod
  suffix that tells apart families the game names alike ("Решётка (Create)").
- **Add a search synonym:** a word players use that no game name holds ("лампа" for "Недоделанный фонарь"): add it
  under the family key in `tools/datagen/overrides/synonyms.json` and regenerate. The dataset carries it as the
  family's `synonyms`; search treats it as one of the family's names, the UI never shows it. A metal's synonym
  goes under `metal:<metal key>` and becomes one of its names for search and the metal page ("Железо" and "Iron"
  for cast iron, which the game renamed).
- **Fix a name:** add `"family:<family key>"`, `"recipe:<recipe id>"`, `"metal:<metal key>"` or `"item:<item id>"` (any item, anvils included) with the name to `tools/datagen/overrides/names.<locale>.json` and regenerate. Family keys are in `dataset.json`.
- **Release:** every change to `main` deploys, so every merge is a release with a version, a `CHANGELOG.md`
  section and an annotated `v<version>` tag. `main` takes changes only through a pull request whose required checks
  pass (ruleset "Protect Main", no bypass); release tags `v*` cannot be moved or deleted. Follow
  `.claude/skills/release/SKILL.md`.
- **Check the target formula against a new game version:** see `tools/java-oracle/README.md`.

## Behaviour worth knowing

- **View preferences and Recent have one owner:** `ViewState`. Main/All metals, Favourites grouping, theme and the
  work bar's look follow other tabs live, as does Recent (including an open search panel). Hit order is read at
  start and stays local to the tab: changing it clears hit marks and corrections, so another tab must never reset a plan in progress.
- **Tabs share the seed library and favourites.** The chosen recipe, metal, active seed and pack version stay per tab, so another tab or a shared link opened elsewhere never resets a plan in progress. Every change re-reads the stored document and merges it before saving (`mergeIncoming` in `storage.ts`), so a tab that missed another tab's change (one restored from the back/forward cache re-reads on `pageshow`) never drops its seeds or favourites; a tab whose saves fail keeps working from memory and stops re-reading.
- **Favourites** store concrete recipe or weld goal ids in `StoredState.favourites` (version 2). They are global, shared between tabs; ids missing from the current dataset are kept but hidden. Toggle a favourite only in the chain card header.
- **Several pack versions are bundled** (`BUNDLED_PACK_VERSIONS`, newest first). The newest loads unless the user picks
  another in the menu. The pick applies to this tab and is saved as the default for tabs opened later
  (`StoredState.sourceId`, read only at start; picking the newest clears it, so a new version is followed by itself).
  While the picked version loads, the card stays; if it fails, the current version stays with a message and nothing
  is saved. After a failed start, picking a version loads it.
  The header and the welcome screen show the loaded dataset's `packVersion`. "(latest)" next to the newest is shown
  only when the pack's GitHub releases confirm it (`src/lib/github.ts`, cached 6 h under
  `mc-tfg-anvil:upstream-latest`); a newer release there shows a note instead, and no answer claims nothing.
- **The GitHub star button** (`github-buttons`, at its original size) sits in the header on screens 600 px and wider
  and in the menu; it draws itself in the page's theme and fetches the count from GitHub on its own.
- **Search** (`src/lib/core/search.ts`, `searchEntries`/`searchResults` in `src/lib/data/entries.ts`) indexes an
  item's family name and, its synonyms and, per metal, its metal names, in-game output names and input names. Normalized document
  words and word-pair scores are cached. Russian word forms meet (plurals, cases, fleeting vowels, adjective and
  noun); swapping adjacent letters is one typo. Name coverage ignores the metal and short joining words.
  The option order is query-named metal, browsed metal, starred, then cheapest. The browsed metal gets a small
  preference among near-equal rows. A favourite gets a bounded bonus only on strong matches, and a prefix cannot
  overtake the best whole-word match through that bonus. Weak rows below half the best score are hidden. Equal rows
  prefer more metal options, shorter titles, then the opened option's tier. Metal aliases come from item names in
  the dataset. Metal pages appear for whole names, unambiguous name suffixes and unique prefixes of at least three
  letters; both item and metal searches retry the other keyboard layout. When every word together finds nothing,
  relaxation drops dead words, short joining words, then common words until something matches. Rows use the output
  names of the items they open. SearchBox renders 30 item rows initially and reveals more on scroll or keyboard
  navigation. An empty field lists Favourites, then the last eight opened items (`mc-tfg-anvil:recent`, outside
  `StoredState`). `tests/unit/data/search-quality.test.ts` checks real queries; `search-eval.test.ts` checks
  that no frozen audit judgment ranks lower than its recorded rank on every bundled version
  (`tests/fixtures/search-eval.ranks.<version>.json`; `npm run search-eval:update` after an intended change).
- **Favourites can be grouped by metal** (a switch on the Favourites page, default on) under its own localStorage key `mc-tfg-anvil:fav-grouped`, outside `StoredState` (`src/lib/prefs.ts`).
- **The metal menu has a Main / All switch** (default Main) under its own localStorage key `mc-tfg-anvil:metals-main`, outside `StoredState`. Main lists the pack's main progression metals, marked `main` in the dataset from `tools/datagen/overrides/progression.json`; the open metal stays listed. Search, links and favourites reach every metal. A metal's tier is the anvil most of its forging recipes need (welds do not count), and metals are ordered by tier, then main metals in progression order, then the rest by English name: fixed facts
  only, so a pack version that adds recipes does not reorder the menu.
- **A metal page starts with "Making the metal"** (under Favourites): the steps that make that metal's ingot, found from data (`makingGoals`). A plate forged from a double ingot shows a fixed hint that machines make plates from fewer ingots (`chain_plate_hint`).
- **A metal page shows only its own items.** A family recipe is looked up in the open metal; a recipe outside a
  family (the red steel bucket, the paper) shows only on its own page and in Favourites. Elsewhere an alert says
  that the metal does not make it, or which metal does; the address keeps the choice, so its page brings it back.
- **The chain card is titled by the item it makes** (the output name, as in Favourites and the tab title), not
  by the family's metal-less name; the metal shows under the title only when the title does not name it.
- **The menu and metal drawer are modals:** focus moves in, Tab stays inside, and focus returns to the opener.
  `Stores.modal` tracks their presence; App makes the page behind `inert`, and Ctrl+K is ignored while either is open.
- **The address is the screen's state** (`docs/superpowers/specs/2026-12-05-address-is-the-state-design.md`): `#/r/<recipe id>?seed=…[&rules=…][&at=<metal>|other|fav][&n=<quantity>][&via=<producer ids>]`, `#/m/<metal>?seed=…[&item=<family>]`, `#/other?seed=…`, `#/fav?seed=…`. Every change is a history entry (`pushState`), so Back and Forward undo and redo; `App.svelte` applies the address on load and on `hashchange`, `src/lib/state/links.ts` converts both ways. Storage only remembers where the user stopped, for an address without a seed or page. A recipe the loaded
  pack version does not have (and no `rules` marking it custom) changes nothing: the address stays, a notice names
  the id, no card shows, and the address is applied again when the pack version changes. A seed in the address that the library has becomes the active one (`AppState.openSeed`); any other is temporary, never added to the library unless the user presses "Save to library" in the menu.
- **Each forging shows the game's work bar** (`AnvilRuler`): labels every 20, ticks every 10 and 5, the bar striped
  unit by unit as in the game (each value one unit-wide column), the red target arrow above and the green work arrow
  below, which follows marks and corrections, so the player can match it against the game. Its greys follow the site's
  theme; the arrows keep the game's colours. The menu offers a Simple look (plain lines) instead; the choice
  lives under `mc-tfg-anvil:ruler`, outside `StoredState`, and reaches every bar through `useStores().view`. Ideas for recovering from a wrong hit, of which this is the first step,
  are in `docs/ideas/2026-12-25-anvil-mistake-recovery.md`.
- **The hit order** (`solve` in `src/lib/core/solver.ts`): among the plans with the fewest hits the solver takes
  the safest (fewest buttons that would break the piece if pressed by mistake, so big pluses come first), then, in
  the menu's Pairs order, the one with fewest runs of three equal hits (the game shows only the last three hits, so a
  miscount inside a longer run does not show), then the fewest button changes. Runs is the default (owner's decision,
  2026-12-26); the choice lives under `mc-tfg-anvil:order`, outside `StoredState`. `solve` also plans from the middle
  of forging: from the work now, counting the hits already made for the rules.
- **The chain card shows every step** in working order, including welds, with a separate target and hit plan for each forging. The quantity stepper updates runs, materials and spares. Intermediate variants change the route; a goal sibling opens a new goal. `n` is the goal output quantity (1…999, omitted at 1); `via` is a comma-separated list of non-default producer ids. Both live only in runtime state and the address, never storage. Hit marks and corrections stay in tab memory and clear when seed, goal, pack, custom rules, quantity, variants or the hit order change. The existing PlanChips chips are used in the card and compact view; a chip tap opens the correction panel; marks are set from it (owner’s decision, 2026-12-29, replacing 2026-12-08).
- **Mistake recovery:** a chip identifies where the piece left the plan, without requiring prior marks. One extra press, one fewer in a run, or a different pad button replans immediately; Undo restores the previous correction. Corrections remain in tab memory only. The compact chip opens the same panel and scrolls to its forging. Next piece explicitly clears a repeated forging. Lost count opens a larger ruler with a native range and −1/+1 buttons; the number is shown as an owner trial (WorkEditor.showNumber hides it). Applying forgets earlier hits, starts from the set value with an empty history and shows a restart mark. Undo restores the previous piece. Like corrections, it stays in tab memory and follows every G7 reset.

## CI

`.github/workflows/deploy.yml` runs `verify`, the generator tests and the Playwright flow on every push to `main`, every pull request and a manual run (`gh workflow run deploy.yml --ref <branch>`, which never deploys), then deploys `dist/` to GitHub Pages from `main`. The `main` ruleset requires `build`, `visual`, `coverage`, `audit` and `dependency-review` to pass on a pull request
up to date with `main` before it merges. The `visual` job checks screenshots in the pinned
`mcr.microsoft.com/playwright:v1.66.1-noble` Docker image and uploads failures as `visual-diff`. The `coverage` job runs `npm run coverage` and uploads the HTML report as `coverage`. Deploy needs
`build`, `visual` and `coverage`; a red visual job leaves the site on the old version. Playwright runs three projects (phone, desktop Chrome, desktop Firefox); their report and failure traces are uploaded as the `e2e-report` artifact.

`.github/workflows/security.yml` runs `npm audit --audit-level=high`, CodeQL (JavaScript/TypeScript, Python, the
workflows) and, on pull requests, the dependency review; it is separate from deploy, so a new advisory in a dev tool
does not freeze the site. `.github/dependabot.yml` opens weekly update pull requests for npm (minor and patch
grouped, each major alone), GitHub Actions and the generator's Python packages (`tools/datagen/requirements.txt`).
A Playwright update also moves the visual image tag (`tests/unit/tooling/visual-version.test.ts` fails until it does).
