# TFG Anvil Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the single-page "Наковальня TFGM1" artifact into a static, localized, mobile-first Svelte app on GitHub Pages with a named seed library and a pluggable async data source.

**Architecture:**
- **Pure TS core** (`src/lib/core`): target formula, solver, rules, seed parsing, search. It has no DOM.
- **Data layer** (`src/lib/data`): an async `DataSource` registry with Zod-validated datasets.
- **State layer** (`src/lib/state`): Svelte 5 rune modules over a versioned `localStorage` document.
- **Svelte components** read the state and data layers.
- **Python generator** (`tools/datagen`) builds the bundled dataset from a TFG instance. Its output is committed.

**Tech Stack:**
- Svelte 5 (runes), TypeScript (strict), Vite 6;
- Paraglide JS 2 (inlang), Zod 3;
- Vitest + @testing-library/svelte (jsdom), Playwright;
- ESLint 9 + Prettier;
- Python 3 + Pillow;
- GitHub Actions → Pages.

**Spec:** `docs/superpowers/specs/2026-12-02-anvil-calculator-design.md`

## Global Constraints

- **Repo and base path:** the repo is `~/src/mc-tfg-anvil`. Vite `base: '/mc-tfg-anvil/'`. Routing is hash-based (`#/`, `#/welcome`).
- **Licence:** MIT for the code. Mod textures and names are credited in `NOTICE.md`, and the site says it is unofficial.
- **Language of the code:** code, comments and docs are in English. Russian appears only in `messages/ru.json`, in dataset names and in `tools/datagen/overrides/names.ru.json`.
- **No hardcoded UI strings in components:** every UI string goes through Paraglide `m.*()`. English is the base locale.
- **Data flow:** data reaches the UI only through `DataSource.load()`. Everything about sources is async, `listSources()` included.
- **Core purity:** `src/lib/core` imports nothing from Svelte or the DOM.
- **Regression tests:** every bug fix gets a regression test.
- **Storage:** the key is `mc-tfg-anvil:v1:state`. The document carries `version: 1` and is migrated, never silently reset. A corrupt document is moved to `mc-tfg-anvil:v1:corrupt:<ISO timestamp>`.
- **Forging values:**
  - work range 0…150, so the plan never leaves it;
  - target = `40 + Xoroshiro(seed).forkPositional().fromHashOf(recipeId).nextInt(74)`;
  - step values: `hit_light −3`, `hit_medium −6`, `hit_hard −9`, `draw −15`, `punch +2`, `bend +7`, `upset +13`, `shrink +16`.
- **Mobile:**
  - no horizontal overflow at 360 px;
  - touch targets ≥ 44×44 px;
  - input font ≥ 16 px;
  - nothing is available only on hover.
- **Commits** happen only with the author's permission (their standing rule). The commit steps below are for when that permission is given for the run.

## Review Focus

1. **Seed text the way Minecraft reads it:**
   - `" 123 "` → `123n`;
   - `"+123"` → `123n` (Java `Long.parseLong` accepts `+`);
   - `"9223372036854775808"` (out of range) → hashed as text;
   - `""` → invalid.

   Owned by Task 3.
2. **A recipe whose rules no plan can meet** (e.g. `hit_last` + `draw_last`). `solve` returns `null`, and the card shows the "no plan" message instead of crashing. Covered by Tasks 3 and 11.
3. **The dataset fails to load** (offline, 404 on the base path, invalid JSON). The app shows an error with a Retry button, not a blank page. Covered by Tasks 4 and 8.
4. **Two open tabs.** A seed added in tab A appears in tab B through the `storage` event, and tab B never overwrites it with stale state. Owned by Task 6.
5. **`localStorage` unavailable** (private mode or quota). The app works in memory and shows a notice; adding a seed doesn't throw. Owned by Task 6.

---

### Task 1: Repository, legacy rescue and toolchain

**Files:**
- Create:
  - `legacy/artifact/{index.html,core.js,data.js,items.png,steps.png}`;
  - `legacy/scratch/{gen2.py,gen.py,data.old.js,chk.js,solveall.js}`;
  - `tools/java-oracle/{T.java,README.md}`;
  - `tests/fixtures/targets/{seed_0.txt,seed_12345.txt,seed_-7347267541319917241.txt}`;
  - `package.json`, `vite.config.ts`, `svelte.config.js`, `tsconfig.json`, `eslint.config.js`, `.prettierrc`, `.gitignore`;
  - `index.html`, `src/main.ts`, `src/App.svelte`;
  - `AGENTS.md`, `CLAUDE.md`, `README.md`, `LICENSE`, `NOTICE.md`;
  - `tests/smoke.test.ts`.

