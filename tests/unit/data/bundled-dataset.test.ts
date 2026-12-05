import { readFileSync, readdirSync } from 'node:fs'
import { parseRule } from '../../../src/lib/core/rules'
import { solve } from '../../../src/lib/core/solver'
import { computeTarget } from '../../../src/lib/core/target'
import { BUNDLED_PACK_VERSIONS } from '../../../src/lib/data/registry'
import { DatasetSchema } from '../../../src/lib/data/schema'

const dir = 'public/data'
const versions = readdirSync(dir)
const SEEDS = [0n, 12345n, -7347267541319917241n]

test('every bundled version is registered and the registry has no missing data', () => {
  expect([...versions].sort()).toEqual([...BUNDLED_PACK_VERSIONS].sort())
})

for (const v of versions) {
  const raw = JSON.parse(readFileSync(`${dir}/${v}/dataset.json`, 'utf8'))

  test(`${v}: dataset matches the schema and its version`, () => {
    const r = DatasetSchema.safeParse(raw)
    expect(r.success, r.success ? '' : JSON.stringify(r.error.issues.slice(0, 3))).toBe(true)
    expect(raw.packVersion).toBe(v)
  })

  test(`${v}: covers at least the legacy page's recipes`, () => {
    const d = DatasetSchema.parse(raw)
    expect(d.families.length).toBeGreaterThanOrEqual(66)
    expect(d.recipes.filter((r) => r.group === 'other').length).toBeGreaterThanOrEqual(27)
  })

  test(`${v}: every recipe has a plan for several seeds`, () => {
    const d = DatasetSchema.parse(raw)
    for (const r of d.recipes) {
      const rules = r.rules.map((x) => parseRule(x)!)
      for (const s of SEEDS) expect(solve(computeTarget(s, r.id), rules), `${r.id} @ ${s}`).not.toBeNull()
    }
  }, 60_000)
}
