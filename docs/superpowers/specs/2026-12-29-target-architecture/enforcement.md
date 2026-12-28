# Machine enforcement of the architecture

Question: which mechanisms can stop a future human or AI implementer from silently breaking the layer rules of
`.claude/skills/app-architecture/SKILL.md` and AGENTS.md rules 3, 4, 10, 11, on this exact stack (Svelte 5.63,
TypeScript 6.0.3, ESLint 10.17, typescript-eslint 8.74, eslint-plugin-svelte 3.24, Vitest 5)?

Every claim marked "proved" below was run in `/tmp/claude-1000/s/870622628775/scratchpad/enforce/` against a copy
of the real `src/` (commit `5623633`), with ESLint 10.17.0 and the repository's own base config (js + ts + svelte
recommended, `projectService`, `extraFileExtensions: ['.svelte']`).

## 1. Where the code stands today (baseline the guards will meet)

Running the recommended rules (section 4.1, exactly as written there) over the current `src/` gives 35 findings,
all of them known:

| Rule                                      | Count | What                                                                                   | Known break                 |
| ----------------------------------------- | ----: | -------------------------------------------------------------------------------------- | --------------------------- |
| `arch/layers` (components/routes → core)  |    18 | value imports of `core/` in 14 components and `Welcome`: `WORK_LIMIT`, `stepValue`, `parseRule`, `solve`, `computeTarget`, `parseSeed`, `compareVersions`, `isRecipeId`, `RULE_*`, `simulate`, `formatPlan`, `ruleMetByTail` | F8 (ChainCard) + policy gap |
| `arch/layers` (state → paraglide)         |     1 | `state/seed-label.ts`                                                                  | F14                         |
| `no-restricted-imports` (domain calls)    |     7 | `goalsOf`/`chainView`/`solve`/`computeTarget` in ChainCard, MetalNav, Calculator       | F7, F8                      |
| `arch/one-address-writer`                 |     1 | `Calculator.svelte:40` `location.hash =`                                               | F7                          |
| `arch/decode-in-select`                   |     6 | `ui.group ===` in MetalNav, RecipePicker, Calculator                                   | F6                          |
| `arch/no-pref-copy`                       |     2 | `$state(metalsMain.get())`, `$state(favGrouped.get())`                                 | F11                         |

Two consequences for the plan:

- "Components may not import `core/`" is not true today even outside the known breaks: small constants and pure
  helpers (`WORK_LIMIT`, `stepValue`, `parseSeed`, `compareVersions`) are imported by design. The target must
  decide: either the rule is "type-only imports of core" and data/ re-exports what components need (a
  `data/view-kit.ts` facade), or a named allowlist of core modules (`core/steps`) stays. The rule below supports
  both (`TYPE_ONLY`, or add `core` to `ALLOWED.components` with an `importNames` deny list).
- The guards must land with a ratchet, not a big-bang fix: ESLint bulk suppressions (section 3, E4) freeze the 35
  findings per file and rule, and every new one fails at once.

## 2. Mechanisms compared

