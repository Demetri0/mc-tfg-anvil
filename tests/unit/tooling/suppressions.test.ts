import { existsSync, readFileSync } from 'node:fs'
import { FROZEN, KNOWN_EDGES } from './arch-baseline'

const file = new URL('../../../eslint-suppressions.json', import.meta.url)
const read = (url: URL) => readFileSync(url, 'utf8')

test('the lint script applies the suppressions file and fails on unused ones', () => {
  const pkg = JSON.parse(read(new URL('../../../package.json', import.meta.url))) as {
    scripts: Record<string, string>
  }
  expect(pkg.scripts.lint).toMatch(/^eslint \. /)
  expect(pkg.scripts.lint).not.toMatch(/--suppress|--pass-on-unpruned-suppressions/)
})

test('P9 forbids a suppressions file and a new frozen architecture baseline', () => {
  expect(existsSync(file), 'Change the design: architecture suppressions must never return').toBe(false)
  expect(FROZEN, 'Architecture findings must be fixed, never frozen again').toEqual({})
  expect(KNOWN_EDGES, 'Forbidden imports and frozen value names must never return').toEqual({})
})
