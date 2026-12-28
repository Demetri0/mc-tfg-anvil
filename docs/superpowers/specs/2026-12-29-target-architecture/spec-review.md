# Review: `docs/superpowers/specs/2026-12-29-target-architecture.md`

Reviewer: independent, read-only. Read with AGENTS.md, the `app-architecture` skill, `tests/README.md`, the
2026-12-28 review, `inventory.md`, `enforcement.md`, and checked against `src/` at `5623633`.

How the claims were checked: the measured config `scratchpad/eslint.target.js` was run over a copy of `src/` in
`/tmp/claude-1000/s/870622628775/scratchpad/review/`. It gives **109** findings, and the per-file counts match 5.1
exactly. Evasion probes ran in the same copy (`probe.mjs`, `probe3.mjs` there). A variant config built from the rule
text of 4.1 (G4 scope, G5 list) gives **106**. The graph prototype `enforce/graph.mjs` was read.

Rulings the brief says not to reopen were left alone: type-only core imports, D1–D6, no `StoredState` change, the
test caps and the three out-of-scope items.

---

## Critical

### C1. The graph test cannot see type-only imports, so G1's second net and G14's "exact `KNOWN_EDGES`" do not exist (4.1 G1/G14, 4.3.1, 4.4, 5.2)

4.4 says the graph test parses files with `ts.preProcessFile`. The prototype (`enforce/graph.mjs`) does that and
records **layer → layer** edges. `preProcessFile` returns only the file names an import names. It cannot tell
`import type { Goal }` from `import { goalsOf }`. In the target table, `components → core` and `components → data`
are T cells, and every component imports types from them. So the edge `components -> core` is always present and
always allowed, and a new value import of `solve` from a component adds no edge.

Three consequences:

- the test cannot reproduce "the 37 violating import edges": those are file-level value imports (they equal the 37
  `arch/layers` findings);
- the residual of G14 ("import edges are exact in `KNOWN_EDGES`") is false;
- the claim of 4.4 ("catches an edge that an edited config would let through") is false for the main boundary of
  this plan, value against type.

**Fix:**

- Parse each script with `ts.createSourceFile`.
- For every `ImportDeclaration`, `ExportDeclaration` and `import()` call, record `fromFile → toFile` together with its
  kind: `type` when `importClause.isTypeOnly` is set or every specifier `isTypeOnly`, otherwise `value`.
- Check value edges against `ALLOWED` and type edges against `ALLOWED ∪ TYPE_ONLY`.
- Make `KNOWN_EDGES` the exact set of `file → file (value)` violations, which is 37 at P0.
- Specify this in 4.2 and 5.2, so a builder does not copy the prototype.

### C2. An inline config comment turns any `arch/*` rule off and nothing reports it (4.1 G13)

`no-restricted-disable` catches only `eslint-disable*` directives. An inline config comment such as
`/* eslint arch/layers: "off" */` is a different kind of comment. Probe (`probe3.mjs`): a component with
`/* eslint arch/layers: "off" */ import { solve } from '../core/solver'` lints clean. The same works for
`"@typescript-eslint/no-restricted-imports": "off"`, which makes the pref ban useless. Only
`// eslint-disable-next-line arch/layers` is reported.

Because of C1, the graph test does not catch this case either. G13's "no escape hatches" therefore has an open
hatch that an agent would find by searching "how to turn off an eslint rule".

**Fix:** add `@eslint-community/eslint-comments/no-use` with `allow: ['eslint-disable-next-line']` for `src/**`.
This is the same dependency, and it rejects `/* eslint … */`, `/* global */` and `/* eslint-env */`. The one
existing directive (`SideDrawer.svelte:48`, `svelte/no-dom-manipulating`) stays allowed. Another option is
`linterOptions.noInlineConfig: true` for `src/**` once that directive is gone. Add snippets for both comment forms
to `arch-policy.test.ts`.

### C3. Opening a goal on Favourites loses its metal (2.2.1 `PageRequest`/`placePatch`, 2.4 `openGoal`/`openGoalById`, 2.8 RecipePicker)

Today every "open on Favourites" stores the **goal's** metal as the browsed metal:

- `RecipePicker.svelte:146`: `setUi({ selected: selOf(g), ...browsePlace(g), group: 'fav' })`;
- `links.ts:39` for `#/r/<id>?at=fav`: `{ selected: selOf(r), ...browsePlace(r), ...page }`.

The card then resolves the family selection in that metal.

