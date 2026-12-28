// eslint.arch.js: the layer table and the architecture rules (docs/superpowers/specs/2026-12-29-target-architecture.md).
import fs from 'node:fs'
import path from 'node:path'
import comments from '@eslint-community/eslint-plugin-eslint-comments'

const ROOT = import.meta.dirname
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
/** Bare specifiers must name a package of package.json (no path aliases such as $lib/…). */
export const PACKAGES = new Set([
  ...Object.keys(PKG.dependencies ?? {}),
  ...Object.keys(PKG.devDependencies ?? {}),
])
const EXT = /\.(svelte\.ts|svelte\.js|ts|js|svelte)$/

/** Every file under src/ belongs to exactly one layer; the first match wins. */
export const LAYERS = [
  ['paraglide', 'src/lib/paraglide/'],
  ['core', 'src/lib/core/'],
  ['view', 'src/lib/data/view/'],
  ['data', 'src/lib/data/'],
  ['state', 'src/lib/state/'],
  ['i18n', 'src/lib/i18n/'],
  ['share', 'src/lib/share.ts'],
  ['components', 'src/lib/components/'],
  ['routes', 'src/routes/'],
  ['app', 'src/App.svelte'],
  ['main', 'src/main.ts'],
  ['prefs', 'src/lib/prefs.ts'],
  ['prefs', 'src/lib/theme.ts'],
  // browser glue, one by one so a new root file has to be classified
  ...['github', 'platform', 'offscreen', 'wake-lock', 'version'].map((f) => ['platform', `src/lib/${f}.ts`]),
]
/** Layers a layer may import values (and types) from. */
export const ALLOWED = {
  core: ['core'],
  data: ['core', 'data'],
  view: ['core', 'data', 'view'],
  share: ['core', 'share'],
  state: ['core', 'data', 'share', 'state', 'platform', 'prefs'],
  i18n: ['core', 'view', 'paraglide', 'i18n'],
  platform: ['core', 'platform'],
  prefs: ['core', 'prefs'],
  components: ['view', 'state', 'i18n', 'paraglide', 'components', 'platform'],
  routes: ['view', 'state', 'i18n', 'paraglide', 'components', 'platform'],
  app: ['view', 'state', 'share', 'i18n', 'paraglide', 'components', 'routes', 'platform'],
  main: ['app', 'platform', 'prefs'],
}
/** Layers a layer may import types only from. */
export const TYPE_ONLY = {
  components: ['core', 'data', 'prefs'],
  routes: ['core', 'data', 'prefs'],
  app: ['core', 'data', 'prefs'],
  i18n: ['data', 'state'],
  platform: ['state'],
}
/**
 * Layers a layer may re-export values of (`export … from`, or `export { x }` of an import), besides its own. Only
 * data/view is a facade, and its export list is snapshot-tested; elsewhere a re-export would hand a component a
 * value of a layer it may not import.
 */
export const REEXPORT = { view: ['core', 'data'] }
/** Packages a layer may not import (any subpath). */
const BARE = {
  svelte: ['core', 'data', 'view', 'share', 'prefs'],
  zod: ['core', 'view', 'share', 'state', 'i18n', 'platform', 'prefs', 'components', 'routes', 'app', 'main'],
}

export const relOf = (abs) => path.relative(ROOT, abs).split(path.sep).join('/')
export const layerOf = (abs) => {
  const rel = relOf(abs).replace(EXT, '')
  return LAYERS.find(([, p]) => (p.endsWith('/') ? rel.startsWith(p) : rel === p.replace(EXT, '')))?.[0]
}
export const pkgOf = (spec) =>
  spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]
/** An import is type-only when the declaration says so or every specifier does. */
export const isTypeOnly = (n) =>
  n.importKind === 'type' ||
  n.exportKind === 'type' ||
  (n.specifiers?.length > 0 && n.specifiers.every((s) => s.importKind === 'type' || s.exportKind === 'type'))

