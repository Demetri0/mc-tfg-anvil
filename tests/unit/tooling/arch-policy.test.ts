import { ESLint } from 'eslint'

// The architecture lint rules of eslint.arch.js, tested through the repository's real config (spec
// 2026-12-29-target-architecture 4.1): each guard has a snippet it rejects and one it permits, and every evasion
// the spec review found is a rejected snippet. A weakened rule fails here.
//
// .svelte and .svelte.ts snippets are linted under the name of an existing file: the type-aware parser's project
// service rejects unknown ones. Plain .ts and .js names may be new files.

const eslint = new ESLint()

// Loading the repository's ESLint config and its plugins takes about two seconds: setup, not the first case's
// work (as in test-policy.test.ts).
beforeAll(async () => {
  await eslint.lintText('<script lang="ts"></script>\n', { filePath: C })
})

const C = 'src/lib/components/Icon.svelte'
const ROUTE = 'src/routes/Welcome.svelte'
const APP = 'src/App.svelte'
const sv = (code: string, markup = '') => `<script lang="ts">\n${code}\n</script>\n${markup}\n`
const STORES = `import { useStores } from '../state/stores.svelte'\n`
const EL = `const el = {} as HTMLElement\n`

const guarded = (id: string | null) =>
  id === null ||
  id.startsWith('arch/') ||
  id.startsWith('@eslint-community/eslint-comments/') ||
  id === '@typescript-eslint/triple-slash-reference'
/** the guard rules a snippet trips, with "unused-directive" for an unused disable comment */
async function guardsOf(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  const fatal = result!.messages.filter((m) => m.fatal).map((m) => m.message)
  expect(fatal, code).toEqual([])
  return [
    ...new Set(result!.messages.filter((m) => guarded(m.ruleId)).map((m) => m.ruleId ?? 'unused-directive')),
  ].sort()
}

