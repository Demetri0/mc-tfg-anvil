# Final review: fix/architecture-a1-a6 (A1–A6, F1, F5)

Reviewer: whole-branch, read-only. Base: `main` (0.10.1 unpushed). Commits 64f9d43..ea94d3f.
Checked: the plan, spec F1–F5 and section 4, AGENTS.md, app-architecture skill, tests/README.md, the full diff, and
the code around it (every caller of `resolveSelection`, `applyLink`, `producerOfGoal`, AppState mutators, `setUi`,
`reload`/`selectSource`, App's two address effects, ChainCard's mark reset, the generator's family grouping and
`used_items`, both shipped `dataset.json`). `npx vitest run --project unit` passes (306), `i18n:check` passes.

## Review focus results

1. **bfcache, then a pick.** Holds. `pageshow` with `persisted` re-reads, and independently every mutator, `setUi`
   included, calls `sync()` before it saves, so a missed event can no longer drop another tab's seed. No loop:
   `onStorage` writes back only for a missing or unreadable document, and that write triggers only *other* tabs,
   which then read a valid document and do not write. No mutator is called from a tracked effect (App's `apply` is
   `untrack`ed, `setChain` does not sync), so the `doc = …` reassignment in `sync()` cannot feed an effect loop.
   Blocked storage: `readState()` returns null, nothing changes from before. `newerVersion`: `sync()` returns at once
   and `save()` still refuses, as before. A newer build is also detected on a mutation now, not only on an event,
   which is better. **Quota-full is a regression**, see I1. A corrupt document is no longer backed up, see M4.
2. **Unknown link at n=3, then Back.** Holds. `applyLink` returns `'unavailable'` before any write (seed, page,
   selection, chain untouched), the writer effect returns early while `appState.unavailable` is set, so nothing is
   pushed or replaced. `rewriteInPlace` stays false, so the next pick pushes and Back returns to the unknown link.
   Only `setUi` and a successful `applyLink` clear `unavailable`. Retrying on a dataset change cannot loop: the
   effect sets `pending` and clears it in the same run, `appliedDataset` stops the second run, and a retry that is
   still unavailable writes only `unavailable`, which the effect does not read. Seed-only and the welcome route
   paths are fine (`applyLinkSeed` before the dataset is ready is the intended start-up skip of the welcome
   screen).
3. **Failed switch offline.** Holds. `status` stays `'ready'`, Calculator stays mounted (marks and search text kept,
   covered by `menu.test.ts`), `setSourceId` is called only on success, and the select snaps back. **Retry after an
   error** loads `activeSourceId`, fixed at creation or by `selectSource`, never re-read: another tab's choice does
   not leak in. However, the error state lost its other way out, see I2.
4. **Counted inputs.** Holds for runs, materials, spares and variant prices: `producerOfGoal` repeats the item once
   per unit, core sums repeated inputs (as for a weld of two ingots), weld inputs stay one entry each (their schema
   has no count). The hit plan reads only target and rules, so it is unchanged. Text that names an input elsewhere
   does not show the count, see M3.
5. **Schema rules.** Safe for the shipped data and for what the generator can produce. Both datasets pass (0 dup
   family+metal, 0 counted inputs, every item present). The generator builds a family as a `{metal: recipe id}`
   dict (`group_families`, `mm.setdefault`), so two recipes of one family and metal cannot come out of it. When a
   pack adds a second recipe for the same item, it gets another id template (e.g. `bolt_from_ingot`/`bolt_from_rod`,
   already present in both datasets) and so another family. `used_items` puts every input and output, `#tag`
   inputs included, into `items`, so the known-items rule cannot refuse generated data. A violating dataset would
   also be caught by `bundled-dataset.test.ts` in CI before it ships.

## Critical

None.

## Important

### I1. A tab that cannot save loses its unsaved seeds and favourites on its next action

`src/lib/state/app-state.svelte.ts:57-68` (`sync`), called by every mutator (`:103, 118, 156, 189, 214, 222, 230,
243`).

**Scenario.** The origin is `<user>.github.io`, shared by every Pages project of the account, so its localStorage
quota can be full. The user adds seed A: `saveState` throws, `persistent = false`, and the header says seeds are
kept until the page is closed (`storage_unavailable`). The user then picks a recipe: `setUi` calls `sync()`,
`readState()` reads the old stored document (without A), and `mergeIncoming` takes `seeds` from it. Seed A
disappears at once, and if A was active the active seed falls back to the stored one. A favourite toggled in that
state is lost the same way. Before the branch, the merge ran only on another tab's `storage` event. Now it runs on
every click, so a single tab loses its own in-memory work with no other tab involved.