| Mechanism | What it can enforce | `.svelte`? | ESLint 10 / TS 6 | Cost | False-positive risk |
| --- | --- | --- | --- | --- | --- |
| Core `no-restricted-imports` / `@typescript-eslint/no-restricted-imports` per `files` glob | banned specifiers and named imports (`importNames` + `regex`), `allowTypeImports` | yes (proved) | built in | none | low; misses `import()` and re-exports through a third module; relative specifiers need regexes |
| Core `no-restricted-syntax` per glob | any AST shape: `location.hash =`, `history.pushState`, `ui.group ===`, `startsWith('recipe:')`, `$state(x.get())`, `as PageRef` | yes (proved, `<script>` only, not template expressions) | built in | none | medium: selectors match names, not types; aliasing (`const { group } = ui`) escapes. **Options of one rule id do not merge across config objects**: a later glob replaces the earlier selectors, which already shapes `eslint.tests.js` |
| Local plugin with one rule per invariant (like `test-policy/no-raised-timeouts`) | the above, each with its own id, files and ignores; path-resolved layer matrix | yes (proved) | flat-config object plugin, no package | ~120 lines JS | low; logic is under our tests |
| `eslint-plugin-boundaries` 7.4.5 | element types by glob, allowed dependency matrix, entry points, unknown files | yes, with `eslint-import-resolver-typescript` 4.4.6 and `extensions: ['.svelte']` (proved: 22 findings) | peer `eslint >=6` (works on 10.17) | new dep + resolver; v7 renamed rules (`element-types` → `dependencies`), type-only filter only for `import type {}` declarations, not inline `{ type X }` | low, but its config is a second language to learn |
| `eslint-plugin-import-x` 4.20.5 `no-restricted-paths` | zone → zone import bans | needs resolver for `.svelte` | peer `^10.0.0` ok | new dep + resolver | low; no type-only nuance beyond `allowTypeImports`-like options |
| `@softarc/eslint-plugin-sheriff` 0.20.1 | module tags + barrel-only access (`index.ts` per module) | its core parses TS only; `.svelte` importers not analysed | peer `^10.0.0` ok, `typescript <7` | forces barrels; big restructuring | high for this repo (no barrels) |
| `dependency-cruiser` 18.9.1 | whole import graph: layer rules, `type-only` vs value, cycles, orphans, reachability; own baseline (`--ignore-known`) | yes, uses `svelte/compiler` 5.63 (proved: 19 findings, 85 modules, 2.1 s) | independent of ESLint; TS 6 supported | new dep, separate config and CLI step | low; cannot see syntax rules |
| Vitest architecture test over the import graph (`ts.preProcessFile` + `svelte/compiler` `parse`) | edge set between layers as an inline snapshot; every file must belong to a layer; no `eslint-disable` can hide an edge | yes (proved, 0.9 s, 64 files) | no ESLint at all | ~50 lines, zero deps (both already installed) | none: it reports facts; a snapshot change is a visible diff |
| Separate `tsconfig.core.json` (`lib: ["ES2023"]`, `types: []`) | no DOM / Node globals in `core/` (`document`, `window`, `localStorage`, `fetch`) | n/a (core has no `.svelte`) | TS 6 (proved) | one file + one `tsc -p` in `check`; one ambient `TextEncoder` for `md5.ts` | none; does **not** block imports (a core file importing `svelte/store` or `../data/select` still compiles) |
| TS project references per layer | imports across project boundaries only through declared references | svelte-check does not build references; `.svelte` projects need `svelte2tsx` | heavy | high: composite builds, emitted d.ts, `noEmit` conflicts | n/a; not worth it here |
| Branded / opaque types with a module-private constructor (`unique symbol`) | illegal states unrepresentable: a `PageRef` / `SelectionRef` only from `pageOf()` in `select.ts`; object literals are rejected by tsc (proved) | yes (svelte-check) | TS 6 | design work per type (F6) | none; `as PageRef` bypasses it, so pair with a `no-restricted-syntax` cast ban (proved) |
| `eslint-comments/no-restricted-disable` (`@eslint-community/eslint-plugin-eslint-comments` 4.8.1) | no `eslint-disable` for `arch/*` in `src/`, including blanket `/* eslint-disable */` and inside `.svelte` (proved) | yes | peer `^10.0.0` ok | one small dep | none |
| ESLint bulk suppressions (`--suppress-rule`, `eslint-suppressions.json`, ESLint ≥ 9.24, in 10.17) | ratchet: per file × rule counts; one more violation in a file reports all of them; a fixed one makes lint fail until `--prune-suppressions` | yes (proved) | built in | none | none; but `--suppress-all` can re-baseline silently, so the file needs its own test |
| Skill, AGENTS.md rules, PR checklist, CODEOWNERS | intent, the "why", where new code goes, what the right shape is | n/a | n/a | writing | cannot guarantee anything: an agent may not load the skill; CODEOWNERS only works with branch protection and a second reviewer, and this repo pushes to `main` directly (CI gates the deploy, not the push) |

## 3. Experiments

All under `/tmp/claude-1000/s/870622628775/scratchpad/enforce/` (`npm install` there only: eslint@10.17.0,
typescript-eslint@8.74, eslint-plugin-svelte@3.24, svelte@5.63, typescript@6.0.3, eslint-plugin-boundaries,
eslint-plugin-import-x, eslint-import-resolver-typescript, dependency-cruiser,
@eslint-community/eslint-plugin-eslint-comments, @tsconfig/svelte, vite). Files: `eslint.arch.js`,
`eslint.config.js`, `probe.mjs`, `probe2.mjs`, `graph.mjs`, `.dependency-cruiser.cjs`,
`alt/eslint.boundaries.config.js`, `tsconfig.core.json`, `brand/`.

