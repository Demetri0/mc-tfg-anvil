# Responsibility inventory (as of `5623633`, after v0.10.1 fixes F1–F5)

Read-only survey of every file under `src/` except `src/lib/paraglide/`. Line numbers are for `5623633`; the review
(`docs/superpowers/specs/2026-12-28-architecture-review.md`) cites `fb14aa8`, so its numbers are stale.
"→" = imports, "←" = imported by. 62 files, 7760 lines (incl. 150 of `app.css`).

## 1. Per file

### `src/` root

| Path | Lines | Does | Exports | → | ← | State / side effects |
| --- | --- | --- | --- | --- | --- | --- |
| `main.ts` | 17 | mounts App, applies theme | default app | App, app.css, theme, fonts | — | `applyTheme(getTheme())` :13 (reads `mc-tfg-anvil:theme`), `mount` |
| `App.svelte` | 148 | shell; owns address read/write; menu open; welcome vs calculator; unavailable notice | — (prop `stores`) | Header, LoadState, MenuDrawer, router, i18n/locale, paraglide m, share, state/links, state/stores, Calculator, Welcome | main.ts, tests/browser/support/render.ts | `$state menuOpen, pending`; plain `rewriteInPlace`, `previousGoal`, `appliedDataset`; reads `location.hash` :39,58,79,93; `history.replaceState/pushState` :80-81; `hashchange` listener :102; `document.documentElement.lang` :87; `document.title` :88; `inert` attribute :26; effect resets chain :74-77; `datasetState.reload()` :91; `appState.dispose` :20 |
| `app.css` | 150 | global palette, base styles | — | — | main.ts | — |

### `src/routes/`

| Path | Lines | Does | Exports | → | ← | State / side effects |
| --- | --- | --- | --- | --- | --- | --- |
| `Calculator.svelte` | 237 | resolves the card goal, the alert text, builds the card view, wires chain callbacks, footer | — | share, version, CustomRecipe, ChainCard, data/chain-view, MetalNav, RecipePicker, SearchBox, data/schema, data/select, i18n/locale, m, state/stores, svelte/reactivity, prefs | App | `$state pickerOpen`; `MediaQuery` :21; `recentGoals.add` in effect :29-31 (writes `mc-tfg-anvil:recent`); **`location.hash =` :40**; `window.scrollTo` :36,47; `document.title` effect :78-87 |
| `Welcome.svelte` | 224 | intro + first-seed form | — | AnvilArt, core/seed, m, router, state/stores | App | `$state seed,name,tried`; `navigate()` :22,40 (history write via router) |

### `src/lib/core/` (pure)

| Path | Lines | Does | Exports | → | ← | State |
| --- | --- | --- | --- | --- | --- | --- |
| `chain.ts` | 120 | producer graph, cheapest route, aggregated runs | Producer, ItemInfo, Graph, ChainOptions, ChainStep, Chain, buildGraph, chainTo | — | data/chain-view, data/select | — |
| `ids.ts` | 4 | recipe id regex | RECIPE_ID_RE, isRecipeId | — | CustomRecipe, data/schema, share | — |
| `md5.ts` | 56 | MD5 | md5 | — | core/target | — |
| `rules.ts` | 39 | rule parse + tail verdict | RULE_TYPES, RULE_ORDERS, RuleType, RuleOrder, Rule, parseRule, stepIsType (internal only), ruleMetByTail | steps | ChainCard, CustomRecipe, RuleList, StepDetails, solver, schema, i18n/labels, share | — |
| `search.ts` | 404 | fuzzy scoring, Russian stems, layout swap | ruStem (unused), ruStems, SearchDoc, DocMatch, matchDoc, otherLayout, isPrefixOfName, isNameOf | — | data/entries | module caches: `stemCache` Map :106 (unbounded), `pairCache` Map :147 (cleared >200), `prepared` WeakMap<SearchDoc> :245 |
| `seed.ts` | 24 | seed text → bigint | ParsedSeed, parseSeed | — | MenuDrawer, app-state, seed-label, Welcome | — |
| `semver.ts` | 10 | dotted version compare | compareVersions | — | PackSwitch | — |
| `solver.ts` | 124 | BFS hit plan; simulate; formatPlan | HIT_ORDERS, HitOrder, solve, simulate, formatPlan | rules, steps | ChainCard, ForgeStep, MenuDrawer (type), StepDetails, prefs, state/view | `FATAL` table :30 |
| `steps.ts` | 29 | step ids/values, WORK_LIMIT | STEP_IDS, StepId, STEPS, WORK_LIMIT, stepValue | — | 13 files (AnvilRuler, ForgeStep, HeatScale, PlanChips, RuleList, StepDetails, RulerSimple, RulerStandard, rules, solver, chain-view, schema, labels) | — |
| `target.ts` | 18 | TFC target | computeTarget | md5, xoroshiro | ChainCard | — |
| `xoroshiro.ts` | 62 | Xoroshiro128++ | Xoroshiro | — | target | — |

### `src/lib/data/`

| Path | Lines | Does | Exports | → | ← | State / side effects |
| --- | --- | --- | --- | --- | --- | --- |
| `bundled.ts` | 32 | bundled DataSource | createBundledSource | source | registry | `fetch` :18; `import.meta.env.BASE_URL` |
| `chain-view.ts` | 138 | named chain view; via filter/choice; custom view | StepView, Solved, ChainView, inputLabels, plateFromDoubleIngot, customView, chainView, allowedVia, chooseVia | core/chain, core/steps, schema, select | ChainCard, ChainCompact, ForgeStep, StepDetails, WeldStep, state/links, Calculator | per-call `Map` of goals :67; nested `chainTo` per option :89 |
| `entries.ts` | 397 | picker entries, making goals, search entries/ranking/relaxation, metal matches, aliases | Entry, makingGoals, groupEntries, SearchOption, SearchEntry, metalAliases, searchEntries, SearchResult, searchResults, favouriteEntries, favouriteResults, relaxedSearch, metalMatches | core/search, select, schema | RecipePicker, SearchBox | `aliasCache` WeakMap<Dataset> :114 |
| `registry.ts` | 10 | bundled versions list, listSources | BUNDLED_PACK_VERSIONS, listSources | bundled, source | state/dataset | — |
| `schema.ts` | 205 | Zod dataset schema + superRefine; name helpers | LOCALES (no importer), Locale, GROUPS, LocalizedNameSchema, WeldSchema, ItemSchema, DatasetSchema, Dataset, Recipe, Weld, Item, Goal, isWeld, Family, Metal, Group, LocalizedName, nameIn, altName, withAlt | zod, core/ids, core/rules, core/steps | 16 files | — |
| `select.ts` | 139 | goal list, page/selection resolution, alert, browse metals, graph | goalsOf, groupMetals, resolveSelection, Elsewhere, elsewhere, browseMetals, mainMetals, browsePlace, browseMetal, selOf, producerOfGoal, graphOf, siblingsOf, favouriteGoals | schema, core/chain | ChainCard, MetalNav, RecipePicker, SearchBox, chain-view, entries, state/links, Calculator | `goalLists` WeakMap :5 (length heuristic, F9); `graphs` WeakMap :116 |
| `source.ts` | 35 | DataSource contract, DataLoadError, validate | DataSource, DataLoadErrorKind, DataLoadError, validateDataset | schema | bundled, registry, state/dataset | — |