**Interfaces:**
- Produces: these npm scripts, used by every later task:
  - `dev`, `build`, `preview`;
  - `check` (svelte-check);
  - `lint` (eslint + prettier --check);
  - `test` (vitest run);
  - `e2e` (playwright test);
  - `i18n:check` (added in Task 7, a no-op `true` until then);
  - `verify` = `check && lint && i18n:check && test`.

- [ ] **Step 1: Rescue the sources.**
  - `git init` in `~/src/mc-tfg-anvil` (the spec already sits there).
  - Get the artifact files by an Artifact `read` of `https://claude.ai/artifact/Sxc5Ff4enrNZs1YfYV5hkQ` with `paths` `[index.html, core.js, data.js, items.png, steps.png]`, then copy them into `legacy/artifact/`.
  - Copy the scratch sources from `the session scratchpad (`anvil/` folder)`. The files `java_0.txt`, `java_12345.txt` and `java_-7347267541319917241.txt` become `tests/fixtures/targets/seed_<n>.txt`, and `jt/T.java` becomes `tools/java-oracle/T.java`.
  - The oracle README says how T.java was run: compiled against the 1.20.1 client jar with mojmap-obfuscated SRG method names, one recipe id per argument. Each output line is `<recipeId> <target>`.
- [ ] **Step 2: Scaffold the app.**
  - Run `npm create vite@latest . -- --template svelte-ts`, then add the dev dependencies: `vitest @testing-library/svelte @testing-library/jest-dom jsdom @playwright/test eslint typescript-eslint eslint-plugin-svelte prettier prettier-plugin-svelte svelte-check`; and the dependency `zod`.
  - `tsconfig`: `strict`, `noUncheckedIndexedAccess`.
  - `vite.config.ts`: `base: '/mc-tfg-anvil/'`; the Vitest block uses `environment: 'jsdom'`, `setupFiles: ['tests/setup.ts']` (imports jest-dom), and `resolve.conditions: ['browser']` when `process.env.VITEST`.
- [ ] **Step 3: Write `tests/smoke.test.ts`.** It renders `App.svelte` with Testing Library and asserts the document contains an element with `data-testid="app-root"`. Run `npm test`: expected FAIL until `App.svelte` has that root, then PASS.
- [ ] **Step 4: Write `AGENTS.md`.**
  - Contents: the project purpose; the module map (copy spec §6.11); every npm script; the rules from Global Constraints; and how to add a language, regenerate data (`python3 tools/datagen/generate.py --instance <path> --pack-version <v>`) and add a name override.
  - `CLAUDE.md` is the single line `@AGENTS.md`.
  - `LICENSE` is MIT, copyright "mc-tfg-anvil contributors".
  - `NOTICE.md` credits TerraFirmaCraft, TerraFirmaGreg, GregTech CEu, Firmalife and the other mods whose textures and lang appear in `public/data`, and says the project is unofficial.
- [ ] **Step 5: Verify.** Run `npm run verify`. Expected: all pass, 1 test.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "chore: scaffold svelte app, rescue legacy sources and oracle fixtures"`

### Task 2: Target formula (Xoroshiro + MD5)

**Files:**
- Create: `src/lib/core/xoroshiro.ts`, `src/lib/core/md5.ts`, `src/lib/core/target.ts`
- Test: `tests/core/target.test.ts`

**Interfaces:**
- Produces:
  - `md5(text: string): Uint8Array`, which hashes the UTF-8 bytes;
  - `class Xoroshiro { static fromSeed(seed: bigint): Xoroshiro; nextLong(): bigint; nextBound(bound: number): number }`;
  - `computeTarget(seed: bigint, recipeId: string): number`.

- [ ] **Step 1: Write the failing tests.**

```ts
import { readFileSync, readdirSync } from 'node:fs';
const dir = 'tests/fixtures/targets';
for (const f of readdirSync(dir)) {
  const seed = BigInt(f.match(/^seed_(-?\d+)\.txt$/)![1]);
  test(`matches the game for seed ${seed}`, () => {
    for (const line of readFileSync(`${dir}/${f}`, 'utf8').trim().split('\n')) {
      const [id, t] = line.split(' ');
      expect(computeTarget(seed, id)).toBe(Number(t));
    }
  });
}
test('md5 hashes utf-8', () => {
  expect(Buffer.from(md5('')).toString('hex')).toBe('d41d8cd98f00b204e9800998ecf8427e');
  expect(Buffer.from(md5('медь')).toString('hex')).toBe(createHash('md5').update('медь').digest('hex'));
});
```

- [ ] **Step 2:** Run `npx vitest run tests/core/target.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement.** Port `legacy/artifact/core.js` (the `Xoroshiro`, `fromSeed`, `md5`, `be64` and `target` code) to typed modules. The behaviour must stay bit-identical, and the BigInt arithmetic stays masked to 64 bits.
- [ ] **Step 4:** Run the same command. Expected: PASS, 3 seeds × 830 lines.
- [ ] **Step 5:** `git commit -m "feat(core): world target formula verified against game output"`

