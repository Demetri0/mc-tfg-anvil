import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { ESLint } from 'eslint'
import { parse } from 'svelte/compiler'
import ts from 'typescript'
import { ALLOWED, LAYERS, TYPE_ONLY, layerOf } from '../../../eslint.arch.js'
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

/** relative imports, re-exports and import() calls of one script, with their kind; comments are never read */
function scriptEdges(from: string, code: string): Edge[] {
  const edges: Edge[] = []
  const add = (spec: string, kind: Kind) => {
    if (spec.startsWith('.')) edges.push({ from, to: resolveSpec(from, spec), kind })
  }
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier))
      add(n.moduleSpecifier.text, typeOnlyImport(n) ? 'type' : 'value')
    else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier))
      add(n.moduleSpecifier.text, typeOnlyExport(n) ? 'type' : 'value')
    else if (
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

/** a file's edges; for .svelte its instance and module scripts (markup can only use what they import) */
function edgesOf(file: string, code: string): Edge[] {
  if (!file.endsWith('.svelte')) return scriptEdges(file, code)
  const ast = parse(code, { modern: true })
  return [ast.module, ast.instance].flatMap((script) =>
    script ? scriptEdges(file, code.slice(...range(script.content))) : [],
  )
}

const allowedTo = (from: string, to: string, kind: Kind) => {
  const values: readonly string[] = ALLOWED[from as keyof typeof ALLOWED] ?? []
  const types: readonly string[] = TYPE_ONLY[from as keyof typeof TYPE_ONLY] ?? []
  return values.includes(to) || (kind === 'type' && types.includes(to))
}
/** the edges the layer table forbids, as "from -> to" (value) or "from -> to (type)" */
function violations(edges: readonly Edge[]): string[] {
  return edges
    .filter((e) => {
      const from = layerOf(path.join(ROOT, e.from))
      const to = layerOf(path.join(ROOT, e.to))
      return from !== undefined && to !== undefined && !allowedTo(from, to, e.kind)
    })
    .map((e) => `${e.from} -> ${e.to}${e.kind === 'type' ? ' (type)' : ''}`)
    .sort()
}

const GRAPH = CODE.flatMap((f) => edgesOf(f, read(f)))

describe('the import graph (G1b)', () => {
  test('its forbidden edges are exactly the frozen KNOWN_EDGES', () => {
    expect(violations(GRAPH)).toEqual([...KNOWN_EDGES].sort())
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
})

// G16: a new folder or root file must be given a layer in eslint.arch.js
test('every source file has a layer and a known kind (G16)', () => {
  expect(CODE.filter((f) => !layerOf(path.join(ROOT, f)))).toEqual([])
  expect(SOURCES.filter((f) => !/\.(ts|js|svelte|css)$/.test(f))).toEqual([])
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
  }
  expect(config.compilerOptions.lib).toEqual(['ES2023'])
  expect(config.compilerOptions.types).toEqual([])
  expect(config.include).toEqual(['src/lib/core/**/*.ts'])
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }
  expect(pkg.scripts.check).toContain('tsc -p tsconfig.core.json')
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
const ADDRESS_WRITERS = ['src/App.svelte', 'src/lib/router.svelte.ts', 'src/lib/state/router.svelte.ts']
/** the arch rules a file must have on, by its folder (spec 4.1) */
const mustHave = (f: string): string[] => [
  'arch/layers',
  'arch/state-writers',
  'arch/no-ui-as-game-name',
  '@eslint-community/eslint-comments/no-use',
  '@eslint-community/eslint-comments/no-restricted-disable',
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
const isOn = (setting: unknown) => (Array.isArray(setting) ? setting[0] : setting) === 2
const missingIn = (f: string, config: FileConfig) => [
  ...mustHave(f)
    .filter((rule) => !isOn(config.rules[rule]))
    .map((rule) => `${f}: ${rule}`),
  ...(isOn(config.linterOptions.reportUnusedDisableDirectives)
    ? []
    : [`${f}: reportUnusedDisableDirectives`]),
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
// The folder arrives in P1; until then the surface is empty.
const VIEW = path.join(ROOT, 'src/lib/data/view')
const VIEW_MODULES = existsSync(VIEW)
  ? readdirSync(VIEW)
      .filter((f) => /\.(ts|js)$/.test(f))
      .sort()
  : []
test('the data/view modules export a fixed surface (G15)', async () => {
  const modules = await Promise.all(VIEW_MODULES.map((f) => import(path.join(VIEW, f)) as Promise<object>))
  const surface = Object.fromEntries(VIEW_MODULES.map((f, i) => [f, Object.keys(modules[i]!).sort()]))
  expect(surface).toMatchInlineSnapshot(`{}`)
})