### `src/lib/state/`

| Path | Lines | Does | Exports | → | ← | State / side effects |
| --- | --- | --- | --- | --- | --- | --- |
| `app-state.svelte.ts` | 252 | stored doc as runes, tab sync, seeds, favourites, ui, chain, unavailable, sourceId | CurrentSeed, ChainState, AddSeedResult, createAppState, AppState | core/seed, storage | dataset.svelte, links, seed-label, stores | `$state unavailable, chain, doc, persistent, newerVersion, linkSeed`; `window` `storage` + `pageshow` listeners :79-80 (removed by `dispose`); writes `mc-tfg-anvil:v1:state` through `saveState`; `crypto.randomUUID` |
| `dataset.svelte.ts` | 113 | load / switch the DataSource | DatasetStatus, createDatasetState, DatasetState | data/registry, schema, source, app-state | stores | `$state status, dataset, error, source, sources, switching, switchingVersion, switchError`; plain `generation`, `activeSourceId` (from `app.sourceId` once :17); calls `app.setSourceId` :31,45 |
| `links.ts` | 79 | address ↔ state | applyLinkSeed, applyLink, linkOf | data/chain-view, data/select, schema, share, app-state, storage | App | writes AppState (`unavailable`, `setUi`, `setChain`, `openSeed`) |
| `seed-label.ts` | 12 | seed display text (UI text, F14) | seedLabel, currentSeedLabel | core/seed, paraglide m, app-state, storage | Header, MenuDrawer | — |
| `storage.ts` | 195 | versioned doc, migrate, read, merge, save | STATE_KEY, CORRUPT_PREFIX, SeedEntry, UiState, StoredState, emptyState, migrate, Loaded, loadState, Read, readState, mergeIncoming, saveState | — | app-state, links, seed-label | `localStorage` get/set/remove `mc-tfg-anvil:v1:state`, `…:v1:corrupt:<iso>` backups :103-109,133-138 |
| `stores.svelte.ts` | 36 | create + context | Stores, STORES_KEY, createStores, provideStores, useStores | svelte, app-state, dataset.svelte, view.svelte | App + 16 components/routes | `setContext/getContext` |
| `view.svelte.ts` | 41 | reactive prefs: rulerLook, hitOrder | ViewState, createViewState | core/solver (type), prefs | stores | `$state` per setting; writes prefs |

### `src/lib/i18n/`

| Path | Lines | Does | Exports | → | ← | Side effects |
| --- | --- | --- | --- | --- | --- | --- |
| `labels.ts` | 36 | labels for steps, rules, anvil | stepLabel, ruleTypeLabel, ruleOrderLabel, anvilLabel | core/rules, core/steps, m | CustomRecipe, PlanChips, RuleList, StepDetails, WeldStep | — |
| `locale.ts` | 11 | current locale (unchecked cast), switch | currentLocale, switchLocale | paraglide runtime, schema (type) | App, ChainCard, ForgeStep, LocaleSwitch, StepDetails, WeldStep, Calculator | `setLocale` reloads the page; Paraglide's own localStorage key |

### `src/lib/` other

| Path | Lines | Does | Exports | → | ← | State / side effects |
| --- | --- | --- | --- | --- | --- | --- |
| `github.ts` | 62 | latest pack release, cached | REPO_URL, UPSTREAM_KEY, UPSTREAM_URL, latestPackVersion | — | GithubStars, PackSwitch | `fetch` api.github.com :36; `localStorage` `mc-tfg-anvil:upstream-latest` :18,40 |
| `offscreen.ts` | 23 | scrolled-under-bar watcher | watchScrolledAbove | — | ChainCard | IntersectionObserver, `scroll`/`resize` listeners, `getComputedStyle` |
| `platform.ts` | 10 | Apple check, reduced motion | isMacLike, reduceMotion | — | Header, SearchBox | `navigator`, `matchMedia` |
| `prefs.ts` | 96 | per-key prefs | BoolPref, favGrouped, metalsMain, recentGoals, ChoicePref, RULER_LOOKS, RulerLook, rulerLook, hitOrder | core/solver | MenuDrawer (type), MetalNav, RecipePicker, SearchBox, state/view, Calculator | `localStorage` keys `fav-grouped`, `metals-main`, `recent`, `ruler`, `order` (all `mc-tfg-anvil:`) |
| `router.svelte.ts` | 36 | welcome vs calculator | RouteName, route, navigate | — | App, MenuDrawer, Welcome | **module** `$state current` :8; `hashchange` listener at import :9 (never removed); `history.pushState/back/replaceState` :27,30,32; synthetic `hashchange` :34 |
| `share.ts` | 105 | address format | Link, LinkParts, buildHash, parseHash | core/ids, core/rules | App, links, Calculator | — |
| `theme.ts` | 44 | theme get/apply/set | Theme, THEME_KEY, getTheme, applyTheme, setTheme | — | MenuDrawer, main.ts | `localStorage` `mc-tfg-anvil:theme`; `html[data-theme]`; `meta[theme-color]`; `matchMedia`. Also read by inline script `index.html:11` |
| `version.ts` | 5 | app version, changelog URL | APP_VERSION, CHANGELOG_URL | — | Calculator | Vite define |
| `wake-lock.ts` | 49 | screen wake lock | holdWakeLock | — | ChainCard | **module** `wanted, sentinel, pending, listening`; `document` `visibilitychange` listener, never removed :40 |