### Task 3: Rules, solver and seed parsing

**Files:**
- Create: `src/lib/core/steps.ts`, `src/lib/core/rules.ts`, `src/lib/core/solver.ts`, `src/lib/core/seed.ts`
- Test: `tests/core/solver.test.ts`, `tests/core/seed.test.ts`

**Interfaces:**
- Produces:
  - `type StepId = 'hit_light'|'hit_medium'|'hit_hard'|'draw'|'punch'|'bend'|'upset'|'shrink'`;
  - `STEPS: readonly { id: StepId; value: number }[]` (values from Global Constraints) and `WORK_LIMIT = 150`;
  - `type RuleType = 'hit'|'draw'|'punch'|'bend'|'upset'|'shrink'` and `type RuleOrder = 'last'|'second_last'|'third_last'|'not_last'|'any'`;
  - `interface Rule { type: RuleType; order: RuleOrder }` and `parseRule(raw: string): Rule | null`;
  - `ruleMetByTail(rule: Rule, tail: (StepId|undefined)[]): boolean`, where tail = [last, second last, third last];
  - `solve(goal: number, rules: Rule[], start?: number): StepId[] | null`;
  - `simulate(plan: StepId[], count: number): number` (the work after the first `count` hits);
  - `type ParsedSeed = { value: bigint; fromText: boolean }` and `parseSeed(input: string): ParsedSeed | null`.

- [ ] **Step 1: Write the failing tests.**

```ts
// solver.test.ts
test('reaches goal within limits and meets rules', () => {
  const rules = ['hit_last', 'bend_not_last', 'draw_not_last'].map(r => parseRule(r)!);
  for (let goal = 40; goal < 114; goal++) {
    const plan = solve(goal, rules)!;
    let w = 0;
    for (const s of plan) { w += STEPS.find(x => x.id === s)!.value; expect(w).toBeGreaterThanOrEqual(0); expect(w).toBeLessThanOrEqual(150); }
    expect(w).toBe(goal);
    const tail = plan.slice(-3).reverse();
    for (const r of rules) expect(ruleMetByTail(r, tail)).toBe(true);
  }
});
test('first hit at 0 is never negative', () => { expect(['punch','bend','upset','shrink']).toContain(solve(40, [])![0]); });
test('unmeetable rules give null', () => {
  expect(solve(60, [parseRule('hit_last')!, parseRule('draw_last')!])).toBeNull();
});
test('unknown rule string is rejected', () => { expect(parseRule('twist_last')).toBeNull(); });
// seed.test.ts
test.each([
  [' 123 ', 123n, false], ['+123', 123n, false], ['-7347267541319917241', -7347267541319917241n, false],
  ['9223372036854775808', BigInt(javaHash('9223372036854775808')), true],
  ['TFGM1', BigInt(javaHash('TFGM1')), true],
])('parseSeed(%j)', (input, value, fromText) => expect(parseSeed(input)).toEqual({ value, fromText }));
test('empty seed is invalid', () => expect(parseSeed('   ')).toBeNull());
```

  `javaHash` is a test-local reference implementation: a loop with `Math.imul(31, h) + charCode | 0` over UTF-16 code units.

- [ ] **Step 2:** Run `npx vitest run tests/core`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Port `parseRule`, `ruleOk` and `solve` from `legacy/artifact/core.js`: the same BFS over the state (work, last, second last); the fewest hits first, ties broken by the fewest switches; a depth cap of 64.
  - `parseSeed`: trim; then match `/^[+-]?\d+$/`; if the value is within the signed 64-bit range, use it as is; otherwise hash the trimmed text like Java's `String.hashCode`.
