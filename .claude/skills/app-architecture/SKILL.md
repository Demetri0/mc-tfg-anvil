---
name: app-architecture
description: Use when adding or changing a feature, a component, app state, an address (link) parameter, a stored field or preference, the dataset schema, a dataset-derived cache or search in this repository, or when deciding where new logic belongs (core, data, state or a component).
---

# App architecture

AGENTS.md has the module map and rules 1-10. This skill says why the layers are what they are, where a new piece
goes, and which guard rejects a break. The target and the migration to it are in
`docs/superpowers/specs/2026-12-29-target-architecture.md` (phases P1…P9); P1–P3 have shipped. A target marked "from P<n>" for P4–P9
does not exist yet, so until that phase build the new part the closest way the guards allow, never by copying a known break.

The guards decide, this text explains. Every rule below names the lint rule (`eslint.arch.js`, run by
`npm run lint`) or the test (`tests/unit/tooling/`, run by `npm test`) that fails a break; both run in
`npm run verify` and in CI, and a red build keeps the site on the old version.

## The layers

The table lives in `eslint.arch.js` (`LAYERS`, `ALLOWED`, `TYPE_ONLY`); `arch/layers` and
`tests/unit/tooling/architecture.test.ts` read the same table. A new folder or root file under `src/` needs a
`LAYERS` row, or both fail ("is in no layer").

| Layer        | Path                                                                                        | May import values from                                            | Types only from   |
| ------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------- |
| `core`       | `src/lib/core/`                                                                             | core                                                              | —                 |
| `data`       | `src/lib/data/`                                                                             | core, data                                                        | —                 |
| `view`       | `src/lib/data/view/`                                                                        | core, data, view                                                  | —                 |
| `share`      | `src/lib/share.ts`                                                                          | core, share                                                       | —                 |
| `state`      | `src/lib/state/`                                                                            | core, data, share, state, platform, prefs                         | —                 |
| `i18n`       | `src/lib/i18n/`                                                                             | core, view, paraglide, i18n                                       | data, state       |
| `platform`   | `src/lib/{github,platform,offscreen,wake-lock,version,router.svelte}.ts` (router: until P6) | core, platform                                                    | state             |
| `prefs`      | `src/lib/prefs.ts`, `src/lib/theme.ts`                                                      | core, prefs                                                       | —                 |
| `components` | `src/lib/components/`                                                                       | view, state, i18n, paraglide, components, platform                | core, data, prefs |
| `routes`     | `src/routes/`                                                                               | view, state, i18n, paraglide, components, platform                | core, data, prefs |
| `app`        | `src/App.svelte`                                                                            | view, state, share, i18n, paraglide, components, routes, platform | core, data, prefs |
| `main`       | `src/main.ts`                                                                               | app, platform, prefs                                              | —                 |

Why: `core` is the game's rules and nothing else, so it is pure and testable in Node (`tsconfig.core.json` checks
it without the DOM or Node types). `data` adapts the dataset to the domain. `data/view` and `state` are siblings on
top of `data`: what a component may compute with its own inputs, and the state it shows or changes. Components
render views and pass intents up, so they take `core` and `data` only as types. UI text (`paraglide`) stays above
`data` and `state`, so a game name never becomes UI text. Prefs are read and written through `ViewState` only, so
every place that shows one follows it. `svelte` is forbidden in `core`, `data`, `view`, `share`, `prefs`; `zod` is
allowed only in `data`; a bare import must name a package of `package.json` (no `$lib/…` alias). A re-export
(`export … from`, or `export { x }` of an import) passes on only its own layer's values; `data/view` alone may
re-export `core` and `data` (`REEXPORT` in `eslint.arch.js`), because it is the components' facade and its export
list is snapshot-tested. `import.meta.glob` and an `import()` of a non-constant specifier are rejected: they hide
imports from the table. Relative imports leaving `src/` fail lint and the graph test. G16 rejects `.svelte.ts` and permits only plain `.ts`/`.js`
under `core/` and `data/` (including `data/view/`); G15 walks the view surface recursively.

## Where new things go