### `src/lib/components/`

"Stores" = what `useStores()` it reads. Lines include `<style>`.

| Path | Lines | Does | Props / stores | → (non-component) | ← | State / side effects |
| --- | --- | --- | --- | --- | --- | --- |
| `AnvilArt.svelte` | 71 | decorative SVG | size | — | Welcome | — |
| `AnvilRuler.svelte` | 29 | work bar wrapper, look switch | current,target,complete / view | core/steps, m | ForgeStep | — |
| `ChainCard.svelte` | 471 | card header, quantity, favourite, materials, steps, variants; **solves every forging**; hit marks; wake lock; compact sticky | view, goalName, goalIcon, metalName, tier, seed, quantity, progressKey, onquantity, onvia, siblings, onsibling, onmaterial / datasetState, appState, view | data/chain-view, schema, select, i18n/locale, m, core/target, core/rules, core/solver, wake-lock, offscreen | Calculator | `$state done, editing, compact, box`; `done = {}` reset effect :56-60 (F16); `holdWakeLock` :96-97; `watchScrolledAbove` :98; `resize` listener :106 |
| `ChainCompact.svelte` | 97 | sticky compact rows | view, solved, done, onmark | chain-view (type), m | ChainCard | — |
| `CustomRecipe.svelte` | 135 | custom id + rules form | initial, onsubmit, known, onopen | core/ids, core/rules, i18n/labels, m | Calculator | `$state id, slots, invalid, knownId` |
| `ForgeStep.svelte` | 123 | forging head, ruler, chips, details | step,target,plan,done,onmark | chain-view (type), schema, locale, core/solver (`simulate`), core/steps, m | ChainCard | `$state details` |
| `GithubStars.svelte` | 60 | github-buttons star | — | github-buttons, github, m | Header, MenuDrawer | MutationObserver on `html[data-theme]`; network by the library |
| `Header.svelte` | 184 | top bar, seed chip, storage notices | onmenu, brand / appState, datasetState | platform, seed-label, m | App | `window.scrollTo` :22 |
| `HeatScale.svelte` | 67 | old 0…150 scale | goal, current | core/steps | **none (dead)** | — |
| `Icon.svelte` | 38 | atlas cell | index,size / datasetState | — | 9 components | — |
| `LoadState.svelte` | 29 | loading/error + retry | — / datasetState | m | App | calls `reload()` |
| `LocaleSwitch.svelte` | 40 | language select (own list) | — / appState | locale, schema (type), m | MenuDrawer | `switchLocale` → page reload |
| `MenuDrawer.svelte` | 648 | modal menu: seed library CRUD, add-seed form, settings, about | onclose / appState, view | core/seed, core/solver (type), prefs (type), router, seed-label, theme, m | App | `$state input,name,tried,confirmDuplicate,editing,editName,deleting,adding,theme` (`theme = $state(getTheme())` :28); `setTheme` :324; focus trap; `document.querySelector('[data-menu-button]')` :100 |
| `MetalNav.svelte` | 199 | Favourites / metals / Other nav; Main/All | dataset, locale, onpick / appState | select, prefs, schema, m | Calculator, RecipePicker (mounted twice) | `$state mainOnly = metalsMain.get()` :22 (F11); writes `metalsMain` :33; `scrollIntoView` |
| `PackSwitch.svelte` | 79 | pack version select, upstream note | — / datasetState | core/semver, github, m | MenuDrawer | `latestPackVersion()` fetch onMount :19 |
| `PlanChips.svelte` | 148 | hit chips, marking | plan,done,onmark,compact / datasetState | core/steps, i18n/labels, m | ForgeStep, ChainCompact | — |
| `RecipePicker.svelte` | 433 | page heading, Favourites (grouped), Making the metal, input groups by category; metal drawer | dataset, locale, onselect / appState | data/entries, select, schema, prefs, m | Calculator | `$state grouped = favGrouped.get()` :41 (F11); writes `favGrouped` :179; `$state navOpen` |
| `RuleList.svelte` | 47 | rules + met marks | rules, tail | core/rules (`ruleMetByTail`), core/steps, labels, m | StepDetails | — |
| `SearchBox.svelte` | 488 | combobox search, favourites/recent, metal rows | dataset, locale, onselect / appState | data/entries, select, schema, m, platform, prefs | Calculator | `$state query, showing, activeIndex, recentIds, visibleCount, fit, announced`; window `keydown` :175; `document.querySelector('[aria-modal="true"]')` :43; visualViewport listeners :114-115; `setTimeout` :130; reads `recentGoals` :57 |
| `SideDrawer.svelte` | 120 | modal drawer moved to `<body>`, inerts siblings | title, onclose, children | m | RecipePicker | DOM move to body :42, `inert` on body children :44 |
| `StepDetails.svelte` | 103 | legend, rules, inputs, anvil, copy | step, plan / datasetState | chain-view (type), schema, locale, core/rules, core/solver, core/steps, labels, m | ForgeStep | `navigator.clipboard` :26, `setTimeout` :29 |
| `WeldStep.svelte` | 90 | weld row | step / datasetState | chain-view (type), schema, locale, labels, m | ChainCard | — |
| `ruler/RulerStandard.svelte` | 152 | game-like ruler | current, target | core/steps | AnvilRuler | — |
| `ruler/RulerSimple.svelte` | 82 | plain ruler | current, target | core/steps | AnvilRuler | — |

## 2. Responsibility map

### 2.1 The open page (`ui.group`: fav / other / metal)

