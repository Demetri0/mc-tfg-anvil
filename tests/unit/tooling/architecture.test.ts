import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { ESLint } from 'eslint'
import { parse } from 'svelte/compiler'
import ts from 'typescript'
import { ALLOWED, LAYERS, REEXPORT, TYPE_ONLY, layerOf, type Layer } from '../../../eslint.arch.js'
import { THEME_KEY } from '../../../src/lib/theme'
import { KNOWN_EDGES } from './arch-baseline'

// The architecture guards that do not depend on ESLint's config (spec 2026-12-29-target-architecture, 4.1):
// G1b the import graph, G2 the DOM-free core, G8 the pre-paint theme key, G13b no file escapes linting,
// G15 the data/view surface, G16 every file has a layer.

const ROOT = path.resolve(import.meta.dirname, '../../..')
const rel = (abs: string) => path.relative(ROOT, abs).split(path.sep).join('/')
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8')

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const abs = path.join(dir, name)
    return statSync(abs).isDirectory() ? walk(abs) : [abs]
  })
/** every file under src/ except the generated Paraglide output, as repository paths */
const SOURCES = walk(path.join(ROOT, 'src'))
  .map(rel)
  .filter((f) => !f.startsWith('src/lib/paraglide/'))
  .sort()
const CODE = SOURCES.filter((f) => /\.(ts|js|svelte)$/.test(f))

type Kind = 'type' | 'value'
interface Edge {
  from: string
  to: string
  kind: Kind
  /** `export … from`, or `export { x }` of an imported x */
  reexport: boolean
  names: string[]
}

const CANDIDATES = ['', '.ts', '.js', '.svelte', '.svelte.ts', '/index.ts']
/** the file a relative specifier names, or the plain resolved path when none exists (an ungenerated file) */
function resolveSpec(from: string, spec: string): string {
  const base = path.resolve(ROOT, path.dirname(from), spec)
  const hit = CANDIDATES.map((ext) => base + ext).find((p) => existsSync(p) && statSync(p).isFile())
  return rel(hit ?? base)
}

const typeOnlyImport = (n: ts.ImportDeclaration) => {
  const clause = n.importClause
  if (!clause) return false
  if (clause.isTypeOnly) return true
  const named = clause.namedBindings
  return (
    !clause.name &&
    named !== undefined &&
    ts.isNamedImports(named) &&
    named.elements.length > 0 &&
    named.elements.every((e) => e.isTypeOnly)
  )
}
const typeOnlyExport = (n: ts.ExportDeclaration) =>
  n.isTypeOnly ||
  (n.exportClause !== undefined &&
    ts.isNamedExports(n.exportClause) &&
    n.exportClause.elements.length > 0 &&
    n.exportClause.elements.every((e) => e.isTypeOnly))

/** the local value names an import declaration binds */
function importedValues(n: ts.ImportDeclaration): string[] {
  const clause = n.importClause
  if (!clause || clause.isTypeOnly) return []
  const named = clause.namedBindings
  return [
    ...(clause.name ? [clause.name.text] : []),
    ...(named && ts.isNamespaceImport(named) ? [named.name.text] : []),
    ...(named && ts.isNamedImports(named)
      ? named.elements.filter((e) => !e.isTypeOnly).map((e) => e.name.text)
      : []),
  ]
}