**E1. Local `arch` plugin + `no-restricted-imports` over the real tree.** `npx eslint src -f json` → 36 findings
with the first experiment config (it also had a `no-restricted-imports` paraglide ban for `core/data/state`, which
reported `seed-label.ts` a second time); 35 with the section 4.1 config, which leaves that ban to `arch/layers`.
5.7 s for the whole tree. First run found a bug in my resolver: `'../share'` has no
extension, so it fell into the `lib` bucket; the layer table must compare paths without extension (fixed in the
snippet below). That bug is the argument for testing the rule itself (E3).

**E2. `.svelte` inside the probe: `node probe.mjs`, 20 cases, all as expected (2.9 s including config load).**
Re-run against the section 4.1 config: 19 of 20 identical; the paraglide-in-data case now reports `arch/layers`
only (the duplicate ban was dropped), so its expected rule id in the policy test is `arch/layers`.

```
PASS src/lib/components/Icon.svelte "import { solve } from '../core/solver'" -> arch/layers,@typescript-eslint/no-restricted-imports
PASS src/lib/components/Icon.svelte "import type { StepId } from '../core/steps'" -> (clean)
PASS src/lib/components/Icon.svelte "import { goalsOf } from '../data/select'" -> @typescript-eslint/no-restricted-imports
PASS src/lib/components/Icon.svelte "import { goalsOf as g } from '../data/select'" -> @typescript-eslint/no-restricted-imports
PASS src/lib/components/Icon.svelte "import { entriesOf } from '../data/entries'" -> (clean)
PASS src/lib/components/Icon.svelte "location.hash = '#/x'" -> arch/one-address-writer
PASS src/lib/components/Icon.svelte "window.location.hash = '#/x'" -> arch/one-address-writer
PASS src/lib/components/Icon.svelte "history.pushState(null, '', '#/x')" -> arch/one-address-writer
PASS src/App.svelte "history.pushState(null, '', '#/x')" -> (clean)
PASS src/lib/components/Icon.svelte "const s = { ui: { group: 'x' } }" -> arch/decode-in-select
PASS src/lib/components/Icon.svelte "const r = { group: 'x' }" -> (clean)          # recipe.group is not ui.group
PASS src/lib/components/Icon.svelte "const sel = 'x'" -> arch/decode-in-select   # sel.startsWith('recipe:')
PASS src/lib/data/select.ts "export const f = (sel: string) => sel.startsWith('recipe:')" -> (clean)
PASS src/lib/components/Icon.svelte "const p = { get: () => 1 }" -> arch/no-pref-copy  # $state(p.get())
PASS src/lib/core/probe.ts "import { writable } from 'svelte/store'" -> arch/layers
PASS src/lib/core/probe.ts "export { m } from '../paraglide/messages.js'" -> arch/layers,...no-restricted-imports
PASS src/lib/data/probe.ts "import { m } from '../paraglide/messages.js'" -> arch/layers,...no-restricted-imports
PASS src/lib/data/probe.ts "export const load = () => import('../state/storage')" -> arch/layers
PASS src/lib/core/probe.ts "import { goalsOf } from '../data/select'" -> arch/layers
PASS src/lib/core/probe.ts "import { x } from './xoroshiro'" -> (clean)
all cases as expected
```

Pitfall found: `lintText` with a `.svelte` path that does not exist fails with "was not found by the project
service" (type-aware parsing). Probes for `.svelte` must lint text under an existing file name
(`src/lib/components/Icon.svelte`); `.ts` probe names may be new files. A rename then fails the guard test loudly,
which is fine.

**E3. Escape hatches: `node probe2.mjs`.** `// eslint-disable-next-line arch/layers`, a blanket
`/* eslint-disable */` in a `.ts` file and a disable comment inside a `.svelte` `<script>` each give
`@eslint-community/eslint-comments/no-restricted-disable`.

**E4. Ratchet: bulk suppressions.** `npx eslint src --suppress-rule arch/layers --suppress-rule
arch/decode-in-select --suppress-rule arch/no-pref-copy --suppress-rule arch/one-address-writer --suppress-rule
@typescript-eslint/no-restricted-imports` writes `eslint-suppressions.json` (per file, per rule, a count); the next
run reports 0. Adding one more `appState.ui.group === 'fav'` to `MetalNav.svelte` (3 suppressed) reports all 4
`arch/decode-in-select` errors and fails. Fixing one leaves an unused suppression, which fails until
`--prune-suppressions` shrinks the file.