| Role | Where |
| --- | --- |
| Type (free string) | `state/storage.ts:18`, sanitised `:50` |
| Decode | `data/select.ts:40-42` (resolveSelection: fav/other/metal), `:48` (family on other), `:69` (elsewhere: other) · `state/links.ts:63,65` · `SearchBox.svelte:68` (`['other','fav']`) · `RecipePicker.svelte:42` (isFav), `:64` (isOther) · `MetalNav.svelte:24` (isOther), `:66` (fav current), `:79` (current metal) · `Calculator.svelte:44` (`=== 'fav'`) |
| Which metal is browsed | `select.ts:95-98` `browseMetal`; called `select.ts:42,51,69`, `links.ts:64`, `SearchBox:68`, `RecipePicker:65`, `MetalNav:25` |
| Write | `links.ts:29-35` (fav/other/metal→`'tool'`), `:39` (`browsePlace`) · `SearchBox.svelte:141` (`browsePlace` → stores `'tool'|'armor'|'part'|'other'`), `:148` (`'tool'`) · `RecipePicker.svelte:146` (`group:'fav'` + browsePlace) · `MetalNav.svelte:45` (`'tool'`), `:49` (`'other'`), `:68` (`'fav'`) |
| Rule "where a goal is browsed" | `select.ts:91-92` `browsePlace` (returns dataset group names as page) |
| Page heading text | `RecipePicker.svelte:69-71` |

### 2.2 The selection (`ui.selected`: family / recipe / custom)

| Role | Where |
| --- | --- |
| Type | `storage.ts:20-22` (`selected?: string`, `custom?`) |
| Encode | `select.ts:102` `selOf` · `entries.ts:32` (`recipe:`), `:71` (`family:`), `:82`, `:188`, `:204`, `:309` · `links.ts:41` (`'custom'`), `:44` (`family:${link.item}`) · `Calculator.svelte:149` (`'custom'`) |
| Decode | `select.ts:38-39` (`startsWith('recipe:')`, `slice(7)`), `:44-45`, `:70`, `:78-79` · `links.ts:68` (`=== 'custom'`), `:77` (`startsWith('family:')`, `slice(7)`) · `Calculator.svelte:30` (`ui.custom`), `:58` (`=== 'custom'`) · `RecipePicker.svelte:144` (aria-pressed: `ui.selected === e.sel` + metal rule) |
| Write | `Calculator.svelte:33-37` `choose` (from SearchBox :142, RecipePicker :147, CustomRecipe :149) · `RecipePicker.svelte:146` (a second `setUi` before `onselect`, two saves) · `SearchBox.svelte:141-142` (two `setUi` per pick) · `MetalNav.svelte:68` (clears) · `links.ts:39-44` |

### 2.3 Which goal the card shows; "made elsewhere" alert

| Role | Where |
| --- | --- |
| Goal on the page | `select.ts:29-53` `resolveSelection(d, sel, metal, group)`; called with group `Calculator.svelte:25-27`; without (address meaning) `links.ts:46,71` |
| Alert decision | `select.ts:59-81` `elsewhere` (calls resolveSelection twice :67,:72; metal scan :68) |
| Alert text | `Calculator.svelte:50-57` (`nameIn` + `m.card_made_from` / `m.card_not_in_metal`) |
| Card view model | `Calculator.svelte:60-77` (custom: `customView` with `{ en: m.custom_title() }` :63-64; goal: `goalName`, `goalIcon`, `metalName` via `dataset.metals.find` :72, `tier`, `chainView` :74, siblings :75) |
| Render branch | `Calculator.svelte:101-137` (card / alert / pick note), gated on `appState.unavailable` |
| Unavailable recipe | `links.ts:22-25`; `app-state.svelte.ts:38,134-139,232`; notice `App.svelte:116-118`; writer skip `App.svelte:70` |
| Tab title from goal | `Calculator.svelte:78-87` |

### 2.4 Chain options (quantity, via) and their resets

| Role | Where |
| --- | --- |
| State | `app-state.svelte.ts:25-28` type, `:39` init, `:140-149` `setChain` (clamp :146, keeps missing fields) |
| Reset on goal change (1) | `app-state.svelte.ts:233-238` in `setUi` (selected or custom.id changed) |
| Reset on goal change (2) | `App.svelte:45,50,73-77` (`previousGoal`, `setChain` inside the address writer effect) |
| From address | `links.ts:46-48` (quantity default 1, via through `allowedVia`) |
| via filter / choice | `chain-view.ts:120-125` `allowedVia`; `:129-138` `chooseVia`; caller `Calculator.svelte:88-90` |
| quantity UI | `ChainCard.svelte:115-118` `change` clamp; bounds `:162,170-171,186` |
| quantity for material/sibling | `Calculator.svelte:39-48` `openRecipe` (clamp :43, builds hash itself), callers :111-118, :151-154 |
| Address form | `share.ts:59-60` build, `:81-84` parse |
| Pack switch | `App.svelte:55-60` re-parses the hash on a new dataset → `apply` → `allowedVia` |
| Hit-mark reset key | `Calculator.svelte:103` `{#key source|seed|goal|rules}`, `:108` `progressKey` (quantity|via), `ChainCard.svelte:56-60` effect (+ hitOrder) |

### 2.5 The address

| Role | Where |
| --- | --- |
| Format | `share.ts:19-36` types, `:41-62` buildHash, `:64-105` parseHash |
| Map | `links.ts:13-15` applyLinkSeed, `:21-50` applyLink, `:53-79` linkOf |
| Apply | `App.svelte:39-41` initial (seed at once), `:47-52` apply, `:55-66` pending/dataset effect, `:92-103` hashchange |
| Write | `App.svelte:68-84` effect (`replaceState` :80 / `pushState` :81; `rewriteInPlace` :43,51,83,99) · **`Calculator.svelte:40`** `location.hash =` (F7, drops `at=<metal>|other`) · `router.svelte.ts:27,30,32,34` (welcome) |
| Links in markup | `Header.svelte:19` `href="#/"` (preventDefault), `MenuDrawer.svelte:372` `href="#/welcome"` |

### 2.6 Stored document and tab sync