**Fix.** Merge from storage only while this tab's copy is persisted: `if (newerVersion || !persistent) return true`
at the top of `sync()`. A tab that cannot write keeps its own memory, which is what the banner promises. Regression
test in `tests/browser/state/app-state.test.ts`: make `setItem` throw (the `blockStorage` support or a quota stub),
add a seed, toggle a favourite, and the seed is still listed.

### I2. After a failed start, the pack menu can no longer switch to another version

`src/lib/state/dataset.svelte.ts:23` (`if (status !== 'ready') return`),
`src/lib/components/PackSwitch.svelte:39` (`disabled={datasetState.status !== 'ready' || …}`).

**Scenario.** The stored default is 0.13.19. The user opens the site offline, or on a flaky connection where only
0.13.21's `dataset.json` is in the HTTP cache. `reload()` lists both sources and then fails to load 0.13.19, so
status is `'error'`. Before the branch the user could open the menu and pick 0.13.21 (`setSourceId` + `reload`).
Now the select is disabled and `selectSource` returns early, so Retry, which tries 0.13.19 again, is the only
action left. The tab stays at an error screen even though a working version is available. The plan required that
`status` stay `'ready'` *during a switch*. It did not require that switching be impossible after an error.

**Fix.** In `selectSource`, when `status === 'error'` and `sources` is non-empty, set `activeSourceId = id` and
`return reload()` (keep the early return only for `'loading'`, which is what `dataset.test.ts` guards). Enable the
select for `'error'` too. Whether that pick is saved as the default: save it on success, as a normal switch does.
Test: a component or module test with the stored older version failing, then `selectSource(newest)` gives
`status === 'ready'` on the newest.

## Minor

### M1. Hit marks survive a successful pack switch even if the plan changed

`src/routes/Calculator.svelte:122,127` (`{#key}` = seed|recipe id|custom rules; `progressKey` = quantity|via),
`src/App.svelte:55-60` (re-apply keeps n and via).