- [ ] **Step 4:** Run `npx vitest run tests/core`. Expected: PASS.
- [ ] **Step 5:** `git commit -m "feat(core): rules, solver and minecraft seed parsing"`

### Task 4: Dataset schema and async data sources

**Files:**
- Create: `src/lib/data/schema.ts`, `src/lib/data/source.ts`, `src/lib/data/bundled.ts`, `src/lib/data/registry.ts`
- Test: `tests/data/schema.test.ts`, `tests/data/bundled.test.ts`

**Interfaces:**
- Consumes: `parseRule` (Task 3), which the schema uses to refine rule strings.
- Produces:
  - **Types:** `DatasetSchema` (zod), `type Dataset = z.infer<typeof DatasetSchema>`, `type Recipe`, `type Family`, `type Metal`, `type LocalizedName = { en: string; ru?: string }`, `type Locale = 'en'|'ru'`, and `nameIn(n: LocalizedName, locale: Locale): string` (falls back to `en`).
  - **Interface:** `interface DataSource { id: string; kind: 'bundled'|'user'; label: string; packVersion: string; load(): Promise<Dataset> }`.
  - **Errors:** `class DataLoadError extends Error { cause: 'network'|'http'|'parse'|'schema'; status?: number }`.
  - **Sources:** `createBundledSource(packVersion: string, baseUrl?: string): DataSource`, which fetches `${import.meta.env.BASE_URL}data/<packVersion>/dataset.json`.
  - **Registry:** `listSources(): Promise<DataSource[]>`, `getSource(id: string): Promise<DataSource | undefined>`, and `BUNDLED_PACK_VERSIONS: readonly string[]` (filled in Task 5).

- [ ] **Step 1: Write the failing tests.**
  - `schema.test.ts`: the minimal valid dataset of spec §6.4 parses (one metal, one family, one recipe); a recipe with rule `twist_last` fails; a dataset without `icons`, without `ru` names and without any `icon` index still parses; `schema !== 1` fails.
  - `bundled.test.ts` stubs `fetch` with `vi.stubGlobal` and checks four cases:
    - a rejected fetch → `DataLoadError` with cause `'network'`;
    - a 404 → `'http'` with status 404;
    - bad JSON → `'parse'`;
    - a schema violation → `'schema'`.
- [ ] **Step 2:** Run `npx vitest run tests/data`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The schema follows spec §6.4 exactly. Add a `superRefine` that checks every `recipe.family` and `recipe.metal` key exists and every icon index is less than `atlas cols × rows`; for the row count, store `rows` next to `cols` in `icons`.
  - The registry is a module-level async function that returns the bundled sources. It is the single place where user sources will be added later.
- [ ] **Step 4:** Run `npx vitest run tests/data`. Expected: PASS.
- [ ] **Step 5:** `git commit -m "feat(data): zod dataset schema and async bundled data source"`

### Task 5: Data generator and the bundled dataset

**Files:**
- Create:
  - `tools/datagen/generate.py`;
  - `tools/datagen/extract.py` (pure recipe and name extraction);
  - `tools/datagen/icons.py` (rendering and atlas);
  - `tools/datagen/overrides/names.ru.json` and `names.en.json`;
  - `tools/datagen/tests/test_extract.py` and `tools/datagen/tests/fixtures/`.
- Create (output): `public/data/<packVersion>/dataset.json`, `icons.png`, `steps.png`
- Modify: `src/lib/data/registry.ts` (`BUNDLED_PACK_VERSIONS`)
- Test: `tests/data/bundled-dataset.test.ts`

**Interfaces:**
- Consumes: the dataset format of Task 4. It is mirrored in Python as plain dicts, and the TS schema test is the contract.
- Produces: `python3 tools/datagen/generate.py --instance <instance>/minecraft --pack-version <v> [--out public/data]`.

- [ ] **Step 1: Write the failing Python tests** in `test_extract.py`, on small hand-made export JSONs in `fixtures/`:
  - a `tfc:anvil` recipe yields `rules`, `tier`, input item and count, and output item and count;
  - metal-variant ids (`tfc:anvil/copper_pickaxe_head`, `tfc:anvil/bronze_pickaxe_head`) land in one family `pickaxe_head` with metals `copper` and `bronze`;
  - a name override from `names.ru.json` wins over the lang value;
  - the output is deterministic: two runs give byte-identical JSON.
