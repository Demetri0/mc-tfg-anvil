import { dataset, manyRecipes } from '../../fixtures/dataset-builder'
import { minimalDataset } from '../../fixtures/datasets'

const base = () =>
  dataset()
    .metal('copper', { en: 'Copper', tier: 1 })
    .item('tfc:metal/ingot/copper', { en: 'Copper Ingot', metal: 'copper', form: 'ingot' })
    .item('tfc:metal/rod/copper', { en: 'Copper Rod' })

test('a recipe takes its input and output names from the items', () => {
  const d = base()
    .recipe('tfc:anvil/copper_rod', {
      input: 'tfc:metal/ingot/copper',
      output: 'tfc:metal/rod/copper',
      metal: 'copper',
    })
    .build()
  expect(d.recipes[0]).toMatchObject({
    input: { item: 'tfc:metal/ingot/copper', name: { en: 'Copper Ingot' } },
    output: { item: 'tfc:metal/rod/copper', name: { en: 'Copper Rod' }, count: 1 },
    rules: ['hit_last'],
    group: 'other',
  })
})

test('two goals making one item are refused unless the second says so', () => {
  const two = base()
    .recipe('tfc:anvil/a', { input: 'tfc:metal/ingot/copper', output: 'tfc:metal/rod/copper' })
    .recipe('tfc:anvil/b', { input: 'tfc:metal/ingot/copper', output: 'tfc:metal/rod/copper' })
  expect(() => two.build()).toThrow('tfc:anvil/b makes tfc:metal/rod/copper like tfc:anvil/a')
})

test('an unregistered item is refused', () => {
  expect(() =>
    base().recipe('tfc:anvil/x', { input: 'tfc:nope', output: 'tfc:metal/rod/copper' }).build(),
  ).toThrow('unknown item tfc:nope')
})

test('the schema still applies: an unknown family is refused', () => {
  expect(() =>
    base()
      .recipe('tfc:anvil/x', {
        input: 'tfc:metal/ingot/copper',
        output: 'tfc:metal/rod/copper',
        family: 'nope',
      })
      .build(),
  ).toThrow('unknown family nope')
})

test('manyRecipes adds n uniquely named recipes', () => {
  const d = manyRecipes(base(), 'batch', 65).build()
  expect(d.recipes).toHaveLength(65)
  expect(new Set(d.recipes.map((r) => r.output.item)).size).toBe(65)
})

test('manyRecipes makes the long page the compact-card tests scroll', () => {
  const d = manyRecipes(dataset(minimalDataset()), 'batch', 2).build()
  expect(d.families.slice(-2)).toEqual([
    { key: 'batch_0', name: { en: 'Batch 0' }, group: 'tool' },
    { key: 'batch_1', name: { en: 'Batch 1' }, group: 'tool' },
  ])
  expect(d.recipes.at(-1)).toEqual({
    id: 'test:batch_1',
    rules: ['hit_last'],
    tier: 1,
    input: { item: 'tfc:metal/ingot/copper', name: { en: 'Copper Ingot', ru: 'Медный слиток' } },
    output: { item: 'test:batch_1', name: { en: 'Batch 1' }, count: 1 },
    family: 'batch_1',
    metal: 'copper',
    group: 'tool',
  })
})
