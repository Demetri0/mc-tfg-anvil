import { goalById, familyByKey, metalByKey, goalsOf, graphOf } from '../../../src/lib/data/goals'
import { chainDataset } from '../../fixtures/datasets'

// Regression: callers repeatedly scanned goals rather than sharing a stable dataset index.
test('goal ids resolve both forging recipes and welds', () => {
  const d = chainDataset()
  expect(goalById(d).get('tfc:anvil/refined_iron_bloom')).toBe(d.recipes[0])
  expect(goalById(d).get(d.welds[0]!.id)).toBe(d.welds[0])
  expect(goalById(d).get('missing')).toBeUndefined()
})

// Regression: family lookups repeatedly scanned the loaded dataset.
test('family keys resolve the loaded family', () => {
  const d = chainDataset()
  expect(familyByKey(d).get('chestplate')).toBe(d.families[2])
  expect(familyByKey(d).get('missing')).toBeUndefined()
})

// Regression: metal lookups repeatedly scanned the loaded dataset.
test('metal keys resolve the loaded metal', () => {
  const d = chainDataset()
  expect(metalByKey(d).get('wrought_iron')).toBe(d.metals[0])
  expect(metalByKey(d).get('missing')).toBeUndefined()
})

test('dataset indexes are shared only by the same loaded dataset', () => {
  const d = chainDataset()
  const other = chainDataset()
  expect(goalById(d)).toBe(goalById(d))
  expect(familyByKey(d)).toBe(familyByKey(d))
  expect(metalByKey(d)).toBe(metalByKey(d))
  expect(goalsOf(d)).toBe(goalsOf(d))
  expect(graphOf(d)).toBe(graphOf(d))
  expect(goalById(d)).not.toBe(goalById(other))
  expect(familyByKey(d)).not.toBe(familyByKey(other))
  expect(metalByKey(d)).not.toBe(metalByKey(other))
  expect(goalsOf(d)).not.toBe(goalsOf(other))
  expect(graphOf(d)).not.toBe(graphOf(other))
})