/** relative imports, re-exports and import() calls of one script, with their kind; comments are never read */
function scriptEdges(from: string, code: string): Edge[] {
  const edges: Edge[] = []
  const imported = new Map<string, string>()
  const add = (spec: string, kind: Kind, reexport = false, names: string[] = ['*']) => {
    if (spec.startsWith('.')) edges.push({ from, to: resolveSpec(from, spec), kind, reexport, names })
  }
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const clause = n.importClause
      const named = clause?.namedBindings
      const names = [
        ...(clause?.name && !clause.isTypeOnly ? ['default'] : []),
        ...(named && ts.isNamespaceImport(named) ? ['*'] : []),
        ...(named && ts.isNamedImports(named) && !clause?.isTypeOnly
          ? named.elements.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).text)
          : []),
      ]
      add(n.moduleSpecifier.text, typeOnlyImport(n) ? 'type' : 'value', false, names)
      for (const name of importedValues(n)) imported.set(name, n.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier))
      add(
        n.moduleSpecifier.text,
        typeOnlyExport(n) ? 'type' : 'value',
        true,
        n.exportClause && ts.isNamedExports(n.exportClause)
          ? n.exportClause.elements.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).text)
          : ['*'],
      )
    else if (ts.isExportAssignment(n) && !n.isExportEquals && ts.isIdentifier(n.expression)) {
      const spec = imported.get(n.expression.text)
      if (spec) add(spec, 'value', true)
    } else if (
      ts.isExportDeclaration(n) &&
      !n.isTypeOnly &&
      n.exportClause &&
      ts.isNamedExports(n.exportClause)
    ) {
      for (const e of n.exportClause.elements) {
        const spec = e.isTypeOnly ? undefined : imported.get((e.propertyName ?? e.name).text)
        if (spec) add(spec, 'value', true)
      }
    } else if (
      ts.isCallExpression(n) &&
      n.expression.kind === ts.SyntaxKind.ImportKeyword &&
      n.arguments[0] &&
      ts.isStringLiteralLike(n.arguments[0])
    )
      add(n.arguments[0].text, 'value')
    ts.forEachChild(n, visit)
  }
  visit(ts.createSourceFile(from, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS))
  return edges
}

/** the source offsets of a parsed node (Svelte's estree nodes carry them; their types do not) */
const range = (node: object) => {
  const { start, end } = node as { start: number; end: number }
  return [start, end] as const
}

/** the import() calls with a constant specifier anywhere in a Svelte markup tree */
function markupImports(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((child) => markupImports(child, found))
  else if (node && typeof node === 'object') {
    const n = node as {
      type?: string
      source?: {
        type: string
        value?: unknown
        expressions?: unknown[]
        quasis?: { value: { cooked: string } }[]
      }
    }
    const src = n.type === 'ImportExpression' ? n.source : undefined
    if (src?.type === 'Literal' && typeof src.value === 'string') found.push(src.value)
    if (src?.type === 'TemplateLiteral' && src.expressions?.length === 0)
      found.push(src.quasis![0]!.value.cooked)
    for (const value of Object.values(node)) markupImports(value, found)
  }
  return found
}

/** a file's edges; for .svelte its instance and module scripts and any import() in the markup */
function edgesOf(file: string, code: string): Edge[] {
  if (!file.endsWith('.svelte')) return scriptEdges(file, code)
  const ast = parse(code, { modern: true })
  return [
    ...[ast.module, ast.instance].flatMap((script) =>
      script ? scriptEdges(file, code.slice(...range(script.content))) : [],
    ),
    ...markupImports(ast.fragment)
      .filter((spec) => spec.startsWith('.'))
      .map((spec) => ({
        from: file,
        to: resolveSpec(file, spec),
        kind: 'value' as const,
        reexport: false,
        names: ['*'],
      })),
  ]
}

const allowedTo = (from: string, to: string, kind: Kind) => {
  const values: readonly string[] = ALLOWED[from as keyof typeof ALLOWED] ?? []
  const types: readonly string[] = TYPE_ONLY[from as keyof typeof TYPE_ONLY] ?? []
  return values.includes(to) || (kind === 'type' && types.includes(to))
}
/** why the layer table forbids an edge, or undefined */
function breach(e: Edge): string | undefined {
  if (!e.to.startsWith('src/')) return ' (outside src)'
  const from = layerOf(path.join(ROOT, e.from))
  const to = layerOf(path.join(ROOT, e.to))
  if (from === undefined || to === undefined) return undefined
  if (!allowedTo(from, to, e.kind)) return e.kind === 'type' ? ' (type)' : ''
  const passes: readonly string[] = REEXPORT[from] ?? []
  return e.reexport && e.kind === 'value' && to !== from && !passes.includes(to) ? ' (re-export)' : undefined
}
/** the edges the layer table forbids, as "from -> to" (value), "… (type)" or "… (re-export)" */
function violations(edges: readonly Edge[]): string[] {
  return edges
    .flatMap((e) => {
      const why = breach(e)
      return why === undefined ? [] : [`${e.from} -> ${e.to}${why}`]
    })
    .sort()
}