test.each([
  // G1 the layer table, G8 prefs only through ViewState, G10 no UI text below i18n
  [
    'a component imports a core value',
    C,
    sv(`import { parseRule } from '../core/rules'\nparseRule`),
    ['arch/layers'],
  ],
  [
    'a component mixes a value into a type import',
    C,
    sv(`import { type Rule, parseRule } from '../core/rules'\nlet r: Rule | null = parseRule('x')\nr`),
    ['arch/layers'],
  ],
  ['a component imports a pref', C, sv(`import { metalsMain } from '../prefs'\nmetalsMain`), ['arch/layers']],
  [
    'a component imports recent goals',
    C,
    sv(`import { recentGoals } from '../prefs'\nrecentGoals`),
    ['arch/layers'],
  ],
  ['a component imports setTheme', C, sv(`import { setTheme } from '../theme'\nsetTheme`), ['arch/layers']],
  ['a path alias', C, sv(`import { x } from '$lib/core/solver'\nx`), ['arch/layers']],
  [
    'a .js component file',
    'src/lib/components/x.js',
    `import { parseRule } from '../core/rules'\nexport const x = parseRule`,
    ['arch/layers'],
  ],
  [
    'a component re-exports core',
    'src/lib/components/x.js',
    `export * from '../core/rules'`,
    ['arch/layers'],
  ],
  ['a file in no layer', 'src/lib/newthing.ts', `export const x = 1`, ['arch/layers']],
  [
    'core imports svelte',
    'src/lib/core/probe.ts',
    `import { writable } from 'svelte/store'\nexport const w = writable`,
    ['arch/layers'],
  ],
  [
    'core re-exports UI text',
    'src/lib/core/probe.ts',
    `export { m } from '../paraglide/messages.js'`,
    ['arch/layers'],
  ],
  [
    'core imports data',
    'src/lib/core/probe.ts',
    `import { goalsOf } from '../data/select'\nexport const g = goalsOf`,
    ['arch/layers'],
  ],
  [
    'data imports UI text',
    'src/lib/data/probe.ts',
    `import { m } from '../paraglide/messages.js'\nexport const x = m`,
    ['arch/layers'],
  ],
  [
    'data imports state lazily',
    'src/lib/data/probe.ts',
    `export const load = () => import('../state/storage')`,
    ['arch/layers'],
  ],
  [
    'state imports zod',
    'src/lib/state/probe.ts',
    `import { z } from 'zod'\nexport const s = z`,
    ['arch/layers'],
  ],
  [
    'state imports UI text',
    'src/lib/state/probe.ts',
    `import { m } from '../paraglide/messages.js'\nexport const x = m`,
    ['arch/layers'],
  ],
  [
    'i18n imports a state value',
    'src/lib/i18n/probe.ts',
    `import * as s from '../state/storage'\nexport const x = s`,
    ['arch/layers'],
  ],
  [
    'platform imports a state value',
    'src/lib/github.ts',
    `import { useStores } from './state/stores.svelte'\nexport const x = useStores`,
    ['arch/layers'],
  ],

  // G3 one address writer
  ['a hash write', C, sv(`location.hash = '#/x'`), ['arch/one-address-writer']],
  ['a window.location.href write', C, sv(`window.location.href = '#/r/x'`), ['arch/one-address-writer']],
  ['a location write', C, sv(`window.location = '#/x' as never`), ['arch/one-address-writer']],
  [
    'an aliased pushState',
    C,
    sv(`const h = history\nh.pushState(null, '', '#/x')`),
    ['arch/one-address-writer'],
  ],
  [
    'a replaceState',
    'src/lib/state/probe.ts',
    `history.replaceState(null, '', '#/x')`,
    ['arch/one-address-writer'],
  ],
  ['a location.assign', C, sv(`window.location.assign('#/x')`), ['arch/one-address-writer']],
  [
    'a markup link into the calculator',
    C,
    sv(``, `<a href="#/r/tfc:anvil/x">x</a>`),
    ['arch/one-address-writer'],
  ],

  // G3b App-only DOM, components read state from the stores
  ['a tab title write', C, sv(`document.title = 'x'`), ['arch/app-only-dom']],
  ['a tab title write through window', C, sv(`window.document.title = 'x'`), ['arch/app-only-dom']],
  [
    'a page language write',
    'src/lib/i18n/probe.ts',
    `document.documentElement.lang = 'ru'`,
    ['arch/app-only-dom'],
  ],
  ['an inert attribute', C, sv(`${EL}el.setAttribute('inert', '')`), ['arch/app-only-dom']],
  ['a toggled inert attribute', C, sv(`${EL}el.toggleAttribute('inert')`), ['arch/app-only-dom']],
  ['a document query', C, sv(`document.querySelector('[aria-modal]')`), ['arch/no-document-query']],
  ['raw localStorage', C, sv(`localStorage.getItem('x')`), ['arch/no-document-query']],
  ['raw sessionStorage', ROUTE, sv(`window.sessionStorage.clear()`), ['arch/no-document-query']],

  // G4 the stored place is decoded only in select.ts and read only through Nav
  [
    'a page compare',
    C,
    sv(`${STORES}const appState = useStores().appState\nappState.ui.group === 'fav'`),
    ['arch/decode-in-select', 'arch/no-raw-ui'],
  ],
  [
    'a page compare in markup',
    C,
    sv(`${STORES}const appState = useStores().appState`, `{#if appState.ui.group !== 'fav'}x{/if}`),
    ['arch/decode-in-select', 'arch/no-raw-ui'],
  ],
  [
    'a selection prefix test',
    'src/lib/data/probe.ts',
    `export const f = (sel: string) => sel.startsWith('recipe:')`,
    ['arch/decode-in-select'],
  ],
  [
    'a template-literal selection',
    'src/lib/data/probe.ts',
    'export const f = (id: string) => `family:${id}`',
    ['arch/decode-in-select'],
  ],
  ['a raw ui read', C, sv(`const s = { ui: 1 }\ns.ui`), ['arch/no-raw-ui']],
  ['a computed raw ui read', C, sv(`const s = { ui: 1 }\ns['ui']`), ['arch/no-raw-ui']],
  ['a destructured raw ui', ROUTE, sv(`const { ui } = { ui: 1 }\nui`), ['arch/no-raw-ui']],
  ['a raw ui read in App', APP, sv(`const s = { ui: 1 }\ns.ui`), ['arch/no-raw-ui']],
  [
    'a raw ui read in another state file',
    'src/lib/state/probe.ts',
    `export const f = (s: { ui: number }) => s.ui`,
    ['arch/no-raw-ui'],
  ],

  // G5 one writer per state method
  [
    'setUi from links.ts',
    'src/lib/state/links.ts',
    `export const f = (a: { setUi(x: object): void }) => a.setUi({})`,
    ['arch/state-writers'],
  ],
  ['setUi from a component', C, sv(`const a = { setUi(_: object) {} }\na.setUi({})`), ['arch/state-writers']],
  ['a computed setUi', C, sv(`const a = { setUi(_: object) {} }\na['setUi']({})`), ['arch/state-writers']],
  [
    'setChain anywhere',
    'src/lib/state/links.ts',
    `export const f = (a: { setChain(x: object): void }) => a.setChain({})`,
    ['arch/state-writers'],
  ],
  [
    'setSourceId outside dataset state',
    'src/lib/state/links.ts',
    `export const f = (a: { setSourceId(x: string): void }) => a.setSourceId('x')`,
    ['arch/state-writers'],
  ],
  ['commit from a component', C, sv(`const n = { commit() {} }\nn.commit()`), ['arch/state-writers']],
  [
    'showUnavailable from the wrong state file',
    'src/lib/state/app-state.svelte.ts',
    `export const f = (n: { showUnavailable(x: string): void }) => n.showUnavailable('x')`,
    ['arch/state-writers'],
  ],
  [
    'an unavailable write',
    'src/lib/state/links.ts',
    `export const f = (a: { unavailable: string | null }) => { a.unavailable = null }`,
    ['arch/state-writers'],
  ],

  // G8b components do not read the dataset
  ['the store dataset', C, sv(`${STORES}useStores().datasetState.dataset`), ['arch/no-dataset-read']],
  [
    'the store dataset read by a computed key',
    C,
    sv(`${STORES}useStores().datasetState['dataset']`),
    ['arch/no-dataset-read'],
  ],
  [
    'an aliased store dataset',
    C,
    sv(`${STORES}const { datasetState: ds } = useStores()\nds.dataset`),
    ['arch/no-dataset-read'],
  ],
  [
    'a dataset scan in a component',
    C,
    sv(`let { dataset } = $props()\ndataset.metals.find(() => true)`),
    ['arch/no-dataset-scan'],
  ],
  [
    'a dataset scan in a route',
    ROUTE,
    sv(`let { dataset } = $props()\ndataset.metals`),
    ['arch/no-dataset-scan'],
  ],

  // G10 UI text is never a game name; G11 one tokeniser
  [
    'UI text as a game name',
    ROUTE,
    sv(`import { m } from '../lib/paraglide/messages.js'\nconst n = { en: m.app_title() }\nn`),
    ['arch/no-ui-as-game-name'],
  ],
  [
    'a regex split in data',
    'src/lib/data/probe.ts',
    `export const f = (s: string) => s.split(/\\s+/)`,
    ['arch/one-tokeniser'],
  ],
  [
    'a whitespace split in data',
    'src/lib/data/probe.ts',
    `export const f = (s: string) => s.split(' ')`,
    ['arch/one-tokeniser'],
  ],
  ['a regex match in a component', C, sv(`const s = 'a b'\ns.match(/a/)`), ['arch/one-tokeniser']],

  // G13 no escape hatches
  [
    'inline config',
    C,
    sv(`/* eslint arch/layers: "off" */\nimport { parseRule } from '../core/rules'\nparseRule`),
    ['@eslint-community/eslint-comments/no-use'],
  ],
  [
    'a disable block',
    'src/lib/data/probe.ts',
    `/* eslint-disable */\nexport const f = (s: string) => s.split(/x/)`,
    ['@eslint-community/eslint-comments/no-restricted-disable', '@eslint-community/eslint-comments/no-use'],
  ],
  [
    'a global comment',
    'src/lib/data/probe.ts',
    `/* global foo */\nexport const x = 1`,
    ['@eslint-community/eslint-comments/no-use'],
  ],
  [
    'a next-line disable of an arch rule in .ts',
    'src/lib/data/probe.ts',
    `// eslint-disable-next-line arch/one-tokeniser\nexport const f = (s: string) => s.split(/x/)`,
    ['@eslint-community/eslint-comments/no-restricted-disable'],
  ],
  [
    'a next-line disable of an arch rule in .svelte',
    C,
    sv(`// eslint-disable-next-line arch/layers\nimport { parseRule } from '../core/rules'\nparseRule`),
    ['@eslint-community/eslint-comments/no-restricted-disable'],
  ],
  [
    'an unused disable',
    'src/lib/data/probe.ts',
    `// eslint-disable-next-line no-console\nexport const x = 1`,
    ['unused-directive'],
  ],
  // Fix round: the escapes the Phase 0 review found
  [
    'a markup next-line disable',
    C,
    sv(``, `<!-- eslint-disable-next-line arch/one-address-writer -->\n<a href="#/r/x">x</a>`),
    ['arch/one-address-writer'],
  ],
  [
    'a markup block disable',
    C,
    sv(
      `${STORES}const appState = useStores().appState`,
      `<!-- eslint-disable -->\n{#if appState.ui.group === 'fav'}x{/if}`,
    ),
    ['arch/decode-in-select', 'arch/no-raw-ui'],
  ],
  [
    'state re-exports a core value',
    'src/lib/state/probe.ts',
    `export { solve } from '../core/solver'`,
    ['arch/layers'],
  ],
  ['platform re-exports all of core', 'src/lib/github.ts', `export * from './core/rules'`, ['arch/layers']],
  [
    'i18n exports an imported core value',
    'src/lib/i18n/probe.ts',
    `import { parseRule } from '../core/rules'\nexport { parseRule }`,
    ['arch/layers'],
  ],
  [
    'state exports a renamed core import',
    'src/lib/state/probe.ts',
    `import { parseRule as p } from '../core/rules'\nexport { p as parseRule }`,
    ['arch/layers'],
  ],
  [
    'a DOM lib reference in core',
    'src/lib/core/probe.ts',
    `/// <reference lib="dom" />\nexport const t = 1`,
    ['@typescript-eslint/triple-slash-reference'],
  ],
  [
    'a Node types reference in core',
    'src/lib/core/probe.ts',
    `/// <reference types="node" />\nexport const t = 1`,
    ['@typescript-eslint/triple-slash-reference'],
  ],
  ['a template-literal import()', C, sv('void import(`../core/rules`)'), ['arch/layers']],
  ['import.meta.glob', C, sv(`import.meta.glob('../core/*.ts', { eager: true })`), ['arch/layers']],
  ['a removed inert attribute', C, sv(`${EL}el.removeAttribute('inert')`), ['arch/app-only-dom']],
  [
    'a view imports UI text',
    'src/lib/data/view/probe.ts',
    `import { m } from '../../paraglide/messages.js'\nexport const x = m`,
    ['arch/layers'],
  ],
  [
    'prefs import UI text',
    'src/lib/prefs.ts',
    `import { m } from './paraglide/messages.js'\nexport const x = m`,
    ['arch/layers'],
  ],
  [
    'a default export of an imported core value',
    'src/lib/state/probe.ts',
    `import { solve } from '../core/solver'\nexport default solve`,
    ['arch/layers'],
  ],
  [
    'an import() of a computed specifier',
    C,
    sv(`const p = '../core/rules'\nvoid import(p)`),
    ['arch/layers'],
  ],
])('the architecture lint rejects %s', async (_name, filePath, code, ruleIds) => {
  expect(await guardsOf(filePath, code), code).toEqual(ruleIds)
})