- [ ] **Step 2:** Run `python3 -m unittest discover -s tools/datagen/tests -v`. Expected: FAIL.
- [ ] **Step 3: Implement** by porting `legacy/scratch/gen2.py`:
  - the asset index and its priority: resource packs, then kubejs, then mods, then the client jar;
  - lang merging; GT material tinting; the model resolution;
  - recipe discovery from `local/kubejs/export`;
  - group assignment as in the legacy `items` and `other` split.

  On top of the port: seed `names.ru.json` from the Russian names in `legacy/scratch/data.old.js`, keyed by family key or recipe id; write JSON with `sort_keys=True`; keep the icon order stable by sorting the item ids.
- [ ] **Step 4:** Run the unit tests again. Expected: PASS.
- [ ] **Step 5: Generate.** Ask the author for the pack-version label. The instance with an export is `~/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances/111TerraFirmaGreg-Modern/minecraft`; check that it still exists first. Run the generator and set `BUNDLED_PACK_VERSIONS = ['<v>']`.
- [ ] **Step 6: Write `bundled-dataset.test.ts`.** It reads each `public/data/*/dataset.json` from disk, parses it with `DatasetSchema`, and for every recipe asserts `solve(computeTarget(s, r.id), r.rules.map(parseRule))` is non-null for seeds `0n`, `12345n` and `-7347267541319917241n`. The recipe count must be at least the legacy page's (66 families + 27 other). Run `npm test`. Expected: PASS.
- [ ] **Step 7:** `git commit -m "feat(datagen): generator and bundled TFG dataset"`

### Task 6: Storage and the seed library

**Files:**
- Create: `src/lib/state/storage.ts`, `src/lib/state/app-state.svelte.ts`
- Test: `tests/state/storage.test.ts`, `tests/state/seeds.test.ts`

**Interfaces:**
- Consumes: `parseSeed` (Task 3).
- Produces:
  - **Types:** `StoredState` (spec §6.5, without `locale`) and `type SeedEntry = { id: string; name: string; input: string; createdAt: string }`.
  - **Storage:** `loadState(): { state: StoredState; persistent: boolean }` and `saveState(s: StoredState): boolean`.
  - **Migration:** `migrate(raw: unknown): StoredState`. An unknown or newer version → empty state, with the raw document kept under the corrupt key.
  - **Rune store** `appState` with:
    - `.seeds`, `.activeSeed: SeedEntry|null`, `.activeSeedValue: bigint|null`, `.persistent: boolean`, `.ui`;
    - `addSeed(input: string, name?: string): { ok: true; id: string; duplicateOf?: string } | { ok: false; reason: 'invalid' }`;
    - `renameSeed(id, name)`, `deleteSeed(id)`, `setActiveSeed(id)`, `setUi(patch)`.

- [ ] **Step 1: Write the failing tests.**
  - `storage.test.ts` stubs `localStorage` with an in-memory fake.
    - **Round trip:** the state survives a save and a load.
    - **Corrupt JSON:** the raw text is moved to `mc-tfg-anvil:v1:corrupt:*`, and an empty state is returned.
    - **Storage unavailable:** with a `localStorage` that throws on access, `loadState()` returns `persistent: false` and `saveState` returns `false` without throwing (Review Focus 5).
  - `seeds.test.ts`:
    - the first `addSeed` makes the seed active;
    - adding `'+123'` after `'123'` returns `duplicateOf`;
    - an invalid input returns `{ ok: false }`;
    - deleting the active seed activates the next one, or `null` when none is left;
    - **two tabs (Review Focus 4):** dispatch a `storage` event for the state key carrying a document with an extra seed; `appState.seeds` then includes it, and a following `renameSeed` saves both seeds.
- [ ] **Step 2:** Run `npx vitest run tests/state`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Ids come from `crypto.randomUUID()`.
  - Every mutation saves at once.
  - A `storage` listener for the state key reloads the state.
  - The one-time import of the legacy `anvil:seed` key (name "Imported") happens only when the library is empty. It is optional per the spec; skip it if it complicates the code.
- [ ] **Step 4:** Run `npx vitest run tests/state`. Expected: PASS.
- [ ] **Step 5:** `git commit -m "feat(state): versioned storage and named seed library"`

### Task 7: Localization (Paraglide)

**Files:**
- Create: `project.inlang/settings.json`, `messages/en.json`, `messages/ru.json`, `src/lib/i18n/locale.ts`, `scripts/check-i18n.mjs`
- Modify: `vite.config.ts` (the Paraglide plugin), `package.json` (`i18n:check`)
- Test: `tests/i18n/locale.test.ts`