/** A frozen edge permits only its original imported value names, never a new binding. */
function frozenNameViolations(
  edges: readonly Edge[],
  known: Readonly<Record<string, readonly string[]>> = KNOWN_EDGES,
): string[] {
  return edges
    .flatMap((e) => {
      if (e.kind !== 'value') return []
      const allowed = known[`${e.from} -> ${e.to}`]
      return allowed === undefined
        ? []
        : e.names.filter((name) => !allowed.includes(name)).map((name) => `${e.from} -> ${e.to}: ${name}`)
    })
    .sort()
}

const GRAPH = CODE.flatMap((f) => edgesOf(f, read(f)))

describe('the import graph (G1b)', () => {
  test('its forbidden edges are exactly the frozen KNOWN_EDGES', () => {
    expect(violations(GRAPH)).toEqual(Object.keys(KNOWN_EDGES).sort())
    expect(frozenNameViolations(GRAPH)).toEqual([])
  })

  // Regression: a frozen edge admitted new value names, including an aliased decoder.
  test('records original value names separately from type and local names', () => {
    const edges = edgesOf(
      'src/lib/components/RecipePicker.svelte',
      `<script lang="ts">import { browseMetals, selKey as key, type Page } from '../data/select'</script>`,
    )
    expect(edges).toMatchObject([{ names: ['browseMetals', 'selKey'] }])
  })

  // Regression: adding a value to an existing suppressed edge must fail without a count change.
  test('rejects a new original value name on a frozen edge, including an alias', () => {
    const file = 'src/lib/components/Synthetic.svelte'
    const known = { [`${file} -> src/lib/core/rules.ts`]: ['RULE_TYPES'] }
    const snippet = (names: string) =>
      edgesOf(file, `<script lang="ts">import { ${names} } from '../core/rules'</script>`)
    expect(frozenNameViolations(snippet('RULE_TYPES'), known)).toEqual([])
    expect(frozenNameViolations(snippet('RULE_TYPES, parseRule as parse'), known)).toEqual([
      `${file} -> src/lib/core/rules.ts: parseRule`,
    ])
    expect(frozenNameViolations(snippet('RULE_TYPES, type Rule'), known)).toEqual([])
  })

  // Regression: a relative import outside src bypassed both sides of the layer table.
  test('rejects relative imports outside src, including types and dynamic imports', () => {
    const file = 'src/lib/components/Icon.svelte'
    for (const code of [
      "import { x } from '../../../tools/x'",
      "import type { X } from '../../../tools/x'",
      "void import('../../../tools/x')",
    ]) {
      expect(violations(edgesOf(file, `<script lang="ts">${code}</script>`)), code).toEqual([
        `${file} -> tools/x (outside src)`,
      ])
    }
    expect(
      violations(edgesOf(file, `<script>import { m } from '../paraglide/messages.js'</script>`)),
    ).toEqual([])
  })

  test('tells a value import from a type import', () => {
    const file = 'src/lib/components/Icon.svelte'
    const value = `<script lang="ts">\nimport { solve } from '../core/solver'\nsolve\n</script>\n`
    const typeOnly = `<script lang="ts">\nimport type { Plan } from '../core/solver'\nimport { type Rule } from '../core/rules'\n</script>\n`
    expect(violations(edgesOf(file, value))).toEqual([`${file} -> src/lib/core/solver.ts`])
    expect(violations(edgesOf(file, typeOnly))).toEqual([])
    expect(violations(edgesOf('src/lib/core/x.ts', `export type { Rule } from '../data/schema'`))).toEqual([
      'src/lib/core/x.ts -> src/lib/data/schema.ts (type)',
    ])
    expect(
      violations(edgesOf('src/lib/data/x.ts', `export const f = () => import('../state/storage')`)),
    ).toEqual(['src/lib/data/x.ts -> src/lib/state/storage.ts'])
  })

  // Regression: a state, platform or i18n file could re-export a core value to a component (Phase 0 review)
  test('a re-export may only pass on its own layer, except data/view over core and data', () => {
    expect(violations(edgesOf('src/lib/state/x.ts', `export { solve } from '../core/solver'`))).toEqual([
      'src/lib/state/x.ts -> src/lib/core/solver.ts (re-export)',
    ])
    expect(
      violations(
        edgesOf('src/lib/i18n/x.ts', `import { parseRule as p } from '../core/rules'\nexport { p }`),
      ),
    ).toEqual(['src/lib/i18n/x.ts -> src/lib/core/rules.ts (re-export)'])
    expect(
      violations(
        edgesOf('src/lib/state/x.ts', `import { parseRule } from '../core/rules'\nexport default parseRule`),
      ),
    ).toEqual(['src/lib/state/x.ts -> src/lib/core/rules.ts (re-export)'])
    expect(violations(edgesOf('src/lib/state/x.ts', `export type { Rule } from '../core/rules'`))).toEqual([])
    expect(violations(edgesOf('src/lib/data/view/x.ts', `export { nameIn } from '../schema'`))).toEqual([])
  })

  // Regression: an import() in Svelte markup was outside the graph (Phase 0 review)
  test('sees an import() in markup', () => {
    const file = 'src/lib/components/Icon.svelte'
    const markup = `<script lang="ts"></script>\n{#await import('../core/solver')}x{/await}\n`
    expect(violations(edgesOf(file, markup))).toEqual([`${file} -> src/lib/core/solver.ts`])
  })
})