test.each([
  [
    'a component imports core types',
    C,
    sv(`import type { Rule } from '../core/rules'\nlet r: Rule | undefined = undefined\nr`),
  ],
  [
    'a component imports only type specifiers',
    C,
    sv(`import { type Rule } from '../core/rules'\nlet r: Rule | undefined = undefined\nr`),
  ],
  [
    'a component imports a pref type',
    C,
    sv(`import type { RulerLook } from '../prefs'\nlet r: RulerLook | undefined = undefined\nr`),
  ],
  [
    'a component imports state and UI text',
    C,
    sv(`${STORES}import { m } from '../paraglide/messages.js'\nuseStores\nm`),
  ],
  [
    'a component calls a view',
    C,
    sv(`import { pickerView } from '../data/view/picker'\nlet { dataset } = $props()\npickerView(dataset)`),
  ],
  [
    'core imports core',
    'src/lib/core/probe.ts',
    `import { Xoroshiro } from './xoroshiro'\nexport const x = Xoroshiro`,
  ],
  ['data imports zod', 'src/lib/data/probe.ts', `import { z } from 'zod'\nexport const s = z`],
  [
    'i18n imports state types',
    'src/lib/i18n/probe.ts',
    `export type { Stores } from '../state/stores.svelte'`,
  ],
  [
    'platform imports state types',
    'src/lib/github.ts',
    `import type { Stores } from './state/stores.svelte'\nexport type S = Stores`,
  ],
  ['App writes the address', APP, sv(`history.pushState(null, '', '#/x')`)],
  ['the router writes the address', 'src/lib/state/router.svelte.ts', `location.hash = '#/welcome'`],
  ['a markup link home', C, sv(``, `<a href="#/">x</a>`)],
  ['a markup link to welcome', C, sv(``, `<a href="#/welcome">x</a>`)],
  ['App sets the tab title and inert', APP, sv(`${EL}document.title = 'x'\nel.setAttribute('inert', '')`)],
  ['another attribute', C, sv(`${EL}el.setAttribute('aria-hidden', 'true')`)],
  ['the theme dataset', C, sv(`document.documentElement.dataset.theme`)],
  ['storage in state', 'src/lib/state/probe.ts', `export const x = localStorage.getItem('x')`],
  ['a recipe group compare', C, sv(`const r = { group: 'x' }\nr.group === 'tool'`)],
  [
    'select.ts decodes',
    'src/lib/data/select.ts',
    `export const f = (sel: string) => sel.startsWith('recipe:') ? \`family:\${sel}\` : sel`,
  ],
  ['links.ts reads ui', 'src/lib/state/links.ts', `export const f = (s: { ui: number }) => s.ui`],
  ['storage.ts reads ui', 'src/lib/state/storage.ts', `export const f = (s: { ui: number }) => s.ui`],
  [
    'dataset state sets the source',
    'src/lib/state/dataset.svelte.ts',
    `export const f = (a: { setSourceId(x: string): void }) => a.setSourceId('x')`,
  ],
  [
    'links.ts commits and shows unavailable',
    'src/lib/state/links.ts',
    `export const f = (n: { commit(): void; showUnavailable(x: string): void }) => { n.commit(); n.showUnavailable('x') }`,
  ],
  ['a game name', ROUTE, sv(`const name = { en: 'x' }\nconst n = { en: name.en }\nn`)],
  ['a plain split in data', 'src/lib/data/probe.ts', `export const f = (s: string) => s.split(',')`],
  ['core tokenises', 'src/lib/core/probe.ts', `export const f = (s: string) => s.split(/\\s+/)`],
  [
    'the one allowed disable (SideDrawer.svelte)',
    C,
    sv(
      `let root: HTMLElement | undefined = $state()\nexport function f() {\n  // eslint-disable-next-line svelte/no-dom-manipulating\n  root?.remove()\n}`,
      `<div bind:this={root}></div>`,
    ),
  ],
  ['a view re-exports data', 'src/lib/data/view/probe.ts', `export { nameIn } from '../schema'`],
  ['data re-exports data', 'src/lib/data/probe.ts', `export { goalsOf } from './select'`],
  ['state re-exports core types', 'src/lib/state/probe.ts', `export type { Rule } from '../core/rules'`],
  [
    'state exports its own import of state',
    'src/lib/state/probe.ts',
    `import { useStores } from './stores.svelte'\nexport { useStores }`,
  ],
  [
    'state default-exports its own import',
    'src/lib/state/probe.ts',
    `import { useStores } from './stores.svelte'\nexport default useStores`,
  ],
])('the architecture lint permits %s', async (_name, filePath, code) => {
  expect(await guardsOf(filePath, code), code).toEqual([])
})