In the spec, `PageRequest` for Favourites is `{ kind: 'fav' }`, with no metal. `placePatch(page, sel)` gets no goal,
and `selectionOf(g)` returns the family. So `nav.openGoal(copperAxe, { at: { kind: 'fav' } })` while bronze is
browsed stores `family:axe` with metal bronze. The card would show the bronze axe, or a "not in metal" alert. The
same happens for `openGoalById(id, { at: fav })` (a material opened from Favourites) and for `applyLink` with
`at=fav`.

This is a user-visible regression, and a builder who follows the signatures exactly would introduce it.

**Fix:**

- `go`: whenever the new selection comes from a goal that has a metal, write `metal: goal.metal`, whatever the page.
  Equivalently, `placePatch(page, sel, goal?)`, or `PageRequest` `{ kind: 'fav'; metal?: string }`.
- Unit case in `select.test.ts` / `nav.test.ts`: "a favourite of another metal opens that metal's item and stays on
  Favourites".
- Flow case in `metal-pages.test.ts`.

---

## Important

### I1. The baseline was measured with rules that differ from the rules the spec describes (4.1 G3/G4/G5, 4.3, 5.1)

The 109 comes from `eslint.target.js`. The rule text in 4.1 differs from it in three places:

- **G5** lists `setUi`, `setSourceId`, `go`, `showUnavailable` and `.unavailable =`. The measured selector is
  `setUi|setChain|setNav|showUnavailable`. With the spec's list the total is 106: App `state-writers` 0 (its only
  entry is `setChain`, `App.svelte:75`) and Calculator 1, not 3 (`:89`, `:109` are `setChain`). 5.1 says 1 and 3.
  Without `setChain`, a component can add new `setChain` calls freely until P5.
- **G4** puts `no-raw-ui` on `state/` as well. The measured config puts it only on `components/**/*.svelte`,
  `routes/**/*.svelte` and `App.svelte`. It gives the same count today, but a different rule.
- **G3** says `location.href =` is matched, and the P0 test list has a snippet for it. The measured selector matches
  only `hash` (probe: `window.location.href = '#/r/x'` is clean).

**Fix:** make `eslint.target.js` (with these corrections) the authoritative text, quoted in an appendix or committed
next to the spec. Keep `setChain` in G5 until P5. Add `location.href`/`location.search` assignments and
`window.location =` / `location =`. Then re-measure 5.1.

### I2. Guard scopes leave whole file kinds unguarded (4.1 G4, G5, G8; 2.10; 4.2)

- `arch/state-writers` is off for all of `src/lib/state/**`. The claims "setUi: nav.svelte.ts only",
  "showUnavailable: links.ts only" and "setSourceId: dataset only" are therefore not enforced. `links.ts` or
  `view.svelte.ts` could call `setUi`. Fix: per-method allowed files, either as rule options
  (`{ setUi: ['src/lib/state/nav.svelte.ts'], … }`) or as one rule id per method.
- `no-raw-ui`, `no-pref-copy` and the pref/theme import bans apply to `*.svelte` only. Probe: a
  `src/lib/components/helper.svelte.ts` that imports `metalsMain`, does `$state(metalsMain.get())` and reads
  `app.ui.selected` reports only `decode-in-select` (for its `ui.group ===`). Fix: globs `**/*.{svelte,ts,js}` in
  `components/`, `routes/`.
- `allowJs` is on (`tsconfig.app.json`). The rule scope is `src/**/*.{ts,svelte}`, and the graph prototype lists
  only `.ts`/`.svelte`. A `src/lib/components/x.js` that imports core values is therefore invisible to every guard,
  G16 included. Fix: `{js,ts,svelte}` everywhere, and G16 fails on any file under `src/` that is not `.ts`, `.js`,
  `.svelte` or `.css`.

### I3. `arch/no-dataset-read` is evaded in one line, and components may scan the dataset they receive as a prop (4.1 G8b, 2.8)

Probe: `const s = useStores(); s.datasetState.dataset` and `const { datasetState: ds } = useStores(); ds.dataset`
both lint clean. The selector requires `object.name === 'datasetState'`.

More important: MetalNav, RecipePicker, SearchBox and CustomRecipe get `dataset` as a prop by design. Nothing stops
`dataset.metals.find(...)` or `dataset.recipes.filter(...)` in their scripts, and that is exactly the M1/M2/M6
pattern this plan removes. "The view functions are the only use" is a hope, not a guard.