**Interfaces:**
- Produces:
  - the `m` messages from `src/lib/paraglide/messages.js`;
  - `currentLocale(): Locale`;
  - `switchLocale(l: Locale): void`.

  The generated `src/lib/paraglide/` is git-ignored and is built by the Vite plugin and before `check` and `test`.

- [ ] **Step 1: Configure the plugin.** In `vite.config.ts`, add `paraglideVitePlugin({ project: './project.inlang', outdir: './src/lib/paraglide', strategy: ['localStorage', 'preferredLanguage', 'baseLocale'] })`. In the settings, `baseLocale: "en"` and `locales: ["en", "ru"]`.
- [ ] **Step 2: Write the failing test.**
  - With `navigator.languages = ['ru-RU']` and no stored choice, `currentLocale()` is `'ru'`. With `['de-DE']` it is `'en'`.
  - The count message gives «1 удар», «3 удара», «5 ударов» and «21 удар», and in English «1 hit» and «5 hits».
- [ ] **Step 3: Write the messages.**
  - Every string the UI needs, in both files: the welcome, seed and calculator labels; step and rule names; the rule order phrases; error texts. Take the Russian copy from `legacy/artifact/index.html`.
  - The plural message uses the Paraglide 2 variant format:

```json
"hits_count": [{ "declarations": ["input count", "local n = count: plural"], "selectors": ["n"],
  "match": { "n=one": "{count} удар", "n=few": "{count} удара", "n=many": "{count} ударов", "n=*": "{count} удара" } }]
```

  `scripts/check-i18n.mjs` exits 1 when `ru.json` lacks a key that `en.json` has, or the other way round.
- [ ] **Step 4:** Run `npm run i18n:check && npx vitest run tests/i18n`. Expected: PASS.
- [ ] **Step 5:** `git commit -m "feat(i18n): paraglide with en/ru and key parity check"`

### Task 8: App shell — router, header, data loading states

**Files:**
- Create:
  - `src/lib/router.svelte.ts`;
  - `src/lib/state/dataset.svelte.ts`;
  - `src/lib/components/Header.svelte`, `SeedSwitcher.svelte`, `LocaleSwitch.svelte`, `LoadState.svelte`.
- Modify: `src/App.svelte`
- Test: `tests/ui/shell.test.ts`

**Interfaces:**
- Consumes: `listSources`, `DataLoadError` (Task 4); `appState` (Task 6); `m` and `switchLocale` (Task 7).
- Produces:
  - **Router:** `route` (rune) `{ name: 'welcome'|'calculator' }` and `navigate(name)`.
  - **Dataset store** `datasetState`, with `.status: 'loading'|'ready'|'error'`, `.dataset: Dataset|null`, `.error: DataLoadError|null`, `.source: DataSource|null`, and `reload(): Promise<void>`.
  - **Startup:** if the library is empty, go to `welcome`; otherwise go to `calculator`.

- [ ] **Step 1: Write the failing tests.**
  - With an empty library, the welcome route renders.
  - With a seed stored, the calculator route renders.
  - With `fetch` rejecting, the UI shows `m.data_error()` and a Retry button. Clicking Retry calls `fetch` again (Review Focus 3).
  - While loading, a loading indicator shows.
- [ ] **Step 2:** Run `npx vitest run tests/ui/shell.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The hash router listens to `hashchange`.
  - The header shows:
    - the title;
    - `SeedSwitcher`, a native `<select>` of seed names (number when unnamed) plus a "Manage seeds" button that opens the dialog from Task 12;
    - `LocaleSwitch`;
    - an "About" link to `#/welcome`.
  - When `appState.persistent` is false, a banner shows `m.storage_unavailable()`.
  - The global CSS variables come from the legacy palette (`legacy/artifact/index.html` `:root`). The light and dark themes follow `prefers-color-scheme`.
  - The source selector stays hidden while `listSources()` returns a single source.
- [ ] **Step 4:** Run the same test. Expected: PASS.
- [ ] **Step 5:** `git commit -m "feat(ui): app shell, hash router and async data states"`

### Task 9: Welcome screen

**Files:**
- Create: `src/routes/Welcome.svelte`
- Test: `tests/ui/welcome.test.ts`

**Interfaces:**
- Consumes: `appState.addSeed`, `datasetState.source.packVersion`, `navigate`.