const layers = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      layer:
        "{{from}} may not import {{kind}} from {{to}} ('{{spec}}'): the table is in eslint.arch.js, the why in .claude/skills/app-architecture/SKILL.md",
      bare: "{{from}} may not import '{{spec}}' (AGENTS.md rule 4)",
      alias: "'{{spec}}' is neither relative nor a package of package.json: no path aliases",
      unclassified: '{{file}} is in no layer: add it to LAYERS in eslint.arch.js',
      reexport:
        "{{from}} may not re-export values of {{to}} ('{{spec}}'): only data/view passes other layers on (its snapshot is in architecture.test.ts)",
      outside: "'{{spec}}' resolves outside src/: keep application code in its layers",
      glob: 'import.meta.glob hides imports from the layer table: import each module by name',
      dynamic: 'import() needs a constant specifier, or the layer table cannot check it',
    },
  },
  create(context) {
    const from = layerOf(context.filename)
    if (!from) {
      if (relOf(context.filename).startsWith('src/'))
        return {
          Program: (node) =>
            context.report({ node, messageId: 'unclassified', data: { file: relOf(context.filename) } }),
        }
      return {}
    }
    const check = (node, spec, typeOnly, reexport = false) => {
      if (typeof spec !== 'string') return
      if (!spec.startsWith('.')) {
        const pkg = pkgOf(spec)
        if (!PACKAGES.has(pkg)) return context.report({ node, messageId: 'alias', data: { spec } })
        if (BARE[pkg]?.includes(from)) context.report({ node, messageId: 'bare', data: { from, spec } })
        return
      }
      const target = path.resolve(path.dirname(context.filename), spec)
      if (!relOf(target).startsWith('src/'))
        return context.report({ node, messageId: 'outside', data: { spec } })
      const to = layerOf(target)
      if (!to) return
      if (!ALLOWED[from].includes(to) && !(typeOnly && TYPE_ONLY[from]?.includes(to)))
        return context.report({
          node,
          messageId: 'layer',
          data: { from, to, spec, kind: typeOnly ? 'types' : 'values' },
        })
      if (reexport && !typeOnly && to !== from && !REEXPORT[from]?.includes(to))
        context.report({ node, messageId: 'reexport', data: { from, to, spec } })
    }
    /** `export { x }` or `export default x` of an imported binding re-exports that import */
    const exportOfImport = (node, name) => {
      let scope = context.sourceCode.getScope(node)
      let variable
      while (scope && !(variable = scope.set.get(name))) scope = scope.upper
      const def = variable?.defs[0]
      if (def?.type !== 'ImportBinding') return
      check(
        node,
        def.parent.source.value,
        def.parent.importKind === 'type' || def.node.importKind === 'type',
        true,
      )
    }
    const exportsOfImports = (n) => {
      for (const s of n.specifiers)
        if (s.exportKind !== 'type' && s.local.type === 'Identifier') exportOfImport(s, s.local.name)
    }
    /** a specifier written as a string or as a template without expressions */
    const literal = (node) =>
      node.type === 'Literal'
        ? node.value
        : node.type === 'TemplateLiteral' && node.expressions.length === 0
          ? node.quasis[0].value.cooked
          : undefined
    return {
      ImportDeclaration: (n) => check(n, n.source.value, isTypeOnly(n)),
      ExportNamedDeclaration: (n) =>
        n.source
          ? check(n, n.source.value, isTypeOnly(n), true)
          : n.exportKind !== 'type' && exportsOfImports(n),
      ExportAllDeclaration: (n) => check(n, n.source.value, n.exportKind === 'type', true),
      ImportExpression: (n) => {
        const spec = literal(n.source)
        if (typeof spec !== 'string') return context.report({ node: n, messageId: 'dynamic' })
        check(n, spec, false)
      },
      ExportDefaultDeclaration: (n) =>
        n.declaration.type === 'Identifier' && exportOfImport(n, n.declaration.name),
      "CallExpression[callee.object.type='MetaProperty'][callee.property.name=/^glob/]": (node) =>
        context.report({ node, messageId: 'glob' }),
    }
  },
}

/** One rule per invariant, each its own id (no-restricted-syntax options replace, never merge, across objects). */
const selectorRule = (message, selectors) => ({
  meta: { type: 'problem', schema: [] },
  create: (context) =>
    Object.fromEntries(selectors.map((s) => [s, (node) => context.report({ node, message })])),
})
const SKILL = '(.claude/skills/app-architecture/SKILL.md)'