**Fix (cheap):** in `components/**`, a rule that reports any member access on an identifier or prop named `dataset`
(`MemberExpression[object.name='dataset']`), so `dataset` may only be passed as an argument. Broaden
`no-dataset-read` to `MemberExpression[property.name='dataset']` whose object text ends in `datasetState`, or to any
`.dataset` read in components outside `Icon`. State the remaining risk (aliasing the prop) honestly.

### I4. The pref and theme ban is a list of names, so a new pref is open (4.1 G8, 2.6)

`importNames: [favGrouped, metalsMain, rulerLook, hitOrder, recentGoals]` / `[getTheme, setTheme, applyTheme]`.
A sixth pref exported from `prefs.ts` can be imported and copied by any component. The residual column admits this
and leaves it to the skill.

**Fix:** give `prefs.ts` and `theme.ts` their own layer (`prefs`), with values importable only from `state` and
`main`, and types from anyone. This replaces the name list with one table cell. `no-pref-copy` then becomes
redundant: it is also evaded by `$state(pref.get() ?? x)`.

### I5. Obvious evasions that no guard catches and no residual names (4.1 G1, G3, G13; 2.9; M5, M9)

- **Alias specifiers.** G1 says a `$lib/…` import "fails the graph test on an unclassified edge". In fact both the
  rule and the prototype skip every non-relative specifier except `svelte`. Today only tsc blocks it, because no
  alias is configured. Fix: the rule and the graph test reject any non-relative specifier that is not a package in
  `package.json`.
- **Address writes in markup.** `<a href="#/r/…">` in a component writes the address with no script. Probe: clean.
  `Header.svelte:19` and `MenuDrawer.svelte:372` do it today, deliberately. Fix: a `SvelteAttribute` selector on
  `href` values starting with `#/`, with those two as named exceptions, or a stated residual.
- **The title and the modal have no guard.** P6 makes App the only `document.title` writer, and P9 removes the DOM
  modal queries, but neither gets a guard. Principle 5 says every boundary has one. Fix: add `document.title =`,
  `documentElement.lang =` and the `inert` attribute to an "App-only DOM" rule, and
  `querySelector('[aria-modal'` / `'[data-menu-button'` to a selector.
- **Ignored files.** An entry in `eslint.config.js` `ignores` removes a file from every rule. Fix: in
  `architecture.test.ts`, assert `!(await eslint.isPathIgnored(f))` for every file under `src/` except `paraglide/`.

### I6. P2's "no suppression count changes" is false (5.4)

The importers of `data/select`:

- `Calculator.svelte:11` imports `elsewhere, goalsOf, resolveSelection, siblingsOf`. `goalsOf` and `siblingsOf` move
  to `goals.ts`, the other two stay.
- `MetalNav.svelte:8` imports `favouriteGoals, goalsOf`, which move, and `browseMetal, browseMetals, mainMetals`,
  which stay.

Each of these files needs a second import declaration, so their `arch/layers` count rises: 4 → 5 and 2 → 3. ESLint
then reports every entry of those files, and the frozen map forbids raising a count. These are also new
`KNOWN_EDGES` entries, not "renamed" ones.

**Fix:** in P2, `select.ts` re-exports the moved names (`export { goalsOf, … } from './goals'`) until their last
component importer goes. The component imports stay unchanged until P3/P4/P5/P7, so no count moves.

### I7. P3 deletes the encoders that the P3–P5 writers still use (2.2.1 vs 5.5, 5.7, B6)

2.2.1 (phase P3) removes `selOf` and `browsePlace`. But 5.5 keeps writes on `appState.setUi` until P5, and
SearchBox:141, RecipePicker:146, `links.ts:39` and Calculator `choose` all build their patches with those two
functions.

The builder must either switch every writer to `placePatch`/`selectionOf`/`homePage` in P3 or keep the old
functions until P5. The first moves B6 to P3 (and C3 then bites in P3). The second contradicts 2.2.1.

**Fix:** say which. The recommendation is to keep `selOf`/`browsePlace` until P5, removed there with their last
callers, and to add them to the P5 "removed" list.

### I8. The F6 reader disagreement is left undecided (5.5 risk, 2.3 `searchView`, 5.12)

The F6 readers disagree. `SearchBox.svelte:67-69` uses no browsed metal (`here`) on Favourites and Other.
`Calculator.svelte:51-55` and `elsewhere` exclude only Other. In the target, `Page.metal` keeps the browsed metal on
Favourites, and `searchView` takes `ctx.page`.