Before the branch, a switch unmounted the calculator, so marks always reset. Now, after a successful swap, the card
keeps its key and `progressKey` whenever the recipe id, quantity and via are the same. If the other pack version
gives that id other rules or another chain, the marks now count hits of a different plan. That breaks
app-architecture invariant 5 ("anything that changes a forging plan must be in the key or `progressKey`"). Today
the two shipped datasets agree on rules and input for every shared id, so nothing goes wrong yet. Fix: add
`datasetState.source?.id` (or the dataset's `packVersion`) to Calculator's `{#key}`. A failed switch still keeps
the marks, because the source does not change.

### M2. After switching to a pack that lacks the open recipe, the notice talks about a link

`src/App.svelte:116-118`, `messages/*.json` `link_unknown_recipe` ("The recipe from the link was not found in this
data: {id}").

After a successful switch to 0.13.19, the re-apply finds that the open recipe (one of the 49 that exist only in
0.13.21) is missing. The card goes away and the notice says "from the link", although the user opened no link. The
behaviour is per D4; the wording is wrong. Either a second message (for example "This version does not have
{item}") chosen when the request came from a re-apply, or neutral wording for both cases ("This pack version has
no recipe {id}"), in both locales.

### M3. A counted input's count is missing from the picker, search rows and variant labels

`src/lib/components/SearchBox.svelte:300` (`picker_from({ input })`), `src/lib/components/RecipePicker.svelte:78`,
`src/lib/data/chain-view.ts:40` (`inputLabels`: kind or name, no count) and the `options[].via` labels.

The step details and weld icons show `×2`, but the search row "from Copper Ingot", the picker's input grouping and
a variant chip "from Ingot" do not, while the variant's price counts both units. No dataset has a counted input
today (the generator never emits `input.count`), so this is for when one appears. Fix: carry `count` in
`inputLabels`/`via` and show it the way `StepDetails` does.

### M4. A running tab overwrites an unreadable stored document without a backup

`src/lib/state/app-state.svelte.ts:70-73` (`if (!sync() && persistent) save()`), `src/lib/state/storage.ts:154-166`
(`readState` never backs up).

When another writer (a hand edit, a buggy build, an extension) leaves a document that `migrate` refuses, every open
tab now writes its own copy over it, and no `corrupt:` backup is kept. A removed key (`newValue === null`, also
`localStorage.clear()`) being written back is the owner's decision and is fine. The difference is only for
*unreadable* text. Before the branch, `loadState()` backed it up (and then wiped the tab's library, which was
worse). Likewise, a lossy document read by `readState()` (seed entries `migrate` drops) is merged and saved without
the backup `loadState` makes. Fix: in `onStorage`, when the text exists but `migrate` gives null or is lossy, call
the existing `backup()` once before writing back (one tab only gets to it first; a duplicate backup is harmless).
The spec's `recoverAtStart` idea (write the migrated document back once so a lossy backup is not repeated on every
start) is still open; the plan left it out.

### M5. AGENTS.md and the spec still describe the old behaviour

- `AGENTS.md:141` "Tabs share the seed library and favourites. The chosen recipe, metal and active seed stay per
  tab": now the pack version is per tab too, and a tab re-reads the library before every save.
- `AGENTS.md:143-144` "The newest loads unless the user picks another in the menu (`StoredState.sourceId`…)": should
  say the pick applies to this tab, is saved as the default for tabs opened later, is read only at start, and that
  a failed switch keeps the current version and saves nothing.
- The address paragraph (`AGENTS.md`, "The address is the screen's state") says nothing about an unknown recipe
  link: it keeps its address, shows no card, and is retried when the pack changes.
- `.claude/skills/app-architecture/SKILL.md:1-10` points to `2026-12-28-architecture-review.md` as the list of
  "known breaks", but F1–F5 are not marked as fixed there, so the next reader treats them as open.

Fix: update the three paragraphs. Add a status line to F1–F5 in the spec ("Fixed in 0.10.1, plan
2026-12-28-architecture-fixes").

### M6. A new page decode in a route

`src/routes/Calculator.svelte:66` `appState.ui.group === 'other'` (with `sel.startsWith('family:')` at `:65`).
App-architecture invariant 6 forbids new `ui.group ===` outside `select.ts`/`links.ts`. Line 55 is an older one of
the same kind. Fix: move the "where is it made" decision into `select.ts`, for example a
`madeElsewhere(d, ui): { goal, metal } | null` that covers both the `recipe:` and the `family:` branches, and keep
only the message choice in Calculator.

### M7. Every mutation rebuilds the open card's view and plans

`src/lib/state/app-state.svelte.ts:66` replaces `doc` with a fresh object on every `sync()`, so `appState.ui`,
`seeds` and `favourites` are new objects after each click. Calculator's `card` (`chainView`), ChainCard's `solved`
(one `solve` per forging) and SearchBox's favourite results recompute even after a favourite toggle that changed
nothing they use. The marks are safe (`progressKey` is a string), so this costs time only. Fix: in `mergeIncoming`
or `sync`, keep `current.ui` by identity and assign `doc.seeds`/`doc.favourites` only when they differ (compare the
stable JSON), instead of replacing the root.

## Rules check

- No hardcoded UI strings: new texts are `m.custom_id_known`, `m.custom_open_known`, `m.pack_switch_failed`,
  `m.pack_switching`, in both locales. `×{count}` follows the existing ` ×${count}` pattern.
- `src/lib/core` untouched and pure. Data rules stay in `data/`, state in `state/`. Calculator calls `goalsOf` for
  the custom form's `known`/`onopen`, as it already does for siblings and materials.
- The regression tests use `// Regression:` comments and cover each focus scenario, except quota (I1) and error-state
  switching (I2), which the branch does not handle. "a removed state key keeps this tab's seeds" has no Regression
  comment but is a new guard, not a fix. That each test failed before its fix cannot be re-checked from the diff.
  The commit order (test and fix in one commit per task) matches the plan.
- `StoredState.version` stays 2, `migrate()` is unchanged.
- Plan deviation, harmless: Task 7's `commit(change)` was done as a `sync()` call at the top of each mutator. The
  behaviour is equivalent.

## Verdict

**Ready after fixes.** Fix I1 and I2 before shipping 0.10.1. The Minor findings can follow, but M5 (stale docs) is
cheap and should go with this release.