// Regression: these hide an import from the graph or silence the arch rules in markup (Phase 0 review)
test('no source file uses import.meta.glob or an eslint comment in markup', () => {
  expect(CODE.filter((f) => /import\.meta\.glob/.test(read(f)))).toEqual([])
  expect(CODE.filter((f) => f.endsWith('.svelte') && /<!--\s*eslint/.test(read(f)))).toEqual([])
})

// The layer names of eslint.arch.d.ts are the ones LAYERS uses (the type is a second list)
const LAYER_NAMES = [
  'paraglide',
  'core',
  'view',
  'data',
  'state',
  'i18n',
  'share',
  'components',
  'routes',
  'app',
  'main',
  'prefs',
  'platform',
] as const satisfies readonly Layer[]
test('the Layer type of eslint.arch.d.ts names exactly the layers of LAYERS', () => {
  expectTypeOf<Exclude<Layer, (typeof LAYER_NAMES)[number]>>().toEqualTypeOf<never>()
  expect([...new Set(LAYERS.map(([layer]) => layer))].sort()).toEqual([...LAYER_NAMES].sort())
})

const unknownKinds = (files: readonly string[]) =>
  files.filter((f) =>
    /^src\/lib\/(core|data)\//.test(f)
      ? /\.svelte\.ts$/.test(f) || !/\.(ts|js)$/.test(f)
      : !/\.(ts|js|svelte|css)$/.test(f),
  )

// Regression: components, stylesheets and rune modules hidden in the data layers bypassed component guards.
test('core, data and nested view modules contain only TypeScript or JavaScript', () => {
  const bad = [
    'src/lib/core/x.svelte',
    'src/lib/data/x.css',
    'src/lib/data/view/nested/x.svelte',
    'src/lib/core/x.svelte.ts',
    'src/lib/data/x.svelte.ts',
  ]
  expect(unknownKinds(bad)).toEqual(bad)
  expect(
    unknownKinds([
      'src/lib/core/x.ts',
      'src/lib/data/x.js',
      'src/lib/data/view/nested/x.ts',
      'src/App.svelte',
      'src/app.css',
    ]),
  ).toEqual([])
})

// G16: a new folder or root file must be given a layer in eslint.arch.js
test('every source file has a layer and a known kind (G16)', () => {
  expect(CODE.filter((f) => !layerOf(path.join(ROOT, f)))).toEqual([])
  expect(unknownKinds(SOURCES)).toEqual([])
})