The spec says the tables "pin one answer" without naming it, and the P7 test list says only "`here` from the page".
Either answer changes ranking on one page, and that change is not in 5.12.

**Fix:** state the rule, e.g. "search prefers the browsed metal only on a metal page (`page.kind === 'metal'`)",
which keeps today's SearchBox. Add it to `searchView`'s doc and to the P7 tests. If anything changes, add a B entry.

### I9. P6's "apply writes the canonical address at once" drops today's write guards (2.9, 5.8)

Today the writer effect writes only when all of the following hold (`App.svelte:69-72`):

- `screen === 'calculator'`;
- nothing is pending;
- the dataset is ready;
- no recipe is unavailable;
- a seed exists.

`apply()` also runs when `#/welcome` was the initial address (`pending = initial`, `App.svelte:41`) and when there is
no seed yet (the welcome screen). An unconditional `replaceState` after `{ kind: 'ok' }` would rewrite `#/welcome`
or write a seedless calculator address.

**Fix:** spell out the condition in 2.9: rewrite in place after `apply` only if `screen === 'calculator'`, a seed
exists and the result is `ok`. Otherwise leave the address alone, and the effect writes it once those conditions
hold, in place. Add flow cases: a first visit stays on `#/welcome`; a link that skips welcome is rewritten in place.

### I10. An unflagged change to Recent (2.4 `addRecent`, 2.7, 5.9, 5.12)

Today `Calculator.svelte:30` adds the card's goal to Recent only when `!appState.ui.custom`. A custom draft is kept
while another item is selected, so after any custom recipe, Recent stops updating. That looks like a bug.

The target adds on every `go` that lands on a goal card. A reload with a bare address (`#/` or `#/m/…`, so no `go`)
also stops adding the restored goal, which the effect does today.

**Fix:** list both as B9 (with a regression test that fails first), or keep today's rule on purpose.

### I11. Selection encoding keeps a second owner (2.2 `entries.ts`, 2.2.1 `selKey`)

`entries.ts:32, 71, 82, 188, 204, 309` build `` `recipe:${id}` `` and `` `family:${key}` `` themselves, and
`Entry.sel` is that string. 2.2.1 calls `placePatch` "the only encoder" and makes `selKey` keep the format, but it
never says that `entries.ts` uses `selKey(selectionOf(g))` / `selKey({ kind: 'family', key })`. No rule catches a
template literal.

**Fix:** add it to the `entries.ts` row (P3). Add a `decode-in-select` sibling selector for template literals that
start with `recipe:` or `family:` outside `select.ts`.

---

## Minor

- **m1 (1.1 vs 2.10).** Principle 1 draws `data ← data/view ← state`, which reads as "state may import view". The
  table makes view and state siblings: both import data, neither imports the other. Reword the principle.
- **m2 (2.4, 2.5, 2.8, 2.9).** The custom title fallback `m.custom_title()` is chosen in three places: App (tab
  title), ChainCard (card title) and `i18n` `stepName`. Add one `i18n` `cardTitle(view: CardView, locale)` and call
  it from App and ChainCard.
- **m3 (5.3).** `tests/unit/i18n/locale.test.ts` "with an unknown stored locale" needs `localStorage`. Per
  `tests/README.md` A1, locale detection is a browser module test (`tests/browser/i18n/`).
- **m4 (5.4).** Once `DatasetBuilder.build()` freezes, `schema.test.ts` can no longer mutate a built dataset to make
  an invalid one (`delete d.icons`, `d.metals.push` before `safeParse`). Name the escape hatch, e.g. a
  `DatasetBuilder.json()` that returns an unfrozen, unvalidated copy for schema tests only.
- **m5 (4.3).** `suppressions.test.ts` should also assert that the `lint` script has no `--suppressions-location`
  and no `--pass-on-unpruned-suppressions`. Otherwise the file check is bypassed by moving the file. The P0 gate
  "shown in the PR description" assumes PRs; the release skill pushes to `main`. Say "in the commit message" or
  "in a scratch-branch run".
- **m6 (4.1 residuals).** These selector evasions work and are not named in the residual column: `appState['ui']`;
  `const { setUi } = appState; setUi(...)`; `split(' ')`, `split(RE)` and `.match(/\S+/g)` for the tokeniser rule.
  All are low risk, but the table should name them.
- **m7 (2.4).** `state-writers` matching a method named `go` also flags `history.go()`. It is harmless, but a more
  specific name (`nav.apply`, `nav.navigate`) avoids the clash.