// Regression: the release-1 review found these spellings passed their architecture guard.
// Each row pins both the forbidden spelling and the corresponding permitted use.
test.each([
  [
    'an import outside src',
    'arch/layers',
    C,
    sv("import { x } from '../../../tools/x'\nx"),
    sv("import { nameIn } from '../data/view/names'\nnameIn"),
  ],
  [
    'a head title',
    'arch/app-only-dom',
    C,
    sv('', '<svelte:head><title>x</title></svelte:head>'),
    sv('', '<svelte:head><meta name="description" content="x" /></svelte:head>'),
  ],
  [
    'markup inert',
    'arch/app-only-dom',
    C,
    sv('', '<div inert={true}></div>'),
    sv('', '<div hidden={true}></div>'),
  ],
  [
    'a lang attribute write',
    'arch/app-only-dom',
    C,
    sv("document.documentElement.setAttribute('lang', 'ru')"),
    sv("document.documentElement.setAttribute('dir', 'ltr')"),
  ],
  [
    'a computed title write',
    'arch/app-only-dom',
    C,
    sv("document['title'] = 'x'"),
    sv("const x = document['title']\nx"),
  ],
  ...['call', 'apply', 'bind'].map((method) => [
    `a writer through ${method}`,
    'arch/state-writers',
    C,
    sv(`const a = { setUi() {} }; a.setUi.${method}(a)`),
    sv(`const a = { read() {} }; a.read.${method}(a)`),
  ]),
  [
    'a selection regex',
    'arch/decode-in-select',
    'src/lib/data/probe.ts',
    'export const f = (s: string) => /^recipe:/.test(s)',
    'export const f = (s: string) => /^item:/.test(s)',
  ],
  [
    'a family selection regex',
    'arch/decode-in-select',
    'src/lib/data/probe.ts',
    'export const f = (s: string) => /^family:/.test(s)',
    'export const f = (s: string) => /family:/.test(s)',
  ],
  [
    'an element id query',
    'arch/no-document-query',
    C,
    sv("document.getElementById('x')"),
    sv("const el = { getElementById(_: string) {} }; el.getElementById('x')"),
  ],
  [
    'a destructured dataset',
    'arch/no-dataset-scan',
    C,
    sv('let { dataset } = $props(); const { metals } = dataset; metals'),
    sv('const view = { metals: [] }; const { metals } = view; metals'),
  ],
  [
    'regex matchAll',
    'arch/one-tokeniser',
    'src/lib/data/probe.ts',
    'export const f = (s: string) => s.matchAll(/x/g)',
    "export const f = (s: string) => s.matchAll('x')",
  ],
  ...['en', 'ru'].map((locale) => [
    `a computed ${locale} game name`,
    'arch/no-ui-as-game-name',
    ROUTE,
    sv(`import { m } from '../lib/paraglide/messages.js'; const n = { ['${locale}']: m.app_title() }; n`),
    sv(`const n = { ['${locale}']: 'game name' }; n`),
  ]),
])('the release-1 guard rejects %s and permits its counterpart', async (_name, rule, file, bad, good) => {
  expect(await guardsOf(file!, bad!), bad).toEqual([rule])
  expect(await guardsOf(file!, good!), good).toEqual([])
})

// Regression: a component could create a private modal counter that App never reads.
test('only Stores creates the modal counter', async () => {
  const code = "import { createModalState } from './modal.svelte'\ncreateModalState()"
  expect(await guardsOf('src/lib/state/nav.svelte.ts', code)).toEqual(['arch/modal-owner'])
  expect(await guardsOf('src/lib/state/stores.svelte.ts', code)).toEqual([])
})