// paraglide is generated and never linted, so it imports nothing the table has to allow
test('every layer but the generated paraglide has an ALLOWED row (G16)', () => {
  const layers = [...new Set(LAYERS.map(([layer]) => layer))].filter((l) => l !== 'paraglide')
  expect(layers.filter((l) => !Object.hasOwn(ALLOWED, l))).toEqual([])
})

test('core is checked without the DOM or Node types (G2)', () => {
  const config = JSON.parse(read('tsconfig.core.json')) as {
    compilerOptions: { lib: string[]; types: string[] }
    include: string[]
    files: string[]
  }
  expect(config.compilerOptions.lib).toEqual(['ES2023'])
  expect(config.compilerOptions.types).toEqual([])
  expect(config.include).toEqual(['src/lib/core/**/*.ts'])
  expect(config.files).toEqual(['tsconfig.core.env.d.ts'])
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }
  expect(pkg.scripts.check).toContain('tsc -p tsconfig.core.json')
})

// Regression: a declaration added to the shim, or a triple-slash reference, re-opened the DOM (Phase 0 review)
test('the core shim declares only TextEncoder, and no core file references a lib or types', () => {
  const shim = ts.createSourceFile('shim.d.ts', read('tsconfig.core.env.d.ts'), ts.ScriptTarget.Latest)
  expect(
    shim.statements.map((st) =>
      ts.isClassDeclaration(st) ? `class ${st.name?.text}` : ts.SyntaxKind[st.kind],
    ),
  ).toEqual(['class TextEncoder'])
  expect(CODE.filter((f) => f.startsWith('src/lib/core/') && /\/\/\/\s*<reference/.test(read(f)))).toEqual([])
})

// G8: the pre-paint script in index.html cannot import theme.ts, so it repeats the key; they must agree
test("index.html's pre-paint script reads the theme key of theme.ts", () => {
  expect(read('index.html')).toContain(`localStorage.getItem('${THEME_KEY}')`)
})

const UI = /^src\/(lib\/components|routes)\//
const RAW_UI_ALLOWED = [
  'src/lib/state/nav.svelte.ts',
  'src/lib/state/links.ts',
  'src/lib/state/app-state.svelte.ts',
  'src/lib/state/storage.ts',
]
const ADDRESS_WRITERS = ['src/App.svelte', 'src/lib/state/router.svelte.ts']
/** the arch rules a file must have on, by its folder (spec 4.1) */
const mustHave = (f: string): string[] => [
  'arch/layers',
  'arch/state-writers',
  'arch/no-ui-as-game-name',
  '@eslint-community/eslint-comments/no-use',
  '@eslint-community/eslint-comments/no-restricted-disable',
  '@typescript-eslint/triple-slash-reference',
  ...(ADDRESS_WRITERS.includes(f) ? [] : ['arch/one-address-writer']),
  ...(f === 'src/App.svelte' ? [] : ['arch/app-only-dom']),
  ...(f === 'src/lib/data/select.ts' ? [] : ['arch/decode-in-select']),
  ...(UI.test(f) ? ['arch/no-dataset-scan', 'arch/no-document-query'] : []),
  ...(f.startsWith('src/lib/components/') ? ['arch/no-dataset-read'] : []),
  ...(UI.test(f) || /^src\/lib\/data\/.*\.(ts|js)$/.test(f) ? ['arch/one-tokeniser'] : []),
  ...(UI.test(f) || f === 'src/App.svelte' || (f.startsWith('src/lib/state/') && !RAW_UI_ALLOWED.includes(f))
    ? ['arch/no-raw-ui']
    : []),
]
interface FileConfig {
  rules: Record<string, unknown>
  linterOptions: { reportUnusedDisableDirectives: unknown }
}
const severity = (setting: unknown) => (Array.isArray(setting) ? setting[0] : setting)
const isOn = (setting: unknown) => severity(setting) === 2
const isActive = (setting: unknown) =>
  setting !== undefined && ![0, 'off'].includes(severity(setting) as number)