- **m8 (2.4).** `cardKey` uses "seed value", which could be `appState.activeSeedValue` or `appState.seed.value`
  (the link seed). Today it is `appState.seed.value` (`Calculator.svelte:103`). Say so.
- **m9 (5.13).** P7's `Nav.go → addRecent` needs P5's `go`. The diagram has P7 depend only on P3, and the "P7
  first" fallback covers the picks, not Recent.
- **m10 (proportion).** The plan has three ledgers per phase (`eslint-suppressions.json`, the frozen map,
  `KNOWN_EDGES`), up to ten releases, and two thin modules that exist only for the type-only rule
  (`data/view/pack.ts` for a 3-value function, the `names.ts` re-export facade). This is acceptable because the
  owner asked for guarantees. Recommend Q2's grouped releases (P0+P1, P2+P3, P8+P9). Let `suppressions.test.ts`
  derive its check from the frozen map alone, so a phase edits two files, not three.

---

## Coherence summary (judge 1)

**One owner each in the target:**

- page and selection: `select.ts` decodes, `Nav` reads and writes;
- goal and card: `cardState`/`cardView`, through `Nav`;
- chain options: `Nav`;
- address: App, mapped by `links.ts`;
- stored document: AppState;
- prefs: ViewState;
- dataset: DatasetState;
- views: `data/view`;
- title: App, from P6.

**Two owners:**

- selection encoding: `select.ts` and `entries.ts` (I11);
- the custom title text (m2);
- "menu open": App's `menuOpen` and `modal.open`, which is harmless;
- initial theme: `index.html`, `main.ts` and ViewState, which is accepted and pinned.

**No owner:** the browsed metal on Favourites after a pick (C3), and the search rule for Favourites (I8).

**Layer cycles:** none in the table of 2.10 (checked row by row).

## Completeness (judge 2)

Every inventory id M1–M28 and every open finding F6–F17 has a row in section 3. No id is missing. Two loose
inventory items have no row:

- §2.14's name-building rules in `WeldStep.svelte:21-24` and `ChainCard.svelte:252-254`. They are probably covered
  by `StepView`/`CardView` fields, but no row says so.
- §2.12 category counts (`RecipePicker.svelte:239`). Presumably `PickerView.inputGroups[].cats[].items.length`;
  fine, but unstated.

## Phase risk (judge 5)

The riskiest phase is **P5**: one writer for place and chain, the chain moves out of AppState, all pickers are
rewired, and history behaviour changes. Next is **P3**, where `cardState` merges `resolveSelection` and `elsewhere`
and C3/I7/I8 land. P2 carries a hidden production risk (a late write into a frozen dataset), but the source has no
in-place sort or push on dataset arrays (checked), so it is low.

## Verdict

**Approve with changes.** The direction is coherent: one rule per layer, one owner for almost every concern, an
acyclic table, full coverage of M1–M28/F6–F17, and a measured, correct baseline. The phases are mostly buildable and
releasable. But three things must change before P0 is built:

- the type-blind graph test (C1);
- the inline-config hole (C2);
- the misleading 4.1 rule text (I1).

C3 must be fixed in the 2.2.1/2.4 signatures before P3. The other Important items should be settled in the spec
before the phase they touch, mainly the guard scopes (I2–I5) and the P2/P3/P6 contradictions (I6, I7, I9). The
undecided F6 answer (I8) and the Recent change (I10) are behaviour decisions to write into 5.12.

Counts: **Critical 3, Important 11, Minor 10.**

---

## Re-review (scoped: dispositions in Appendix B, config in Appendix A)

### How it was checked

- **The config file.** Appendix A was diffed against `enforce/eslint.arch.final.js`; the two differ only in Prettier
  line wrapping.
- **The baseline.** The final config was run over a fresh copy of `src/` in `scratchpad/review2/`. It gives
  **128** findings, and every per-rule total matches 5.1. The 42 `arch/layers` findings are 42 distinct
  file → module pairs, so "`KNOWN_EDGES` = 42 value edges" holds.
- **The phase sums.** They were recomputed from the 5.1 table: P1 16, P3 38, P4 26, P5 25, P6 2, P7 12, P8 5, P9 4.
  The total is 128.
- **The architect's probe.** `probe-final.mjs` passes 18 of 19 cases. The one failure (`helper.svelte.ts`) is an
  artefact of the probe: it lints a file that does not exist, which the project service rejects. With a real file
  the case reports `arch/layers` and `arch/no-raw-ui`, as intended.