**E5. dependency-cruiser.** `npx depcruise src --config .dependency-cruiser.cjs --output-type err` → the same 19
import breaks (18 components/routes → core values, 1 state → paraglide), no cycles, 2.1 s; `depcruise --info`
confirms `svelte/compiler@5.63.0` and `typescript@6.0.3` are used. Config needs
`enhancedResolveOptions.extensions` (plain `extensions` is rejected in v18) and
`exclude: '^src/lib/paraglide/(?!messages)'`.

**E6. eslint-plugin-boundaries 7.4.5** with `eslint-import-resolver-typescript`: works on `.svelte` (22 findings
with `disallow: ['core']`). `disallow: [['core', { importKind: 'value' }]]` (the v6 syntax) found nothing; v7 moved
to a `boundaries/dependencies` rule and only sees `import type {}` declarations as type imports. Works, but adds a
resolver and a config dialect for what the 60-line local rule already does.

**E7. `tsconfig.core.json`** (`lib: ["ES2023"]`, `types: []`): `tsc -p tsconfig.core.json` on the real core gives
one error, `md5.ts: Cannot find name 'TextEncoder'`; with a 3-line `src/lib/core/env.d.ts` declaring only
`TextEncoder` it passes (1.0 s). A probe using `document.title` fails (TS2584). A probe importing `svelte/store` or
`../data/select` **passes**: tsc pulls the imported file in, so this guard is only for host globals; imports stay
with ESLint and the graph test. The same config for `data/` is not useful (`bundled.ts` legitimately uses `fetch`,
`import.meta.env`).

**E8. Branded type** (`brand/`): `type PageRef = Page & { readonly [brand]: true }` with
`declare const brand: unique symbol` in `select.ts`; `const bad: PageRef = { kind: 'fav' }` fails with TS2322 in
another module, `pageOf('copper')` passes. `{ kind: 'fav' } as PageRef` compiles, and is caught by
`no-restricted-syntax` selector `TSAsExpression > TSTypeReference.typeAnnotation[typeName.name=/^(PageRef|SelectionRef)$/]`
outside `select.ts`.

**E9. Graph test prototype: `node graph.mjs`** (0.9 s, 64 files, every file classified). Cross-layer edge set:

```
app -> components | i18n | lib | links | paraglide | routes | share | state | svelte
components -> core | data | i18n | lib | paraglide | state | svelte
data -> core            i18n -> core | data | paraglide       lib -> core
links -> data | share | state                                  main -> app | lib | svelte
routes -> components | core | data | i18n | lib | paraglide | share | state | svelte
share -> core           state -> core | data | lib | paraglide | svelte
```

`state -> paraglide` (F14) and `components/routes -> core` (F8 and the policy gap) are visible as edges; removing
them shows up as a snapshot diff, and a new one (e.g. `data -> state`) fails the test.

## 4. Recommended stack

Principle: each invariant gets one primary guard that fails `npm run verify` (and so CI, which gates the deploy),
plus a test that proves the guard still fires. Docs explain; they never guard alone.

| Invariant (app-architecture §) | Primary guard | Second net | Guard's own test |
| --- | --- | --- | --- |
| Layer matrix: core pure (rule 4), data/state without `m.*` (inv. 10), nothing imports components/routes except App | `arch/layers` (local rule, path-resolved, sees `import`, `export from`, `import()`) | `tests/unit/tooling/architecture.test.ts` edge snapshot + "every file has a layer" | `arch-policy.test.ts` bad/good snippets per layer |
| No host globals in core | `tsconfig.core.json` in `npm run check` | – | the check itself; a test that the include list is `src/lib/core/**` |
| Inv. 1: components render views | `@typescript-eslint/no-restricted-imports` `importNames: [goalsOf, graphOf, producerOfGoal, chainView, chainTo, buildGraph, solve, computeTarget]` for `src/lib/components/**`, `src/routes/**`; `arch/layers` type-only core | graph snapshot | snippet, including the `as` alias |
| Inv. 2: one address writer | `arch/one-address-writer` everywhere except `App.svelte`, `router.svelte.ts` | – | snippets for `location.hash =`, `window.location.hash =`, `history.pushState`, `location.assign` |
| Inv. 6: page and selection decoded in `select.ts` | now `arch/decode-in-select`; after F6 a branded `PageRef`/`SelectionRef` + `arch/no-brand-cast` | tsc rejects literals | snippets; tsc probe in a `.test-d.ts` or the snippet test |
| Inv. 7: prefs in `ViewState` | `arch/no-pref-copy` in `.svelte` | – | snippet |
| Inv. 3, 4, 5, 8, 9, 11 (behaviour) | existing unit and flow tests named in the skill | – | they are tests |
| No escape hatches | `eslint-comments/no-restricted-disable` for `arch/*` and `@typescript-eslint/no-restricted-imports` in `src/**`; `reportUnusedDisableDirectives: 'error'` | graph test ignores comments anyway | snippet with `eslint-disable-next-line` |
| Known breaks only shrink | `eslint-suppressions.json` (committed), lint fails on unused suppressions | – | `suppressions.test.ts`: every entry is in a frozen map with an F-number, counts never above it |