const missingIn = (f: string, config: FileConfig) => [
  ...mustHave(f)
    .filter((rule) => !isOn(config.rules[rule]))
    .map((rule) => `${f}: ${rule}`),
  ...(isOn(config.linterOptions.reportUnusedDisableDirectives)
    ? []
    : [`${f}: reportUnusedDisableDirectives`]),
  // markup <!-- eslint-disable --> comments would silence the arch rules: the directive rule must be off
  ...(f.endsWith('.svelte') && isActive(config.rules['svelte/comment-directive'])
    ? [`${f}: svelte/comment-directive is on`]
    : []),
]

describe('linting reaches every source file (G13b)', () => {
  const eslint = new ESLint()
  // Loading the config and its plugins takes about two seconds: setup, not a case's work (test-policy.test.ts).
  beforeAll(async () => {
    await eslint.calculateConfigForFile(CODE[0]!)
  })

  test('no source file is ignored', async () => {
    const ignored = await Promise.all(CODE.map((f) => eslint.isPathIgnored(f)))
    expect(CODE.filter((_, i) => ignored[i])).toEqual([])
  })

  test('every source file has the arch rules of its folder on, and unused disables are errors', async () => {
    const configs = (await Promise.all(CODE.map((f) => eslint.calculateConfigForFile(f)))) as FileConfig[]
    expect(CODE.flatMap((f, i) => missingIn(f, configs[i]!))).toEqual([])
  })
})

// G15: what components may call is a deliberate list; a new export of data/view is a reviewed snapshot change.
const VIEW = path.join(ROOT, 'src/lib/data/view')
const viewModules = (dir: string) =>
  existsSync(dir)
    ? walk(dir)
        .map((f) => path.relative(dir, f).split(path.sep).join('/'))
        .filter((f) => /\.(ts|js)$/.test(f))
        .sort()
    : []
const VIEW_MODULES = viewModules(VIEW)

// Regression: the surface snapshot ignored modules in subdirectories of data/view.
test('the view surface includes nested modules with stable relative paths', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'anvil-view-'))
  try {
    mkdirSync(path.join(dir, 'nested'))
    writeFileSync(path.join(dir, 'names.ts'), 'export const name = 1')
    writeFileSync(path.join(dir, 'nested', 'picker.js'), 'export const picker = 1')
    expect(viewModules(dir)).toEqual(['names.ts', 'nested/picker.js'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the data/view modules export a fixed surface (G15)', async () => {
  const modules = await Promise.all(VIEW_MODULES.map((f) => import(path.join(VIEW, f)) as Promise<object>))
  const surface = Object.fromEntries(VIEW_MODULES.map((f, i) => [f, Object.keys(modules[i]!).sort()]))
  expect(surface).toMatchInlineSnapshot(`
    {
      "card.ts": [
        "MAX_QUANTITY",
        "WORK_LIMIT",
        "capQuantity",
        "planChain",
      ],
      "custom.ts": [
        "RULE_CHOICES",
        "checkCustom",
        "slotsOf",
      ],
      "metals.ts": [
        "metalNavView",
      ],
      "names.ts": [
        "GROUPS",
        "LOCALES",
        "altName",
        "isWeld",
        "metalNote",
        "nameIn",
        "withAlt",
      ],
      "pack.ts": [
        "packNote",
      ],
      "picker.ts": [
        "pickerView",
      ],
      "recovery.ts": [
        "PAD",
        "START",
        "WORK_LIMIT",
        "applyCorrection",
        "applyWork",
        "fixPanel",
        "forgingRow",
        "markUpTo",
        "pressOutcome",
        "undoCorrection",
        "workGuess",
      ],
      "search.ts": [
        "searchIndex",
        "searchView",
      ],
    }
  `)
})

// The inline pre-paint theme must read the same preference as ViewState.
test('the pre-paint theme reads THEME_KEY', async () => {
  const { THEME_KEY } = await import('../../../src/lib/theme')
  const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  expect(html).toContain(`localStorage.getItem('${THEME_KEY}')`)
})