- **A number on the card** (cost, count, price, target, plan, rule verdict): a field of `CardView`/`StepView`
  (`data/chain-view.ts`) or `ForgingPlan` (`data/view/card.ts`, from P4), unit-tested under `tests/unit/data/`.
  Until P4 a new one is a `ChainView` field in `chain-view.ts`.
- **A list a component shows** (picker groups, search rows, the metal list): a `data/view/` function (picker, search, metals from P7) taking the dataset and the component's own inputs (locale, query, a toggle).
  Its export list is snapshot-tested (`architecture.test.ts`, G15): a new export is a reviewed snapshot change.
- **A new page kind or selection kind:** the `Page`/`Selection` types and `placePatch` in `data/select.ts`, never a string compare elsewhere.
- **Opening something** (a goal, a page, a custom recipe): a `Nav` wrapper over `commit` in
  `state/nav.svelte.ts` (from P5). Until then a new `appState.setUi` call fails `arch/state-writers` everywhere
  but `nav.svelte.ts`: build the wrapper there first, or ask the owner.
- **A new chain option:** `NavTarget` and `options` in `Nav` (from P5), so it belongs to its goal.
- **A new shown preference:** a `setting()` in `ViewState` (`state/view.svelte.ts`) under its own
  `mc-tfg-anvil:*` key in `prefs.ts`, read through `useStores().view`.
- **A new link parameter:** parsed and built in `share.ts`, applied by `applyLink`, written back by `linkOf`
  (`state/links.ts`); a round trip in `tests/unit/lib/share.test.ts` and `tests/unit/state/links.test.ts`. It is
  runtime state, never `StoredState` or a pref.
- **A new dataset assumption** (uniqueness, a reference, a count): a check in `DatasetSchema.superRefine`
  (`data/schema.ts`) with a test in `tests/unit/data/schema.test.ts`, not optional chaining in a renderer.
- **A new dataset cache:** a `WeakMap` keyed by the dataset in `data/goals.ts`
  or in the view module that uses it, with no revalidation.

Read the place through `nav.page`, `nav.selection`, `nav.card` and `nav.customDraft`; compare a picker key with
`nav.isSelected(sel)`. Render a custom (null) name with `stepName`. Look goals and their metal or family up with
`goalById`, `metalByKey`, `familyByKey` from `data/goals.ts`, never `goalsOf(d).find(...)`.

## Invariants and their guards