Not recommended: Sheriff (needs barrels, does not read `.svelte`), project references (svelte-check cannot use
them), boundaries/import-x (a resolver and a second config dialect for what one local rule does), dependency-cruiser
as a required step (it duplicates `arch/layers` and the graph test; keep it as an optional one-off audit:
`npx depcruise src --output-type dot`).

### 4.1 `eslint.arch.js` (new, wired like `eslint.tests.js`)

```js
import path from 'node:path'
import comments from '@eslint-community/eslint-plugin-eslint-comments'

const ROOT = import.meta.dirname
const EXT = /\.(svelte\.ts|ts|js|svelte)$/
/** Every file under src/ belongs to exactly one layer; the first match wins. A new folder or root file in src/lib
 * must be added here (the architecture test fails on an unclassified file). */
export const LAYERS = [
  ['paraglide', 'src/lib/paraglide/'],
  ['core', 'src/lib/core/'],
  ['data', 'src/lib/data/'],
  ['links', 'src/lib/state/links.ts'],
  ['state', 'src/lib/state/'],
  ['i18n', 'src/lib/i18n/'],
  ['share', 'src/lib/share.ts'],
  ['components', 'src/lib/components/'],
  ['routes', 'src/routes/'],
  ['app', 'src/App.svelte'],
  ['main', 'src/main.ts'],
  // browser glue, listed one by one so a new root file has to be classified
  ...['prefs', 'github', 'platform', 'offscreen', 'wake-lock', 'theme', 'version', 'router.svelte'].map((f) => [
    'platform',
    `src/lib/${f}.ts`,
  ]),
]
/** Which layers a layer may import values from. */
export const ALLOWED = {
  core: ['core'],
  data: ['core', 'data'],
  share: ['core', 'share'],
  links: ['core', 'data', 'share', 'state', 'links'],
  state: ['core', 'data', 'share', 'state', 'platform', 'links'],
  i18n: ['core', 'data', 'paraglide', 'i18n', 'platform'],
  platform: ['core', 'platform', 'state'],
  components: ['data', 'state', 'i18n', 'paraglide', 'components', 'platform', 'share'],
  routes: ['data', 'state', 'i18n', 'paraglide', 'components', 'platform', 'share'],
  app: ['*'],
  main: ['*'],
}
/** Layers whose types (not values) a layer may also import. */
export const TYPE_ONLY = { components: ['core'], routes: ['core'], platform: ['core'] }
/** Bare packages a layer may not import. */
const BARE = { svelte: ['core', 'data', 'share', 'links'] }

export const layerOf = (abs) => {
  const rel = path.relative(ROOT, abs).split(path.sep).join('/').replace(EXT, '')
  return LAYERS.find(([, p]) => (p.endsWith('/') ? rel.startsWith(p) : rel === p.replace(EXT, '')))?.[0]
}

const layers = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      layer: "{{from}} may not import {{to}} ('{{spec}}'): see .claude/skills/app-architecture/SKILL.md",
      bare: "{{from}} may not import '{{spec}}' (AGENTS.md rule 4)",
    },
  },
  create(context) {
    const from = layerOf(context.filename)
    if (!from) return {}
    const check = (node, spec, typeOnly) => {
      if (typeof spec !== 'string') return
      if (!spec.startsWith('.')) {
        const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]
        if (BARE[pkg]?.includes(from)) context.report({ node, messageId: 'bare', data: { from, spec } })
        return
      }
      const to = layerOf(path.resolve(path.dirname(context.filename), spec))
      const ok = ALLOWED[from]
      if (!to || ok.includes('*') || ok.includes(to)) return
      if (typeOnly && TYPE_ONLY[from]?.includes(to)) return
      context.report({ node, messageId: 'layer', data: { from, to, spec } })
    }
    const allTypes = (n) => n.importKind === 'type' || (n.specifiers.length > 0 && n.specifiers.every((s) => s.importKind === 'type'))
    return {
      ImportDeclaration: (n) => check(n, n.source.value, allTypes(n)),
      ExportNamedDeclaration: (n) => n.source && check(n, n.source.value, n.exportKind === 'type'),
      ExportAllDeclaration: (n) => check(n, n.source.value, n.exportKind === 'type'),
      ImportExpression: (n) => n.source.type === 'Literal' && check(n, n.source.value, false),
    }
  },
}

/** One rule per invariant: its own id, files and ignores (no-restricted-syntax options replace, never merge). */
const selectorRule = (entries) => ({
  meta: { type: 'problem', schema: [] },
  create: (context) =>
    Object.fromEntries(entries.map(({ selector, message }) => [selector, (node) => context.report({ node, message })])),
})
const ADDRESS = 'Only App.svelte writes the address: change AppState (app-architecture invariant 2).'
const DECODE = 'Decode the page and the selection in data/select.ts (app-architecture invariant 6).'
const arch = {
  rules: {
    layers,
    'one-address-writer': selectorRule([
      { selector: "AssignmentExpression > MemberExpression.left[property.name='hash']:matches([object.name='location'], [object.property.name='location'])", message: ADDRESS },
      { selector: "CallExpression[callee.property.name=/^(pushState|replaceState)$/]", message: ADDRESS },
      { selector: "CallExpression[callee.object.name='location'][callee.property.name=/^(assign|replace)$/]", message: ADDRESS },
    ]),
    'decode-in-select': selectorRule([
      { selector: "BinaryExpression[operator=/^[!=]==?$/] > MemberExpression[property.name='group'][object.property.name='ui']", message: DECODE },
      { selector: "CallExpression[callee.property.name='startsWith'] > Literal.arguments[value=/^(recipe|family):$/]", message: DECODE },
    ]),
    'no-pref-copy': selectorRule([
      { selector: "CallExpression[callee.name='$state'] > CallExpression.arguments[callee.property.name='get']", message: 'A shown preference is a ViewState setting (app-architecture invariant 7).' },
    ]),
  },
}
const DOMAIN = ['goalsOf', 'graphOf', 'producerOfGoal', 'chainView', 'chainTo', 'buildGraph', 'solve', 'computeTarget']

export default [
  {
    files: ['src/**/*.{ts,svelte}'],
    ignores: ['src/lib/paraglide/**'],
    plugins: { arch, '@eslint-community/eslint-comments': comments },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'arch/layers': 'error',
      'arch/one-address-writer': 'error',
      'arch/decode-in-select': 'error',
      '@eslint-community/eslint-comments/no-restricted-disable': ['error', 'arch/*', '@typescript-eslint/no-restricted-imports'],
    },
  },
  { files: ['src/App.svelte', 'src/lib/router.svelte.ts'], rules: { 'arch/one-address-writer': 'off' } },
  { files: ['src/lib/data/select.ts', 'src/lib/state/links.ts'], rules: { 'arch/decode-in-select': 'off' } },
  {
    files: ['src/lib/components/**/*.svelte', 'src/routes/**/*.svelte'],
    rules: {
      'arch/no-pref-copy': 'error',
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: [{
        regex: '/(core|data)/(chain|chain-view|select|solver|target)$',
        importNames: DOMAIN,
        message: 'Components render views that data/ computes (app-architecture invariant 1).',
      }] }],
    },
  },
]
```

