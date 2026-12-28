import { existsSync, readFileSync } from 'node:fs'
import { FROZEN, KNOWN_EDGES, countOf } from './arch-baseline'

// The ratchet of spec 2026-12-29-target-architecture 4.3: the bulk suppressions of today's architecture breaks may
// only shrink, entry by entry, until none is left (P9). Raising a count, adding a file or a rule, or re-baselining
// with `--suppress-all` fails here; the answer is to change the design, not this test or arch-baseline.ts.

const file = new URL('../../../eslint-suppressions.json', import.meta.url)
const read = (url: URL) => readFileSync(url, 'utf8')
type Suppressions = Record<string, Record<string, { count: number }>>
const suppressions: Suppressions = existsSync(file) ? (JSON.parse(read(file)) as Suppressions) : {}
const entries = (s: Suppressions) =>
  Object.entries(s).flatMap(([path, rules]) =>
    Object.entries(rules).map(([rule, { count }]) => ({ path, rule, count })),
  )
const frozen = Object.entries(FROZEN).flatMap(([path, rules]) =>
  Object.entries(rules).map(([rule, b]) => ({ path, rule, count: countOf(b) })),
)
const key = (e: { path: string; rule: string }) => `${e.path} ${e.rule}`

test('no suppression is new: every entry is a frozen file and arch rule', () => {
  const known = new Set(frozen.map(key))
  expect(
    entries(suppressions)
      .filter((e) => !known.has(key(e)))
      .map(key),
  ).toEqual([])
})

test('no suppressed count is above its frozen count', () => {
  const limit = new Map(frozen.map((e) => [key(e), e.count]))
  const over = entries(suppressions)
    .filter((e) => e.count > (limit.get(key(e)) ?? 0))
    .map((e) => `${key(e)}: ${e.count} > ${limit.get(key(e)) ?? 0}`)
  expect(over).toEqual([])
})

// Regression: a pruned count left higher in FROZEN let a new break grow the count back (Phase 0 review).
// Lint keeps the file equal to the tree (unused suppressions fail), so equality makes FROZEN follow every fix.
test('every suppressed count equals its frozen count (lower arch-baseline.ts with each fix)', () => {
  const limit = new Map(frozen.map((e) => [key(e), e.count]))
  const differ = entries(suppressions)
    .filter((e) => e.count !== limit.get(key(e)))
    .map((e) => `${key(e)}: ${e.count}, frozen ${limit.get(key(e)) ?? 0}`)
  expect(differ).toEqual([])
})

// A fixed break leaves the baseline too, so both files shrink together (4.3 step 2).
test('every frozen entry is still suppressed (delete it from arch-baseline.ts when it is fixed)', () => {
  const present = new Set(entries(suppressions).map(key))
  expect(frozen.filter((e) => !present.has(key(e))).map(key)).toEqual([])
})

test('only arch rules are suppressed', () => {
  expect(entries(suppressions).filter((e) => !e.rule.startsWith('arch/'))).toEqual([])
})

test('every arch/layers suppression is a file → file edge of KNOWN_EDGES', () => {
  const layers = Object.fromEntries(
    entries(suppressions)
      .filter((e) => e.rule === 'arch/layers')
      .map((e) => [e.path, e.count]),
  )
  const edges: Record<string, number> = {}
  for (const edge of Object.keys(KNOWN_EDGES)) {
    const from = edge.split(' -> ')[0]!
    edges[from] = (edges[from] ?? 0) + 1
  }
  expect(edges).toEqual(layers)
})

test('the lint script applies the suppressions file and fails on unused ones', () => {
  const pkg = JSON.parse(read(new URL('../../../package.json', import.meta.url))) as {
    scripts: Record<string, string>
  }
  expect(pkg.scripts.lint).toMatch(/^eslint \. /)
  expect(pkg.scripts.lint).not.toMatch(/--suppress|--pass-on-unpruned-suppressions/)
})

// From P9 on the baseline is empty and stays so: no suppressions file and no known edges.
test('an empty baseline leaves no suppressions file behind', () => {
  expect(existsSync(file)).toBe(frozen.length > 0)
  expect(Object.keys(KNOWN_EDGES).length === 0).toBe(frozen.every((e) => e.rule !== 'arch/layers'))
})

test('P9 forbids a suppressions file and a new frozen architecture baseline', () => {
  expect(existsSync(file), 'Change the design: architecture suppressions must never return').toBe(false)
  expect(FROZEN, 'Architecture findings must be fixed, never frozen again').toEqual({})
  expect(KNOWN_EDGES, 'Forbidden imports and frozen value names must never return').toEqual({})
})