- [ ] **Step 1: Write the failing test.**
  - The screen shows the pack version from the loaded source and «1.20.1».
  - Typing `-7347267541319917241` with the name `TFGM1` and submitting adds the seed and navigates to the calculator.
  - Submitting an empty field shows `m.seed_invalid()` and stays on the screen.
  - Opened through "About" with seeds present, it shows a "Back to calculator" button instead of requiring a new seed.
- [ ] **Step 2:** Run `npx vitest run tests/ui/welcome.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Content per spec §6.6: what the tool does, the versions, how to get a seed (`/seed` needs operator rights), and that the project is unofficial.
  - The seed `<input>` uses `inputmode="text"` (text seeds are valid), `autocomplete="off"` and a font-size of 16 px.
  - Below the field, a live hint shows "text seed → <number>" when the input is hashed.
- [ ] **Step 4:** Run the same test. Expected: PASS.
- [ ] **Step 5:** `git commit -m "feat(ui): welcome screen with first seed entry"`

### Task 10: Recipe picker — tabs, metals, fuzzy search, grid

**Files:**
- Create: `src/lib/core/search.ts`, `src/lib/components/RecipePicker.svelte`, `src/lib/components/Icon.svelte`
- Test: `tests/core/search.test.ts`, `tests/ui/picker.test.ts`

**Interfaces:**
- Consumes: `Dataset`, `nameIn` (Task 4); `appState.ui` and `setUi` (Task 6).
- Produces:
  - `score(query: string, ...fields: string[]): number`;
  - `rank<T>(list: T[], query: string, fields: (x: T) => string[]): T[]`;
  - `<Icon index={number|undefined} size={number} />`, which shows a placeholder tile when the index or the atlas is missing;
  - `RecipePicker` emits `onselect(recipeId: string)`.

- [ ] **Step 1: Write the failing search tests.** These are the legacy behaviours, each as one assertion:
  - an exact word beats a prefix, and a prefix beats a substring;
  - `'pikaxe'` finds "Pickaxe Head" (typo);
  - `'rib'` finds "Refined Iron Bloom" (initials);
  - `'кирка'` finds the Russian name;
  - `'ё'` equals `'е'`;
  - an empty query keeps the original order;
  - a query with no match gives an empty list.
- [ ] **Step 2: Write the failing picker test.**
  - The tab counts follow the search text.
  - Selecting a metal filters the grid to recipes with that metal.
  - Clicking an item calls `onselect` with its recipe id.
  - With the locale set to `ru`, the grid shows Russian names, falling back to English when `ru` is absent.
- [ ] **Step 3:** Run `npx vitest run tests/core/search.test.ts tests/ui/picker.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement.**
  - Port `lev`, `subseq`, `tokenScore` and `score` from `legacy/artifact/index.html`.
  - The grid is built from families (with the selected metal) plus the `other` recipes.
  - Every tappable element is at least 44 px tall.
- [ ] **Step 5:** Run the same tests. Expected: PASS.
- [ ] **Step 6:** `git commit -m "feat(ui): recipe picker with fuzzy search"`

### Task 11: Forging card and custom recipe

**Files:**
- Create: `src/lib/components/ForgingCard.svelte`, `HeatScale.svelte`, `PlanChips.svelte`, `RuleList.svelte`, `CustomRecipe.svelte`
- Create: `src/routes/Calculator.svelte`
- Test: `tests/ui/card.test.ts`

**Interfaces:**
- Consumes: `computeTarget` (Task 2); `solve`, `simulate`, `ruleMetByTail`, `parseRule` (Task 3); `appState` (Task 6); `RecipePicker` (Task 10).
- Produces: `Calculator` composes the picker and the card. The card props are `{ recipe: Recipe | CustomRecipe; seed: bigint }`, with `type CustomRecipe = { id: string; rules: string[] }`.

- [ ] **Step 1: Write the failing tests.**
  - Seed `-7347267541319917241` and recipe `tfc:anvil/copper_pickaxe_head` show the same target number as the fixture line for that id.
  - Clicking chips advances the progress, and the progress text shows the current work. Clicking a finished chip undoes it and every hit after it.
  - A custom recipe with rules `hit_last` + `draw_last` shows `m.no_plan()` and does not throw (Review Focus 2).
  - Changing the active seed resets the progress and updates the target.
  - "Copy id" writes the recipe id to `navigator.clipboard`, which is stubbed.