/** Methods that change shared state, and the only files that may call them. */
export const WRITERS = {
  setUi: ['src/lib/state/nav.svelte.ts'],
  setChain: [], // removed in P5; listed so it cannot return
  setSourceId: ['src/lib/state/dataset.svelte.ts'],
  commit: ['src/lib/state/nav.svelte.ts', 'src/lib/state/links.ts'],
  showUnavailable: ['src/lib/state/links.ts'],
}
const stateWriters = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const rel = relOf(context.filename)
    const msg = (name) =>
      `${name} may only be called from ${WRITERS[name].join(', ') || 'nowhere (being removed)'} ${SKILL}`
    return {
      'CallExpression > MemberExpression.callee'(node) {
        const member =
          /^(call|apply|bind)$/.test(node.property.name ?? node.property.value) &&
          node.object.type === 'MemberExpression'
            ? node.object
            : node
        const name = member.property.name ?? member.property.value
        if (Object.hasOwn(WRITERS, name) && !WRITERS[name].includes(rel))
          context.report({ node, message: msg(name) })
      },
      "AssignmentExpression > MemberExpression.left[property.name='unavailable']"(node) {
        context.report({ node, message: `unavailable is set through nav.showUnavailable ${SKILL}` })
      },
    }
  },
}

const arch = {
  rules: {
    layers,
    'state-writers': stateWriters,
    'modal-owner': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        if (relOf(context.filename) === 'src/lib/state/stores.svelte.ts') return {}
        return {
          CallExpression(node) {
            const callee = node.callee
            let name = callee.name ?? callee.property?.name ?? callee.property?.value
            if (callee.type === 'Identifier') {
              let scope = context.sourceCode.getScope(node)
              let variable
              while (scope && !(variable = scope.set.get(callee.name))) scope = scope.upper
              const binding = variable?.defs[0]?.node
              if (binding?.type === 'ImportSpecifier') name = binding.imported.name
            }
            if (name === 'createModalState')
              context.report({
                node,
                message: `Only stores.svelte.ts creates the modal counter ${SKILL}`,
              })
          },
        }
      },
    },
    'one-address-writer': selectorRule(`Only App.svelte writes the address: open it through Nav ${SKILL}`, [
      "AssignmentExpression > MemberExpression.left[property.name=/^(hash|href|search|pathname)$/]:matches([object.name='location'], [object.property.name='location'])",
      "AssignmentExpression > Identifier.left[name='location']",
      "AssignmentExpression > MemberExpression.left[property.name='location']",
      'CallExpression[callee.property.name=/^(pushState|replaceState)$/]',
      "CallExpression[callee.property.name=/^(assign|replace)$/]:matches([callee.object.name='location'], [callee.object.property.name='location'])",
      // markup links into the calculator; "#/" (home) and "#/welcome" are not calculator state
      "SvelteAttribute[key.name='href'] > SvelteLiteral[value=/^#\\/(?!$|welcome$)/]",
    ]),
    'app-only-dom': selectorRule(`Only App.svelte sets the tab title, the page language and inert ${SKILL}`, [
      "SvelteElement[name.name='svelte:head'] SvelteElement[name.name='title']",
      "SvelteAttribute[key.name='inert']",
      "AssignmentExpression > MemberExpression.left[property.value='title'][object.name='document']",
      "CallExpression[callee.property.name='setAttribute'][callee.object.property.name='documentElement'] > Literal.arguments:first-child[value='lang']",
      "AssignmentExpression > MemberExpression.left[property.name='title'][object.name='document']",
      "AssignmentExpression > MemberExpression.left[property.name='title'][object.property.name='document']",
      "AssignmentExpression > MemberExpression.left[property.name='lang'][object.property.name='documentElement']",
      "CallExpression[callee.property.name=/^(setAttribute|toggleAttribute|removeAttribute)$/] > Literal.arguments:first-child[value='inert']",
    ]),
    'no-document-query': selectorRule(
      `Components read app state from the stores, not the DOM or storage ${SKILL}`,
      [
        "CallExpression[callee.object.name='document'][callee.property.name=/^(querySelector|querySelectorAll|getElementsByClassName|getElementById)$/]",
        'Identifier[name=/^(localStorage|sessionStorage)$/]',
      ],
    ),
    'decode-in-select': selectorRule(
      `Decode and encode the page and the selection in data/select.ts ${SKILL}`,
      [
        "BinaryExpression[operator=/^[!=]==?$/] > MemberExpression[property.name='group'][object.property.name='ui']",
        "CallExpression[callee.property.name='startsWith'] > Literal.arguments[value=/^(recipe|family):$/]",
        'Literal[regex][regex.pattern=/^\\^(recipe|family):/]',
        'TemplateLiteral > TemplateElement.quasis:first-child[value.raw=/^(recipe|family):$/]',
      ],
    ),
    'no-raw-ui': selectorRule(`Read the page and the selection from Nav, never the stored ui ${SKILL}`, [
      "MemberExpression[property.name='ui']",
      "MemberExpression[computed=true][property.value='ui']",
      "ObjectPattern > Property[key.name='ui']",
    ]),
    'no-dataset-read': selectorRule(
      `Components render views; the dataset reaches them only as an argument ${SKILL}`,
      [
        "MemberExpression[property.name='dataset']:not([object.property.name='documentElement'])",
        "MemberExpression[computed=true][property.value='dataset']",
      ],
    ),
    'no-dataset-scan': selectorRule(
      `Pass the dataset to a data/view function; do not read it here ${SKILL}`,
      [
        "MemberExpression[object.name='dataset']",
        "VariableDeclarator[init.name='dataset'] > ObjectPattern.id",
      ],
    ),
    'one-tokeniser': selectorRule(`Split and normalise words with core/search.ts words() ${SKILL}`, [
      "CallExpression[callee.property.name='split'] > Literal.arguments[regex]",
      "CallExpression[callee.property.name='split'] > Literal.arguments[value=/^\\s+$/]",
      'CallExpression[callee.property.name=/^(match|matchAll)$/] > Literal.arguments[regex]',
    ]),
    'no-ui-as-game-name': selectorRule(`UI text is not a LocalizedName (AGENTS.md rule 2) ${SKILL}`, [
      "Property:matches([key.name=/^(en|ru)$/], [key.value=/^(en|ru)$/]) > CallExpression.value[callee.object.name='m']",
    ]),
  },
}