| Invariant                                                                                 | Guard                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The layer table above                                                                     | `arch/layers`; `architecture.test.ts` (the import graph read without ESLint, value and type edges apart)                                                                                                                                                                                                                                                                                        |
| Core uses no host globals (`document`, `window`, `fetch`, `localStorage`)                 | `tsconfig.core.json` in `npm run check`; `architecture.test.ts` pins its config and its one-class shim; `@typescript-eslint/triple-slash-reference` rejects `/// <reference lib/types/path>` in `src/`                                                                                                                                                                                          |
| Only `App.svelte` writes the calculator's address (the router only the welcome entry)     | `arch/one-address-writer` (hash/href writes, `pushState`/`replaceState`, `location.assign`, markup `href="#/r/…"`)                                                                                                                                                                                                                                                                              |
| Only `App.svelte` sets the tab title, the page language and `inert`                       | `arch/app-only-dom` (`svelte:head <title>`, markup `inert`, `setAttribute('lang')`, `document['title']`, as well as the property writes)                                                                                                                                                                                                                                                        |
| Components read app state from the stores, not the DOM or storage                         | `arch/no-document-query` (`document.querySelector*`, `document.getElementById`, `localStorage`, `sessionStorage`)                                                                                                                                                                                                                                                                               |
| The stored page and selection are decoded and encoded only in `data/select.ts`            | `arch/decode-in-select` (`ui.group ===`, `startsWith('recipe:'/'family:')`, template literals starting so, anchored regexes)                                                                                                                                                                                                                                                                    |
| Components, routes, App and `state/` read the place from `Nav`, never the stored `ui`     | `arch/no-raw-ui` (except `nav.svelte.ts`, `links.ts`, `app-state.svelte.ts`, `storage.ts`)                                                                                                                                                                                                                                                                                                      |
| One writer per state method                                                               | `arch/state-writers` (`WRITERS` in `eslint.arch.js`, including `.call`/`.apply`/`.bind`: `setUi` → `nav.svelte.ts`; `setChain` → nowhere (the frozen callers go in P5); `setSourceId` → `dataset.svelte.ts`; `commit` → `nav.svelte.ts`, `links.ts`; `showUnavailable` → `links.ts`; no `.unavailable =`)                                                                                       |
| Components do not read the dataset; routes and components only pass it to a view function | `arch/no-dataset-read` (any `.dataset` but `documentElement.dataset`), `arch/no-dataset-scan` (`dataset.<x>`, destructuring from `dataset`)                                                                                                                                                                                                                                                     |
| UI text is never a game name (AGENTS rule 2)                                              | `arch/no-ui-as-game-name` (`{ en: m.x() }`, including computed locale keys); no `paraglide` edge from `core`, `data`, `view`, `state`, `prefs`                                                                                                                                                                                                                                                  |
| One tokeniser: words are split and normalised by `core/search.ts`                         | `arch/one-tokeniser` in `data/`, components, routes (`.split(<regex>)`, `.split(' ')`, `.match(<regex>)`, `.matchAll(<regex>)`)                                                                                                                                                                                                                                                                 |
| Chain options belong to their goal                                                        | from P5: `Nav` stores the chain with its goal key; `tests/unit/state/nav.test.ts`, flow `chain-card.test.ts`                                                                                                                                                                                                                                                                                    |
| A plan input resets the hit marks                                                         | `nav.cardKey` (from P5) and ChainCard's marks key (quantity, via, hit order); flow `hit-progress.test.ts`, one test per input. A new plan input joins both keys and gets its test there                                                                                                                                                                                                         |
| A loaded dataset is immutable and validated                                               | `validateDataset` deep-freezes; `tests/unit/data/schema.test.ts`                                                                                                                                                                                                                                                                                                                                |
| The stored document is shared by tabs; a format change is a new `version` + `migrate()`   | `tests/unit/state/storage.test.ts`, `tests/browser/state/app-state.test.ts` (AGENTS rule 7)                                                                                                                                                                                                                                                                                                     |
| `index.html`'s pre-paint script reads the same key as `theme.ts`                          | `architecture.test.ts`                                                                                                                                                                                                                                                                                                                                                                          |
| No escape hatch                                                                           | `@eslint-community/eslint-comments/no-use` (no inline config, `/* global */`, `eslint-disable` blocks), `no-restricted-disable` for `arch/*`, unused disables are errors; `svelte/comment-directive` is off, so a markup `<!-- eslint-disable -->` does nothing; `architecture.test.ts` checks no source file is ignored, each has its folder's rules on, and no markup holds an eslint comment |

Each rule is itself tested: `tests/unit/tooling/arch-policy.test.ts` has a snippet it must reject and one it must
permit. Weakening a rule in `eslint.arch.js` fails there.

## Forbidden, and what to do instead

| Forbidden                                                                                                                                                   | Rejected by                                    | Instead                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------- |
| a `core` or `data` value import in a component or route                                                                                                     | `arch/layers`                                  | a `data/view/` function or a view field; `import type` is fine  |
| a pref or `theme.ts` value in a component (`metalsMain`, `setTheme`)                                                                                        | `arch/layers`                                  | a `ViewState` setting through `useStores().view`                |
| `location.hash =`, `history.pushState`, a markup `href="#/r/…"`                                                                                             | `arch/one-address-writer`                      | a `Nav` intent (from P5); App writes the address                |
| `document.title =`, `document['title'] =`, `documentElement.lang =`, `setAttribute('lang')`, `setAttribute('inert')`, `svelte:head <title>`, markup `inert` | `arch/app-only-dom`                            | App owns them; modal presence from P9 (`state/modal.svelte.ts`) |
| `appState.ui.group === 'fav'`, `sel.startsWith('recipe:')`                                                                                                  | `arch/decode-in-select`, `arch/no-raw-ui`      | `nav.page`, `nav.selection`, decoders in `select.ts`            |
| `datasetState.dataset` in a component, `dataset.metals.find(…)`                                                                                             | `arch/no-dataset-read`, `arch/no-dataset-scan` | a view field; pass `dataset` to a `data/view/` function         |
| `{ en: m.custom_title() }`                                                                                                                                  | `arch/no-ui-as-game-name`                      | a `null` name the component renders with `stepName`             |
| `title.split(/\s+/)` in `data/` or a component                                                                                                              | `arch/one-tokeniser`                           | `words()`/`normalize()` of `core/search.ts` (exported)          |
| `// eslint-disable-next-line arch/…`, `/* eslint … */`, `/* eslint-disable */`                                                                              | `eslint-comments` rules                        | change the design                                               |