- [ ] **Step 2:** Run `npx vitest run tests/ui/card.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, with the legacy look as the reference:
  - the target number on the heat gradient scale with a goal marker, and a current-work marker once any hit is marked;
  - the rules with ✓ when the plan's tail meets them;
  - the plan chips: repeats collapsed to ×N, with progress dots; the chip `title` texts are also shown as visible labels, so nothing depends on hover.

  The custom recipe form validates the id against `/^[a-z0-9_.-]+:[a-z0-9_./-]+$/` and saves into `appState.ui.custom`.
- [ ] **Step 4:** Run the same test. Expected: PASS.
- [ ] **Step 5:** `git commit -m "feat(ui): forging card with plan progress and custom recipe"`

### Task 12: Seed library dialog

**Files:**
- Create: `src/lib/components/SeedLibrary.svelte`
- Test: `tests/ui/seed-library.test.ts`

**Interfaces:**
- Consumes: the `appState` seed functions (Task 6). It is opened from `SeedSwitcher` (Task 8).

- [ ] **Step 1: Write the failing test.**
  - Add: a duplicate shows `m.seed_duplicate()` and adds the seed on a second confirm.
  - Rename.
  - Delete asks for confirmation. Deleting the last seed navigates to the welcome screen.
  - Selecting a row makes it active.
- [ ] **Step 2:** Run `npx vitest run tests/ui/seed-library.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** as a `<dialog>`. On widths of 640 px or less it is styled as a bottom sheet, anchored to the bottom, full width, with a max-height of 85 dvh.
- [ ] **Step 4:** Run the same test. Expected: PASS.
- [ ] **Step 5:** `git commit -m "feat(ui): seed library dialog"`

### Task 13: Mobile layout, wake lock and end-to-end tests

**Files:**
- Create: `src/lib/wake-lock.ts`, `playwright.config.ts`, `e2e/flow.spec.ts`
- Modify: the layout styles in `Calculator.svelte`, `ForgingCard.svelte`, `RecipePicker.svelte`, `Header.svelte`

**Interfaces:**
- Produces: `holdWakeLock(active: boolean): void`. It does nothing when `navigator.wakeLock` is absent and re-acquires the lock on `visibilitychange`.

- [ ] **Step 1: Write the failing e2e test.** `e2e/flow.spec.ts` runs in two Playwright projects, `phone` (360×740, `hasTouch`) and `desktop` (1280×800), against `vite preview`. The flow:
  - welcome;
  - enter seed `-7347267541319917241`;
  - search `pickaxe`;
  - pick the copper pickaxe head;
  - the target equals the fixture value;
  - tap the first chip, and the progress updates.

  It asserts `document.documentElement.scrollWidth <= innerWidth` on every screen, and that each chip's bounding box is at least 44×44. It saves screenshots to `test-results/`.
- [ ] **Step 2:** Run `npm run build && npx playwright test`. Expected: FAIL on the phone layout.
- [ ] **Step 3: Implement the mobile layout** per spec §6.13:
  - on a phone the forging card comes first;
  - once a recipe is selected, the picker collapses into a "change recipe" bar that expands it;
  - the plan chips are sticky at the top of the viewport while the card is in view;
  - safe-area insets are respected.

  Call `holdWakeLock(progress > 0 && progress < plan.length)` from the card.
- [ ] **Step 4:** Run `npx playwright test`. Expected: PASS in both projects.
- [ ] **Step 5:** `git commit -m "feat(ui): mobile-first layout, wake lock, e2e on phone and desktop"`

### Task 14: CI and deploy to GitHub Pages

**Files:**
- Create: `.github/workflows/deploy.yml`
- Modify: `README.md` (the live URL, dev commands, the data regeneration pointer), `AGENTS.md` (the final module map)

- [ ] **Step 1: Write the workflow.** On a push to `main` and on `workflow_dispatch`:
  - `actions/checkout`, then `actions/setup-node` with Node 24 and the npm cache;
  - `npm ci`, `npm run verify`;
  - `npx playwright install --with-deps chromium`, `npm run build`, `npx playwright test`; upload `test-results/` as an artifact;
  - `actions/upload-pages-artifact` (`dist`), then `actions/deploy-pages`;
  - permissions `pages: write` and `id-token: write`.
- [ ] **Step 2: Verify locally.** Run `npm run verify && npm run build && npx playwright test`. Expected: all pass, and `dist/` has `data/<v>/dataset.json` under the base path.
- [ ] **Step 3:** `git commit -m "ci: verify, e2e and deploy to github pages"`
- [ ] **Step 4: Hand off to the author.** Ask them to create the GitHub repo `mc-tfg-anvil`, enable Pages with the source "GitHub Actions", and confirm the push. Do not push without their permission.