`eslint.config.js`: `import arch from './eslint.arch.js'` and `...arch` before `...tests`. One devDependency:
`@eslint-community/eslint-plugin-eslint-comments` (peer `eslint ^10`). After F6 lands, add `arch/no-brand-cast`
(`TSAsExpression > TSTypeReference.typeAnnotation[typeName.name=/^(PageRef|SelectionRef)$/]`, off for `select.ts`).

### 4.2 Ratchet for the known breaks

```sh
npx eslint src --suppress-rule arch/layers --suppress-rule arch/decode-in-select \
  --suppress-rule arch/no-pref-copy --suppress-rule arch/one-address-writer \
  --suppress-rule @typescript-eslint/no-restricted-imports
```

Commit `eslint-suppressions.json`. Each migration task that fixes a break runs `npx eslint src --prune-suppressions`
and commits the smaller file (lint fails until it does). Against re-baselining with `--suppress-all`:
`tests/unit/tooling/suppressions.test.ts` reads the file and checks it against a frozen map in the test, each entry
commented with its F-number; an entry may be missing or lower, never new or higher. Raising it means editing a test
with an F-number in the diff, which a reviewer sees.

### 4.3 `tsconfig.core.json`

```json
{
  "compilerOptions": {
    "target": "es2023", "lib": ["ES2023"], "types": [], "module": "esnext", "moduleResolution": "bundler",
    "strict": true, "noEmit": true, "noUncheckedIndexedAccess": true, "skipLibCheck": true, "verbatimModuleSyntax": true
  },
  "include": ["src/lib/core/**/*.ts"]
}
```

