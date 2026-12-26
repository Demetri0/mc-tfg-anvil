import { chainView } from '../../../src/lib/data/chain-view'
import { goalsOf, graphOf, producerOfGoal } from '../../../src/lib/data/select'
import { chainTo } from '../../../src/lib/core/chain'
import { readFileSync, readdirSync } from 'node:fs'
import { parseRule } from '../../../src/lib/core/rules'
import { solve } from '../../../src/lib/core/solver'
import { computeTarget } from '../../../src/lib/core/target'
import { BUNDLED_PACK_VERSIONS } from '../../../src/lib/data/registry'
import { DatasetSchema } from '../../../src/lib/data/schema'

const dir = 'public/data'
const versions = readdirSync(dir)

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

  test(`${v}: every rule set of its recipes has a plan`, () => {
    // a plan depends only on the rules and the target, so each rule set is solved once, for one target
    const d = DatasetSchema.parse(raw)
    const sets = new Map(d.recipes.map((r) => [[...r.rules].sort().join(','), r]))
    for (const [set, r] of sets)
      expect(
        solve(
          computeTarget(0n, r.id),
          r.rules.map((x) => parseRule(x)!),
        ),
        `${set} (${r.id})`,
      ).not.toBeNull()
  })
}

for (const v of versions) {
  test(`${v}: schema 2 includes welds and corrected input metals`, () => {
    const d = DatasetSchema.parse(JSON.parse(readFileSync(`${dir}/${v}/dataset.json`, 'utf8')))
    const moved = d.recipes.filter(
      (r) =>
        r.id === 'waterflasks:anvil/unfinished_iron_flask' ||
        r.id.includes('createdeco_iron_bars_overlay') ||
        ['tfc:anvil/refined_iron_bloom', 'tfc:anvil/wrought_iron_from_bloom'].includes(r.id),
    )
    expect(moved).toHaveLength(5)
    for (const r of moved) expect(r.metal, r.id).toBe('wrought_iron')
    expect(d.metals.some((m) => m.key === 'andesite')).toBe(false)
    expect(d.welds.length).toBeGreaterThanOrEqual(160)
    expect(d.welds.find((w) => w.id === 'tfc:welding/wrought_iron_chestplate')).toMatchObject({
      group: 'armor',
      metal: 'wrought_iron',
    })
  })
}

test('bundled families all have Russian names', () => {
  const d = DatasetSchema.parse(JSON.parse(readFileSync('public/data/0.13.19/dataset.json', 'utf8')))
  expect(d.families.filter((f) => !f.name.ru).map((f) => f.key)).toEqual([])
})

test('every bundled goal resolves and weld materials are base items', () => {
  const d = DatasetSchema.parse(JSON.parse(readFileSync('public/data/0.13.19/dataset.json', 'utf8')))
  for (const goal of goalsOf(d)) expect(() => chainView(d, goal, {}), goal.id).not.toThrow()
  const graph = graphOf(d)
  for (const goal of d.welds) {
    for (const material of chainTo(graph, producerOfGoal(goal)).materials) {
      expect(
        d.items[material.item]?.form === 'ingot' ||
          !(graph.producers.get(material.item) ?? []).some((p) => p.metal === goal.metal),
        `${goal.id}: ${material.item}`,
      ).toBe(true)
    }
  }
  expect(d.recipes.find((r) => r.id === 'tfc:anvil/high_carbon_steel_ingot')?.metal).toBe('steel')
})

test('0.13.19: making the metal is the bloom and high carbon steps of the iron line, and nothing else', async () => {
  const { makingGoals } = await import('../../../src/lib/data/entries')
  const d = DatasetSchema.parse(JSON.parse(readFileSync(`${dir}/0.13.19/dataset.json`, 'utf8')))
  const making = Object.fromEntries(
    d.metals.map((x) => [x.key, makingGoals(d, x.key).map((g) => g.id)]).filter(([, ids]) => ids!.length),
  )
  expect(making).toEqual({
    wrought_iron: ['tfc:anvil/refined_iron_bloom', 'tfc:anvil/wrought_iron_from_bloom'],
    steel: ['tfc:anvil/high_carbon_steel_ingot', 'tfc:anvil/steel_ingot'],
    black_steel: ['tfg:welding/high_carbon_black_steel_ingot', 'tfc:anvil/black_steel_ingot'],
    blue_steel: ['tfg:welding/high_carbon_blue_steel_ingot', 'tfc:anvil/blue_steel_ingot'],
    red_steel: ['tfg:welding/high_carbon_red_steel_ingot', 'tfc:anvil/red_steel_ingot'],
  })
})
