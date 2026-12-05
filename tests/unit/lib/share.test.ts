import { buildHash, parseHash } from '../../../src/lib/share'

test('a recipe and seed make a readable link', () => {
  expect(buildHash({ recipeId: 'tfc:anvil/copper_axe_head', seed: '-7347267541319917241' })).toBe(
    '#/r/tfc:anvil/copper_axe_head?seed=-7347267541319917241',
  )
})

test('text seeds and custom rules are encoded', () => {
  const h = buildHash({ recipeId: 'tfc:anvil/x', seed: 'my world', rules: ['hit_last', 'draw_not_last'] })
  expect(h).toBe('#/r/tfc:anvil/x?seed=my%20world&rules=hit_last,draw_not_last')
  expect(parseHash(h)).toEqual({
    route: 'calculator',
    recipeId: 'tfc:anvil/x',
    seed: 'my world',
    rules: ['hit_last', 'draw_not_last'],
  })
})

test('links round-trip', () => {
  const link = { recipeId: 'gtceu:anvil/steel_plate', seed: '12345' }
  expect(parseHash(buildHash(link))).toEqual({ route: 'calculator', ...link })
})

test('the welcome and plain calculator hashes still work', () => {
  expect(parseHash('#/welcome')).toEqual({ route: 'welcome' })
  expect(parseHash('#/')).toEqual({ route: 'calculator' })
  expect(parseHash('')).toEqual({ route: 'calculator' })
})

test('garbage in the hash is ignored', () => {
  expect(parseHash('#/r/not an id?seed=')).toEqual({ route: 'calculator' })
  expect(parseHash('#/r/tfc:anvil/x?rules=twist_last')).toEqual({
    route: 'calculator',
    recipeId: 'tfc:anvil/x',
    rules: [],
  })
})

test('a custom recipe without rules keeps an empty rules marker', () => {
  const h = buildHash({ recipeId: 'tfc:anvil/mine', seed: '1', rules: [] })
  expect(h).toBe('#/r/tfc:anvil/mine?seed=1&rules=')
  expect(parseHash(h).rules).toEqual([])
})