- **My own evasion probe** (`review2/p2.mjs`) tried these:
  - `// eslint-disable-next-line @eslint-community/eslint-comments/no-use` placed above an inline
    `/* eslint arch/layers: "off" */`;
  - a blanket `// eslint-disable-next-line`;
  - a directive that disables `no-restricted-disable` together with `arch/layers`;
  - the absolute specifier `/src/lib/core/solver`;
  - `appState['setUi']({})`;
  - `setUi` called from `state/view.svelte.ts`;
  - `commit` called from `data/select.ts`.

  Every one of these is reported, and lint fails.

### Findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | Fixed (spec) | G1b specifies `ts.createSourceFile`, a type/value kind per file → file edge, and a fixture case. The count of 42 matches. The test itself is not built yet; that is P0 work. |
| C2 | Fixed (verified) | `no-use` allows only `eslint-disable-next-line`. `no-restricted-disable` covers `arch/*` and blanket directives. A directive that disables `no-use` itself is still reported (probe). |
| C3 | Fixed | `placePatch(page, sel, goal?)` stores `goal.metal` on every page, so today's rule holds. It has a unit case in P3 and P5 and a flow case in P5. |
| I1 | Fixed | 4.1 states exactly the Appendix A config. `setChain` is listed. `href`, `search`, `pathname` and `location =` are matched. The count was re-measured. |
| I2 | Fixed (verified) | Per-method `WRITERS` (`setUi` from `view.svelte.ts` is reported). Globs cover `{js,ts,svelte}`. A `.js` file in components is caught. An unclassified file is reported. G13b checks `isPathIgnored`. |
| I3 | Fixed | `no-dataset-read` matches any `.dataset` member. `no-dataset-scan` covers direct use of the prop. The rename residual is named. |
| I4 | Fixed (verified) | `prefs` is now a layer with values for `state` and `main` only. A namespace import or a new pref is caught by `arch/layers`. |
| I5 | Fixed | The alias case and the markup `href` are verified. `document.title`, `lang`, `inert` and `document.query*` are guarded, the remaining forms are named, and G13b covers ignored paths. |
| I6 | Fixed | `select.ts` re-exports the moved names, so no count moves in P2. |
| I7 | Fixed | `selOf` and `browsePlace` stay until P5, and `links.ts` encodes through `selKey` from P3. |
| I8 | Fixed | 2.3 states the rule: `page.kind === 'metal' ? page.metal : undefined`. |
| I9 | Fixed | 2.9 spells out today's guards and makes `inPlace` a `$state` flag, with one flow case per guard. |
| I10 | Fixed | B9 is listed with its regression tests. A reload with a bare address is kept as today and tested. |
| I11 | Fixed | `entries.ts` uses `selKey`, and template-literal encodes are a lint error (5 frozen entries). |
| m10 rejection | Acceptable | Without `names.ts` and `pack.ts`, components would need value imports from `data`, which the fixed type-only ruling forbids. One ledger module (`arch-baseline.ts`) answers the bookkeeping part. |

### Still open (all Minor, introduced or left by the revision)

- **r1. Stale text** in four places:
  - 4.5 (line 747): the AGENTS.md rule-11 text says the suppressions file is "gone after P8". The lock is now in P9.
  - 5.10's goal still says "the ratchet becomes a ban", which also belongs to P9 now.
  - The 5.5 risk paragraph still says the tables "pin one answer". 2.3 now names that answer.
  - 5.7 says `select.ts`'s re-export goes in P5. MetalNav (`favouriteGoals`, `goalsOf`) and RecipePicker import
    those names until P7, so the re-export ends in P7, as 5.4 says.
- **r2. A broken table row.** In 4.1, the G4 row has an unescaped `|` inside `` `startsWith('recipe:'|'family:')` ``,
  which splits the row into extra columns. Escape it as `\|`.
- **r3. Residuals not named.** Three more cheap evasions pass the final config (probe), and 4.1 does not name them:
  - `s.datasetState['dataset']`: a computed member that `no-dataset-read` does not match;
  - `const h = location; h.hash = …`;
  - `window.document.title = …`.

  All three are low risk. Name them, or add `[computed=true][property.value='dataset']` and
  `[object.property.name='document']` variants.

### Verdict

**Approved.** Every Critical and Important finding is fixed. The fixes that concern guards were verified by
running the final config on a scratch copy. The m10 rejection is acceptable. The revision introduced no
contradiction between phases or sections; the r1 items are stale wording, not design conflicts. r1–r3 are Minor
and can be fixed while the P0 commit is written.
