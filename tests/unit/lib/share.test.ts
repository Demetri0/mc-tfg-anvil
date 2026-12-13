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

describe('every screen has an address', () => {
  test('a metal page with nothing chosen', () => {
    const h = buildHash({ seed: '1', metal: 'bronze' })
    expect(h).toBe('#/m/bronze?seed=1')
    expect(parseHash(h)).toEqual({ route: 'calculator', seed: '1', metal: 'bronze' })
  })

  test('a metal page keeping an item it does not make', () => {
    const h = buildHash({ seed: '1', metal: 'copper', item: 'helmet' })
    expect(h).toBe('#/m/copper?seed=1&item=helmet')
    expect(parseHash(h)).toEqual({ route: 'calculator', seed: '1', metal: 'copper', item: 'helmet' })
  })

  test('the Other page', () => {
    const h = buildHash({ seed: '1', other: true })
    expect(h).toBe('#/other?seed=1')
    expect(parseHash(h)).toEqual({ route: 'calculator', seed: '1', other: true })
  })

  test('a recipe browsed from another page says where', () => {
    const at = buildHash({ recipeId: 'tfc:anvil/x', seed: '1', metal: 'bronze' })
    expect(at).toBe('#/r/tfc:anvil/x?seed=1&at=bronze')
    expect(parseHash(at)).toEqual({
      route: 'calculator',
      recipeId: 'tfc:anvil/x',
      seed: '1',
      metal: 'bronze',
    })
    const other = buildHash({ recipeId: 'tfc:anvil/x', seed: '1', other: true })
    expect(other).toBe('#/r/tfc:anvil/x?seed=1&at=other')
    expect(parseHash(other)).toEqual({ route: 'calculator', recipeId: 'tfc:anvil/x', seed: '1', other: true })
  })

  test('a seed alone', () => {
    expect(buildHash({ seed: 'my world' })).toBe('#/?seed=my%20world')
    expect(parseHash('#/?seed=my%20world')).toEqual({ route: 'calculator', seed: 'my world' })
  })

  test('bad metal and item keys are ignored', () => {
    expect(parseHash('#/m/Not%20a%20key?seed=1')).toEqual({ route: 'calculator', seed: '1' })
    expect(parseHash('#/m/copper?item=<b>')).toEqual({ route: 'calculator', metal: 'copper' })
  })
})

test('quantity and producer ids round-trip', () => {
  const link = {
    recipeId: 'tfc:anvil/wrought_iron_bolt_from_rod',
    seed: '1',
    quantity: 20,
    via: ['tfc:anvil/wrought_iron_rod'],
  }
  expect(parseHash(buildHash(link))).toEqual({ route: 'calculator', ...link })
  expect(buildHash(link)).toContain('&via=tfc%3Aanvil%2Fwrought_iron_rod')
})
test.each(['0', '-3', 'abc', '100000', '1000', '1.5'])('bad n=%s is ignored', (n) => {
  expect(parseHash(`#/r/tfc:anvil/x?n=${n}`).quantity).toBeUndefined()
})
test('default quantity and empty variants are omitted', () => {
  expect(buildHash({ recipeId: 'tfc:anvil/x', quantity: 1, via: [] })).toBe('#/r/tfc:anvil/x')
  expect(parseHash('#/r/tfc:anvil/x?n=999&via=bad,tfc%3Aanvil%2Fx').via).toEqual(['tfc:anvil/x'])
  expect(parseHash('#/r/tfc:anvil/x?n=999').quantity).toBe(999)
})

test('favourites page and recipes round-trip', () => {
  for (const recipeId of [undefined, 'tfc:anvil/x']) {
    const link = { fav: true, seed: '1', ...(recipeId ? { recipeId } : {}) }
    expect(buildHash(link)).toBe(recipeId ? '#/r/tfc:anvil/x?seed=1&at=fav' : '#/fav?seed=1')
    expect(parseHash(buildHash(link))).toEqual({ route: 'calculator', ...link })
  }
})