plus `src/lib/core/env.d.ts` declaring only `class TextEncoder { encode(input?: string): Uint8Array }`, and
`&& tsc -p tsconfig.core.json` appended to `npm run check`.

### 4.4 Tests that keep the guards alive

- `tests/unit/tooling/arch-policy.test.ts`: the `test-policy.test.ts` pattern (one shared `new ESLint()`, a
  `beforeAll` warm-up `lintText`, `test.each` of `[filePath, code, ruleId]` that must fire and `[filePath, code]`
  that must stay clean). The 20 cases of E2 and the 3 of E3 are the starting table. `.svelte` cases use
  `src/lib/components/Icon.svelte` as `filePath` (an existing file, for the project service). Warm run: about 1 s
  for all cases, inside the 2 s cap after the warm-up.
- `tests/unit/tooling/architecture.test.ts`: the graph of E9 (`ts.preProcessFile` on `.ts` and on
  `svelte/compiler` `parse(...).instance/module` script text), importing `LAYERS`, `ALLOWED`, `TYPE_ONLY` and
  `layerOf` from `eslint.arch.js` so the test and the lint share one table. Three assertions: every file under
  `src/` (except `paraglide/`) has a layer; every layer named in `LAYERS` has an `ALLOWED` row; the set of
  cross-layer edges equals an inline snapshot. It does not read comments, so no `eslint-disable` hides an edge,
  and a new edge between layers is a reviewed snapshot change.
- `tests/unit/tooling/suppressions.test.ts` (4.2).
- These go under `tests/unit/tooling/`, which `tests/README.md` already uses for "pinned versions and test rules
  agree"; the `writing-tests` skill applies.

### 4.5 Docs and agent-facing guards (explain, do not guarantee)

- Replace each "Check: grep …" in the app-architecture skill with the rule id that now enforces it
  (`arch/one-address-writer`, …) and the test file; a grep only works when someone runs it, the rule runs in
  `verify` and CI.
- AGENTS.md rule 11 gets one sentence: "Layer rules are lint rules (`eslint.arch.js`); a new folder in `src/lib`
  needs a row in `LAYERS`; `eslint-suppressions.json` only shrinks; never disable an `arch/*` rule." The module map
  names `eslint.arch.js`.
- What docs cannot guarantee: that an agent loads the skill, that a reviewer reads the snapshot diff, or anything on
  a direct push to `main` (CI blocks the deploy, not the push). The only hard stop is CI being red; requiring the
  `build` check in branch protection for `main` would also stop the push, which is the owner's call.

### Known limits of the stack

- Selector rules see names, not types: `const { group } = appState.ui; group === 'fav'` passes
  `arch/decode-in-select`. The durable fix is F6's branded `PageRef` (tsc + cast ban); the selector rule is the
  bridge until then.
- `no-restricted-imports` sees imports, not calls: a data-layer helper that wraps `goalsOf` and is then called from
  a component passes. That is intended (a data function is the allowed route), but review must check that the
  wrapper returns a view, not a raw goal list.
- Template expressions in `.svelte` markup are not covered by `<script>`-level selectors for the domain calls; the
  import ban closes it, since a template can only call what the script imported.