## What the guards cannot see

Review must catch: regex spellings `/recipe:/` and `/^(?:recipe)/` (and their family equivalents), a method taken off its object first (`const { setUi } = appState`),
an aliased location (`const h = location; h.hash = …`), `element.inert = true`, a value passed on by assignment
(`export const run = solve` in a state file), `(globalThis as …).document` in core, a dynamic markup `href={…}` building a calculator address,
`navigation.navigate()`, `'recipe:' + id` by concatenation, a renamed dataset prop (`const d = dataset; d.metals`),
`.split(RE)` with the regex in a variable, a component typed with `UiState` as a prop. Each one is the break its
rule names, spelled so a syntax rule misses it. Other release-1 spellings left to review are
`s.split(':')[0] === 'family'`, `window.document.querySelector(...)`, `globalThis['localStorage']`,
a literal `<a href="./#/r/x">`, `window.open('#/r/x', '_self')`, `Object.assign(location, { hash })`,
`import { m as t }` followed by `{ en: t.x() }`, and `.split(new RegExp(...))`. These require broader receiver,
URL, import-binding or expression tracking than the current cheap syntax selectors.

## Accepted exceptions

- **`Icon` reads the atlas** (`datasetState.atlas` from P4; `datasetState.dataset.icons` until then): the atlas is
  how any cell index is drawn, one resource of the loaded source shared by every icon, not a fact of a step or
  an item. Threading it through every view would put a rendering resource into the domain views.
- **`wake-lock.ts` is page-global** by design: one ChainCard holds it at a time (its header says so from P9).
- **`chain_plate_hint`** names GregTech machines in `messages/` by the owner's decision (AGENTS rule 2).
- **`SideDrawer.svelte`'s `// eslint-disable-next-line svelte/no-dom-manipulating`**: the one allowed form of a
  disable comment, for a non-arch rule.

## The ratchet

The breaks that existed when the guards came in (128 findings, spec 5.1) are frozen in `eslint-suppressions.json`
and `tests/unit/tooling/arch-baseline.ts` (each with its M/F id and the phase that removes it), and the 42 forbidden
imports in its `KNOWN_EDGES`. After P3: 74 findings and 32 edges; `arch-baseline.ts` is the live count.
Each frozen edge now lists its permitted original imported value names; aliases do not admit a new name.
The graph test (`architecture.test.ts` in `npm test`), not lint, enforces the frozen value names.
A swap of frozen value names named by a phase spec section is allowed when the edge’s name list does not grow.
They only shrink; P9 deletes both.

- Never add to `eslint-suppressions.json` or `KNOWN_EDGES`, never raise a frozen count, never re-baseline with
  `--suppress-all`, never disable or weaken an `arch/*` rule. `tests/unit/tooling/suppressions.test.ts` and
  `architecture.test.ts` fail if you do.
- A phase that fixes a break runs `npx eslint src --prune-suppressions` and deletes the same entry (and its
  `KNOWN_EDGES` lines) from `arch-baseline.ts` in the same commit. Lint fails while a fixed entry is still listed.
- Do not swap a fixed violation for a new one of the same rule in the same file to keep a count.
- If a guard blocks a change you need, change the design or ask the owner; the guard is not the problem.

## Before you reply

Name, for the change: the layer of each new piece; each invariant it touches and the guard or test that covers it
(the rule id or the test file above, or the test you added); and, if it touches a known break, its phase or M/F id
from `arch-baseline.ts`, without copying the break.
