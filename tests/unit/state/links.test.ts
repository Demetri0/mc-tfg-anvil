import { createNav } from '../../../src/lib/state/nav.svelte'
import { createAppState } from '../../../src/lib/state/app-state.svelte'
import { applyLink, linkOf } from '../../../src/lib/state/links'
import { buildHash, parseHash } from '../../../src/lib/share'
import { chainDataset } from '../../fixtures/datasets'

/** createAppState() without a window keeps everything in memory */
const fresh = () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  return app
}

test.each([
  ['#/m/andesite?seed=1', { metal: 'andesite', group: 'tool' }, '#/m/wrought_iron?seed=1'],
  [
    '#/r/tfc:anvil/wrought_iron_from_bloom?seed=1',
    { selected: 'recipe:tfc:anvil/wrought_iron_from_bloom', metal: 'wrought_iron', group: 'tool' },
    '#/r/tfc:anvil/wrought_iron_from_bloom?seed=1',
  ],
  [
    '#/r/tfc:welding/wrought_iron_chestplate?seed=1',
    { selected: 'family:chestplate', metal: 'wrought_iron', group: 'tool' },
    '#/r/tfc:welding/wrought_iron_chestplate?seed=1',
  ],
] as const)('%s opens its page, and its address is written back canonically', (hash, ui, canonical) => {
  const app = fresh()
  const d = chainDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  expect(applyLink(app, nav, parseHash(hash), d)).toEqual({ kind: 'ok' })
  expect(app.ui).toMatchObject(ui)
  expect(buildHash(linkOf(nav, '1'))).toBe(canonical)
})

test('unknown via ids are dropped', () => {
  const app = fresh()
  const d = chainDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  applyLink(
    app,
    nav,
    parseHash(
      '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=1&n=20&via=tfc:anvil/wrought_iron_rod,tfc:anvil/nope,tfc:anvil/wrought_iron_plate',
    ),
    d,
  )
  expect(nav.options).toEqual({ quantity: 20, via: ['tfc:anvil/wrought_iron_rod'] })
})

test('an address without n or via resets them', () => {
  const app = fresh()
  const d = chainDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  applyLink(
    app,
    nav,
    parseHash('#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=1&n=20&via=tfc:anvil/wrought_iron_rod'),
    d,
  )
  applyLink(app, nav, parseHash('#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=1'), d)
  expect(nav.options).toEqual({ quantity: 1, via: [] })
})

test('a Favourites address keeps the page and the goal metal', () => {
  const app = fresh()
  const d = chainDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  applyLink(app, nav, parseHash('#/fav?seed=1'), d)
  expect(buildHash(linkOf(nav, '1'))).toBe('#/fav?seed=1')
  applyLink(app, nav, { route: 'calculator', fav: true, recipeId: 'tfc:anvil/wrought_iron_plate' }, d)
  expect(app.ui).toMatchObject({ group: 'fav', metal: 'wrought_iron' })
  expect(buildHash(linkOf(nav, '1'))).toBe('#/r/tfc:anvil/wrought_iron_plate?seed=1&at=fav')
})

test('an unknown recipe changes neither seed, page nor chain', () => {
  // Regression: an unknown recipe kept the old selection under the link's new seed.
  const app = fresh()
  const d = chainDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  applyLink(app, nav, parseHash('#/r/tfc:anvil/wrought_iron_plate?seed=1&n=3'), d)
  const ui = JSON.parse(JSON.stringify(app.ui))
  const chain = JSON.parse(JSON.stringify(nav.options))
  expect(applyLink(app, nav, parseHash('#/r/tfc:anvil/nope?seed=777&at=other'), d)).toEqual({
    kind: 'unavailable',
    recipeId: 'tfc:anvil/nope',
  })
  expect(app.seed?.input).toBe('1')
  expect(app.ui).toEqual(ui)
  expect(nav.options).toEqual(chain)
  expect(nav.unavailable).toBe('tfc:anvil/nope')
})