| Role | Where |
| --- | --- |
| Format, migrate | `storage.ts:6-34`, `:58-76` migrate, `:79` isNewer, `:88-91` lossy |
| Start load (only writer of backups) | `storage.ts:119-143`; called `app-state.svelte.ts:40` |
| Re-read / merge | `storage.ts:154-166` readState, `:173-184` mergeIncoming; `app-state.svelte.ts:57-69` `sync` |
| Save | `storage.ts:186-195`; `app-state.svelte.ts:45-48` (skips when newer) |
| Listeners | `app-state.svelte.ts:71-81` storage + pageshow; removed `:129-133`, called `App.svelte:20` |
| Mutators (sync → change → save) | addSeed :101-116, setActiveSeed :118-125, toggleFavourite :156-162, saveLinkSeed :188-199, renameSeed :214-220, deleteSeed :221-228, setUi :230-241, setSourceId :243-248 |
| Tab-only | `linkSeed` :87, `chain` :39, `unavailable` :38; hit marks in `ChainCard.svelte:54` |

### 2.7 Prefs (outside StoredState)

| Key (`mc-tfg-anvil:`) | Defined | Read | Written | Reactive / shared |
| --- | --- | --- | --- | --- |
| `fav-grouped` | `prefs.ts:33` | `RecipePicker.svelte:41` (`$state` copy) | `RecipePicker.svelte:179` | no (F11) |
| `metals-main` | `prefs.ts:35` | `MetalNav.svelte:22` (copy per instance; 2 instances) | `MetalNav.svelte:33` | no (F11, stale sidebar) |
| `recent` | `prefs.ts:37-60` | `SearchBox.svelte:57` (on panel open) | `Calculator.svelte:30` (effect) | no; not in ViewState (missed by F11) |
| `ruler` | `prefs.ts:94` | `view.svelte.ts:25` → `AnvilRuler.svelte:15,21`, `MenuDrawer.svelte:341` | `MenuDrawer.svelte:342` | yes (ViewState) |
| `order` | `prefs.ts:96` | `view.svelte.ts:26` → `ChainCard.svelte:58,84`, `MenuDrawer.svelte:358,365` | `MenuDrawer.svelte:359` | yes (ViewState) |
| `theme` | `theme.ts:7` | `index.html:11`, `main.ts:13`, `MenuDrawer.svelte:28` (copy) | `MenuDrawer.svelte:324` → `theme.ts:36-44` | no; DOM attribute observed by `GithubStars.svelte:37` |
| `upstream-latest` | `github.ts:7` | `github.ts:18` | `github.ts:40` | cache, via `PackSwitch.svelte:19` |
| Paraglide locale | paraglide runtime | `locale.ts:5` | `locale.ts:10` | reload |
| `v1:state`, `v1:corrupt:*` | `storage.ts:6-7` | §2.6 | §2.6 | AppState |

### 2.8 Dataset loading and source choice

| Role | Where |
| --- | --- |
| Versions | `registry.ts:6`; `listSources` `:8-10` |
| Source | `bundled.ts:4-31` (`fetch`, error kinds) |
| Validate | `source.ts:31-35` → `schema.ts:83-181` |
| Load / switch | `dataset.svelte.ts:22-55` selectSource (generation guard; status stays ready), `:57-81` reload; `activeSourceId` from `app.sourceId` once `:17` |
| Default ("newest → undefined") | `dataset.svelte.ts:31` and `:45` (twice); `app-state.svelte.ts:243-248` |
| UI | `PackSwitch.svelte:27-30,37-55`; `LoadState.svelte:8-15`; `App.svelte:91` start, `:119` Calculator gate; `Welcome.svelte:75-77`, `Header.svelte:28-33` pack version |
| Re-apply address on switch | `App.svelte:57-59` |
| Icon atlas URL | `Icon.svelte:9-18` (`source.assetUrl`) |

### 2.9 Dataset-derived caches and memos

| Cache | Where | Key / rule |
| --- | --- | --- |
| goal list | `select.ts:5-13` | WeakMap<Dataset>, revalidated by array lengths (F9) |
| producer graph | `select.ts:116-125` | WeakMap<Dataset>, never revalidated |
| metal aliases | `entries.ts:114-121` | WeakMap<Dataset>, never revalidated |
| search doc prep | `core/search.ts:245` | WeakMap<SearchDoc> |
| stems | `core/search.ts:106` | Map<string>, unbounded, module-global |
| word-pair scores | `core/search.ts:147-157` | Map, cleared at 200 query words, module-global |
| solver FATAL | `core/solver.ts:30` | static |
| goal-by-id | none: per call `chain-view.ts:67`, `select.ts:134` |
| search entries | `SearchBox.svelte:51` `$derived` per mount/dataset/locale (not cached in data) |
| metals by key | `SearchBox.svelte:92` `$derived` Map |
| card view | `Calculator.svelte:60-77` `$derived` (recomputed on every quantity/via change) |
| solved plans | `ChainCard.svelte:69-90` `$derived` on `view` → re-solves every forging on every quantity tap (F8) |
| upstream release | `github.ts:11-48` localStorage, 6 h |

### 2.10 Goal lookups by linear scan

| Where | What |
| --- | --- |
| `links.ts:22` | goal by id |
| `select.ts:39` | goal by id; `:45,79` family by key; `:47` members of family; `:68` metal by key; `:85` browseMetals (metals × goals); `:97` find; `:128` siblings |
| `chain-view.ts:130` | goal by id; `:133` goal by id **inside a filter** (O(via×G)); `:106` producer by metal |
| `entries.ts:45,53` | makingGoals nested (own × chosen); `:67-68` per family (O(F×G)); `:78`; `:183-185` per family; `:321` favouriteResults (ids × entries × options) |
| `Calculator.svelte:72` | metal by key; `:112,116,152` goal by id; `:150` `some` by id |
| `ChainCard.svelte:49` | goal step; `:51` goal by id (`some`); `:122-123` filter with nested `find`; `:133` goal by id per sibling per render |
| `RecipePicker.svelte:66` | metal by key; `:86` group by label; `:106-107` making × pageEntries |
| `MetalNav.svelte:35` | other count scan; `:74` favouriteGoals per render |
| `dataset.svelte.ts:25,68` | source by id (small) |
| `app-state.svelte.ts:83,93,105,120,183,216,223` | seeds by id/value (small) |

### 2.11 Solver / target / rule calls