const SRC = 'src/**/*.{js,ts,svelte}'
const UI = ['src/lib/components/**/*.{js,ts,svelte}', 'src/routes/**/*.{js,ts,svelte}']
export default [
  {
    files: [SRC],
    ignores: ['src/lib/paraglide/**'],
    plugins: { arch, '@eslint-community/eslint-comments': comments },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'arch/layers': 'error',
      'arch/state-writers': 'error',
      'arch/modal-owner': 'error',
      'arch/one-address-writer': 'error',
      'arch/app-only-dom': 'error',
      'arch/decode-in-select': 'error',
      'arch/no-ui-as-game-name': 'error',
      // markup <!-- eslint-disable --> comments are directives too, and eslint-comments cannot see them
      'svelte/comment-directive': 'off',
      // a /// <reference lib="dom" /> or types="node" would undo tsconfig.core.json
      '@typescript-eslint/triple-slash-reference': ['error', { lib: 'never', path: 'never', types: 'never' }],
      // no inline config (/* eslint … */, /* global */, /* eslint-env */); only eslint-disable-next-line, and never for arch/*
      '@eslint-community/eslint-comments/no-use': ['error', { allow: ['eslint-disable-next-line'] }],
      '@eslint-community/eslint-comments/no-restricted-disable': ['error', 'arch/*'],
    },
  },
  {
    files: ['src/App.svelte', 'src/lib/state/router.svelte.ts'],
    rules: { 'arch/one-address-writer': 'off' },
  },
  { files: ['src/App.svelte'], rules: { 'arch/app-only-dom': 'off' } },
  { files: ['src/lib/data/select.ts'], rules: { 'arch/decode-in-select': 'off' } },
  {
    files: [...UI, 'src/App.svelte', 'src/lib/state/**/*.{js,ts}'],
    ignores: [
      'src/lib/state/nav.svelte.ts',
      'src/lib/state/links.ts',
      'src/lib/state/app-state.svelte.ts',
      'src/lib/state/storage.ts',
    ],
    rules: { 'arch/no-raw-ui': 'error' },
  },
  { files: UI, rules: { 'arch/no-dataset-scan': 'error', 'arch/no-document-query': 'error' } },
  { files: ['src/lib/components/**/*.{js,ts,svelte}'], rules: { 'arch/no-dataset-read': 'error' } },
  { files: ['src/lib/data/**/*.{js,ts}', ...UI], rules: { 'arch/one-tokeniser': 'error' } },
]
