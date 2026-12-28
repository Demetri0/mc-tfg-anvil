import { metalNavView } from '../../../../src/lib/data/view/metals'
import { mainMetalsDataset, minimalDataset } from '../../../fixtures/datasets'

test('Main keeps the open non-main metal in dataset browse order', () => {
  const d = mainMetalsDataset()
  const main = metalNavView(d, { kind: 'metal', metal: 'bronze' }, true, [])
  expect(main.showSwitch).toBe(true)
  expect(main.metals.map((x) => [x.metal.key, x.current])).toEqual([
    ['copper', false],
    ['bronze', true],
    ['tin', false],
  ])
  expect(
    metalNavView(d, { kind: 'other', metal: undefined }, true, []).metals.map((x) => x.metal.key),
  ).toEqual(['copper', 'tin'])
  expect(
    metalNavView(d, { kind: 'other', metal: undefined }, false, []).metals.map((x) => x.metal.key),
  ).toEqual(['copper', 'bronze', 'tin'])
})

test('counts ignore unknown favourites and current flags name the page', () => {
  const d = minimalDataset()
  const view = metalNavView(d, { kind: 'fav', metal: undefined }, true, [d.recipes[0]!.id, 'missing'])
  expect(view.showSwitch).toBe(false)
  expect(view.favourites).toEqual({ count: 1, current: true })
  expect(view.other).toEqual({ count: 1, current: false })
  expect(metalNavView(d, { kind: 'other', metal: undefined }, true, []).other.current).toBe(true)
})