| Where | Call |
| --- | --- |
| `ChainCard.svelte:69-90` | `computeTarget` + `solve` + `parseRule` per forging step |
| `ForgeStep.svelte:26` | `simulate(plan, done)` (current work from marks) |
| `StepDetails.svelte:19` | `parseRule` again; `:26` `formatPlan`; `:40` `stepValue` |
| `PlanChips.svelte:45,49-50,54` | `stepValue` |
| `RuleList.svelte:13` | `ruleMetByTail` (rule verdict) |
| `CustomRecipe.svelte:23-26` | own rule-string splitter (`startsWith(t+'_')`), not `parseRule` |
| `share.ts:89` | `parseRule` filter; `schema.ts:15` refine |

### 2.12 Prices, costs and counts shown

| Number | Computed in |
| --- | --- |
| intermediate variant forgings | `chain-view.ts:86-96` (`made - spare`, with current via) |
| goal-sibling forgings | `ChainCard.svelte:131-140` `goalVariant` → `chainView` per sibling from template (`quantity`, no via) (F8) |
| materials, welds, flux, spare, times | `chain-view.ts:102-116`; rendered `ChainCard.svelte:202-225` |
| Favourites count | `MetalNav.svelte:74` |
| Other count | `MetalNav.svelte:35` |
| category counts | `RecipePicker.svelte:239` |
| metals per search row | `SearchBox.svelte:266,301` |
| `×count` output | `SearchBox.svelte:291`, `RecipePicker.svelte:159` |
| current work | `ForgeStep.svelte:26` |

### 2.13 Search tokenisation / normalisation

| Where | How |
| --- | --- |
| `core/search.ts:9-13` | `norm`, `words` (private) — the canonical one |
| `core/search.ts:285-289` | queryWords; `:384-392` otherLayout `toLowerCase`; `:395-404` isPrefixOfName/isNameOf |
| `entries.ts:124-128` | copy of `norm`/`words` (F10) |
| `entries.ts:138-139` | `split(/\s+/)` on names (alias) |
| `entries.ts:285` | `entry.title.split(/\s+/)` (title length tiebreak) — not in F10 |
| `entries.ts:338` | relaxedSearch `split(/\s+/)` (F10) |
| `entries.ts:375,378` | metalMatches suffix `split(/\s+/)` (F10) |
| `SearchBox.svelte:97` | `toLowerCase().includes` metal-in-title |
| `ChainCard.svelte:145` | same rule (F12 metalNote) |

### 2.14 UI text and game names

| Item | Where |
| --- | --- |
| `m.*` outside components/routes/i18n | `state/seed-label.ts:3,8,12` (F14). `App.svelte:88,117` (root component; acceptable) |
| LocalizedName built from UI text | `Calculator.svelte:63` and `:64` (`{ en: m.custom_title() }`) (F6) |
| Localised strings built in `data/` (locale param) | `entries.ts:34-35,73-74,84-85,166,189-190,205-206,311-312` (titles, alt, metalName) |
| Dataset name helpers | `schema.ts:195-205` nameIn/altName/withAlt |
| Name-building rules in components | `RecipePicker.svelte:75-91` (input/kind label), `:110-111`; `SearchBox.svelte:268-270,295-302`; `ChainCard.svelte:119,128-130,252-254`; `WeldStep.svelte:21-24` |
| Owner exception | `ForgeStep.svelte:52` `m.chain_plate_hint()` (decided by `chain-view.ts:43-44`) |

### 2.15 Locale lists

`schema.ts:7` `LOCALES` (no importer) · `schema.ts:13` LocalizedNameSchema (en, ru) · `LocaleSwitch.svelte:9-12` own list · `locale.ts:5` cast · `entries.ts:129,132` (`['en','ru']`), `:172,175,177,194` (`.en`, `.ru`), `:365,369,377` · `project.inlang/settings.json` · `messages/*.json`.

### 2.16 Seed parsing and lookup by value

`core/seed.ts:16` · `app-state.svelte.ts:84` (active value), `:91-93` (link seed entry by value), `:102-105` (addSeed duplicate), `:181-183` (openSeed by value) · `seed-label.ts:8` · `MenuDrawer.svelte:43-46` (own duplicate check, ignores `addSeed`'s `duplicateOf`) · `Welcome.svelte:13`.

### 2.17 Anvil by tier

`RecipePicker.svelte:154` · `WeldStep.svelte:11-13` · `StepDetails.svelte:16-18` · label `i18n/labels.ts:35-36` (F12).

### 2.18 Quantity limits (1…999)

`share.ts:82` · `app-state.svelte.ts:146` · `ChainCard.svelte:116,162,170-171,186` · `Calculator.svelte:43` (F12).

### 2.19 Wake lock

`wake-lock.ts:6-49` (module state, permanent `visibilitychange` listener) · `ChainCard.svelte:91-97` (`active` from `done` and `solved`) (F15).

### 2.20 Router

`router.svelte.ts:5-36` (module `$state`, import-time listener, synthetic event) · `App.svelte:30` screen (also "no seed → welcome") · `navigate`: `Welcome.svelte:22,40`, `MenuDrawer.svelte:376` (F15).

## 3. Misplacements

Layer roles per AGENTS.md rule 11 and the skill's "Who owns what". **New** = not in the review.

| # | File:line | What | Belongs in | Why | F |
| --- | --- | --- | --- | --- | --- |
| M1 | `RecipePicker.svelte:42-133` | the picker's whole view: favourites filtered by page (:43-47), favouriteGroups by metal (:48-63), page entries via `GROUPS`+`groupMetals` (:94-100), "Making the metal" ordering (:103-114), group-by-input labels (:75-91), category split (:118-133) | `data/` (`pickerView(d, page, locale, favs)`) | ~90 lines of dataset → view logic in a component; untested in unit | **New** (F6 covers only `ui.group` decoding, F12 the `isWeld`) |
| M2 | `SearchBox.svelte:51-100, 140-150` | search orchestration: favourites+recent list, browsed metal from page, exact→relaxed fallback decision, metal rows, shown-metal rule; a pick writes the page via `browsePlace` + a second `setUi` | `data/entries.ts` (`searchView`) + an intent in `state/` | the ranking pipeline's last step lives in a component; the page write duplicates MetalNav/links | **New** (F6 decoding, F7 double setUi, F12 metalNote) |
| M3 | `Calculator.svelte:29-31` / `SearchBox.svelte:55-58` / `MenuDrawer.svelte:28` | `recent` written by a route effect and read non-reactively; `theme` held as a component `$state` copy and read in 3 places (`index.html:11`, `main.ts:13`, `MenuDrawer:28`) | `state/view.svelte.ts` settings | invariant 7 (shown pref in ViewState) | **New** (F11 lists only `metalsMain`, `favGrouped`) |
| M4 | `StepDetails.svelte:6-8,19,26,40`, `ForgeStep.svelte:5,26`, `RuleList.svelte:2,13`, `PlanChips.svelte:3`, `CustomRecipe.svelte:3-4,23-26`, `PackSwitch.svelte:8,24-25`, `Welcome.svelte:3,13`, `MenuDrawer.svelte:4,43-46` | components import `core/`: rules parsed twice per forging (ChainCard :81 and StepDetails :19), rule verdicts, current work from marks, plan text, a second rule-string parser in CustomRecipe, the upstream-version policy, seed parsing | `data/chain-view.ts` (StepView: parsed rules, verdict, plan text), `data/` or `state/` for version/seed policy | invariant 1 check ("component imports nothing from core/") fails in 10 files, not only ChainCard | **New** except ChainCard (F8) and seed forms (F12) |
| M5 | `Calculator.svelte:60-87` + `App.svelte:88` | the card view model in a route (metal lookup `:72`, tier, siblings map `:75`, custom name `:63-64`) and two writers of `document.title` (App :88, Calculator effect :78-87) | `data/select.ts` `cardState` / `chain-view.ts` fields; one title owner (App) | route computes domain view; title owned twice | partly F6 (cardState, custom name); title and metal lookup **New** |
| M6 | `MetalNav.svelte:27-29, 35, 74` | Main/All list rule ("open metal stays listed"), Other count, Favourites count | `data/select.ts` (`navMetals(d, main, open)`, counts) | dataset rules in a component | **New** (F11 is the pref only) |
| M7 | `PlanChips.svelte:53`, `StepDetails.svelte:39`, `Icon.svelte:9-18` | step icons and atlas URL read from `datasetState` inside leaf components | StepView/plan fields; Icon may keep the atlas | leaf components depend on the store; untestable as pure props | **New** (F12 covers anvils only) |
| M8 | `HeatScale.svelte` (67 lines) | no importer | delete | dead code | **New** (F17 missed it) |
| M9 | `SearchBox.svelte:43`, `MenuDrawer.svelte:100`, `SideDrawer.svelte:42-44` vs `App.svelte:25-28` | modal state detected through the DOM (`[aria-modal]`, `[data-menu-button]`); two inert mechanisms (App's attachment, SideDrawer's own on body children) | a modal flag in tab state or one modal helper | coupling through DOM queries; easy to break by markup | **New** |
| M10 | `dataset.svelte.ts:17,31,45` | DatasetState reads AppState's `sourceId` once and writes `setSourceId`; "newest → undefined" duplicated | one `defaultSourceFor(sources, id)` rule; documented AppState↔DatasetState dependency | cross-store coupling, duplicated rule | **New** (F4 fixed the behaviour, not this) |
| M11 | `app-state.svelte.ts:134-139`, `links.ts:24,27` | `unavailable` exposed as a public setter written by `links.ts` | an operation (`markUnavailable`/part of applyLink result) | state mutated by assignment from a mapper | **New** |
| M12 | `entries.ts:285` | title word count by `split(/\s+/)` | `core/search.ts` words | invariant 11 | **New** spot of F10 |
| M13 | `entries.ts:129,132,172-177,194,365-377` | locales spelled `en`/`ru` | `LOCALES` | invariant: one locale list | New spots of F13 (AGENTS "Add a UI language" names entries.ts, so known) |
| M14 | `Calculator.svelte:40-45` | second address writer, drops `at=<metal>|other` | App via intent | invariant 2 | F7 |
| M15 | `App.svelte:45,50,73-77`, `app-state.svelte.ts:233-238` | two chain resets, state write inside the address writer | goal-keyed chain | invariant 4 | F7 |
| M16 | `SearchBox.svelte:68`, `RecipePicker.svelte:42,64,144`, `MetalNav.svelte:24,66,79`, `Calculator.svelte:44,58`, `links.ts:63,65,68,77` | page/selection decoding outside `select.ts` | `select.ts` decoders | invariant 6 | F6 |
| M17 | `SearchBox.svelte:141`, `MetalNav.svelte:45`, `RecipePicker.svelte:146`, `links.ts:34,39` | page written as dataset group (`browsePlace` → `armor`/`part`) | `openPage` intent | page has 3 kinds, stored as 4+ strings | F6/F7 |
| M18 | `ChainCard.svelte:49-52,69-90,120-140` | favourite eligibility by scan, solving, sibling pricing via nested chainView, dual sibling source (prop + `goalsOf`) | `chain-view.ts` (`variants`, `solveChain`, `custom`) | invariant 1 | F8 |
| M19 | `select.ts:5-13` | test-driven length heuristic in a cache | frozen dataset | invariant 9 | F9 |
| M20 | `entries.ts:124-128,338,375,378` | second tokeniser | `core/search.ts` | invariant 11 | F10 |
| M21 | `MetalNav.svelte:22,30-33`, `RecipePicker.svelte:41,177-180` | component copies of prefs | ViewState | invariant 7 | F11 |
| M22 | `chain-view.ts:40,81`, `entries.ts:52,177`, `select.ts:108-110`, `RecipePicker.svelte:78` | `isWeld ? inputs : [input]` | `goalInputs(g)` | repeated rule | F12 |
| M23 | quantity §2.18; anvils §2.17; metal-in-title `SearchBox.svelte:94-100`, `ChainCard.svelte:142-146`; seed forms `Welcome.svelte:10-23`, `MenuDrawer.svelte:20-66` | repeated small rules | `share.ts` clamp, `anvilOf`, `metalNote`, `SeedForm` | duplication | F12 |
| M24 | `schema.ts:7`, `LocaleSwitch.svelte:9-12`, `locale.ts:5` | locale list ×3, unchecked cast | `LOCALES` | F13 |
| M25 | `state/seed-label.ts` | UI text in state | `i18n/labels.ts` | invariant 10 | F14 |
| M26 | `router.svelte.ts:8-9,34`, `wake-lock.ts:6-9,40` | module singletons, import-time listener, synthetic event | `Stores` (`createRouter`) | test isolation, listener order | F15 |
| M27 | `ChainCard.svelte:56-60` + `Calculator.svelte:103,108` | hit-mark reset by effect; plan identity split across route key and card key | goal/plan-keyed `$derived` | one stale flush | F16 |
| M28 | `search.ts:91-93` ruStem unused; `rules.ts:20` stepIsType internal; `search.ts:394` stale comment; `select.ts:100-101` two comments; `entries.ts:389-396` dead branch; `source.ts:6-8` unread `kind`/`label` | leftovers | — | — | F17 |

Status of open review items now: F6–F17 all still present in code. F4.3 (via after a switch) is closed through
`App.svelte:57-59` re-applying the address.

## 4. Coupling hotspots

| Rank | Incoming (by module) | | Outgoing (internal modules) | |
| --- | --- | --- | --- | --- |
| 1 | `state/stores.svelte.ts` | 17 | `ChainCard.svelte` | 14 |
| 2 | `data/schema.ts` | 16 | `Calculator.svelte` | 13 |
| 3 | `core/steps.ts` | 13 | `App.svelte`, `MenuDrawer.svelte`, `StepDetails.svelte` | 10 each |
| 4 | `Icon.svelte` | 9 | `ForgeStep.svelte` | 9 |
| 5 | `core/rules.ts`, `data/select.ts` | 8 each | `RecipePicker.svelte` | 8 |
| 6 | `data/chain-view.ts`, `i18n/locale.ts` | 7 each | `SearchBox.svelte` | 7 |
| 7 | `core/solver.ts`, `prefs.ts` | 6 each | `state/links.ts`, `WeldStep.svelte` | 6 each |

Components and routes by how they get data:

| Mode | Files |
| --- | --- |
| props only | AnvilArt, ChainCompact, CustomRecipe, ForgeStep, GithubStars, HeatScale, RuleList, SideDrawer, RulerSimple, RulerStandard |
| stores only (no domain props) | AnvilRuler (view), Header (app, dataset), Icon (dataset), LoadState (dataset), LocaleSwitch (app), MenuDrawer (app, view), PackSwitch (dataset), PlanChips (dataset), StepDetails (dataset), WeldStep (dataset) |
| both (dataset as prop **and** a store) | MetalNav, RecipePicker, SearchBox (prop `dataset` + `appState`); ChainCard (prop `siblings`/`view` + `datasetState` to rebuild the same list) |
| routes | Calculator (app, dataset), Welcome (app, dataset) |

Components over 250 lines (script / markup / style; domain logic = lines that compute from the dataset or state rather than lay out):

| File | Total | Script | Markup | Style | Domain logic in script | Share of file |
| --- | --- | --- | --- | --- | --- | --- |
| `MenuDrawer.svelte` | 648 | 1-106 (106) | 108-382 (275) | 384-648 (265) | ~16 (seed parse + duplicate :43-58) | ~2% |
| `SearchBox.svelte` | 488 | 1-173 (173) | 175-315 (141) | 317-488 (172) | ~60 (:51-100, :140-150) | ~12% |
| `ChainCard.svelte` | 471 | 1-147 (147) | 149-285 (137) | 287-471 (185) | ~55 (:49-52, :69-95, :115-146) | ~12% |
| `RecipePicker.svelte` | 433 | 1-134 (134) | 136-252 (117) | 254-433 (180) | ~90 (:42-133) | ~21% |
| (`Calculator.svelte`) | 237 | 1-91 (91) | 93-170 (78) | 172-237 | ~60 (:25-90), nearly all its script | ~25% |

## 5. Tests by layer

Counts: files with tests / `it(`/`test(` calls at line start (an `it.each` counts once).

| Folder | Test files | Tests |
| --- | --- | --- |
| `tests/unit/core` | 7 | 69 |
| `tests/unit/data` | 8 (+1 helper) | 92 |
| `tests/unit/i18n` | 1 | 3 |
| `tests/unit/lib` | 1 (share) | 16 |
| `tests/unit/state` | 2 (links 4, storage 3) | 7 |
| `tests/unit/support`, `tooling` | 1, 2 | 6, 3 |
| **unit total** | 22 | 196 |
| `tests/browser/components` | 6 (CustomRecipe, MetalNav, PackSwitch, PlanChips, RecipePicker, SearchBox) | 76 |
| `tests/browser/flows` | 12 | 147 |
| `tests/browser/layout` | 7 | 15 |
| `tests/browser/lib` | 6 | 19 |
| `tests/browser/state` | 3 | 30 |
| `tests/browser/i18n` | 1 | 2 |
| `tests/browser/support` | 6 | 28 |
| **browser total** | 41 | 317 |
| `e2e/` | 9 (+2 support specs) | 27 (+6) |

`src` modules no test file imports directly: `core/ids.ts`, `core/xoroshiro.ts` (via target), `router.svelte.ts`,
`state/seed-label.ts`, `state/view.svelte.ts`, `version.ts`, `main.ts`, `routes/Calculator.svelte`,
`routes/Welcome.svelte` (flows only), and the components ChainCard, ChainCompact, ForgeStep, WeldStep, StepDetails,
RuleList, AnvilRuler, RulerStandard, RulerSimple, Icon, Header, MenuDrawer, LoadState, LocaleSwitch, SideDrawer,
GithubStars, AnvilArt, HeatScale (all reached only through App flows). `state/stores.svelte.ts` only through
`tests/browser/support/render.ts`; `i18n/labels.ts` only from a flow test.

Exported domain functions no unit test calls: `customView`, `allowedVia`, `chooseVia`, `inputLabels`,
`plateFromDoubleIngot` (chain-view); `groupMetals`, `browseMetals`, `browseMetal`, `browsePlace` (select);
`metalAliases` (entries); `otherLayout`, `isNameOf`, `isPrefixOfName` (search); `applyLinkSeed` (links);
`readState`/`loadState` only in browser tests. The logic in M1, M2, M5, M6 has no unit test at all (components only).
`tests/unit/state/links.test.ts` has 4 tests for the whole address ↔ state mapping.
