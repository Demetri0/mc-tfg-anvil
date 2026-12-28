import { searchIndex, searchView } from '../../../../src/lib/data/view/search'
import { pickerDataset } from '../../../fixtures/datasets'
import type { Page } from '../../../../src/lib/data/select'

const d = pickerDataset()
const copper = 'tfc:anvil/copper_pickaxe_head'
const bronze = 'tfc:anvil/bronze_pickaxe_head'
const other = 'afc:anvil/tree_tap'
const view = (
  query: string,
  page: Page = { kind: 'other', metal: undefined },
  favourites: string[] = [],
  recent: string[] = [],
) => searchView(searchIndex(d, 'en'), d, query, { page, favourites, recent, locale: 'en' })

test('the search index is cached by frozen dataset and locale', () => {
  expect(searchIndex(d, 'en')).toBe(searchIndex(d, 'en'))
  expect(searchIndex(d, 'ru')).not.toBe(searchIndex(d, 'en'))
  expect(searchIndex(pickerDataset(), 'en')).not.toBe(searchIndex(d, 'en'))
})

test('empty search lists favourites then recent without duplicate goals', () => {
  const result = view('', { kind: 'other', metal: undefined }, [copper], [other, copper, bronze, 'missing'])
  expect(result.rows.map((r) => r.goal.id)).toEqual([copper, other, bronze])
  expect(result.recentFrom).toBe(1)
  expect(result.metals).toEqual([])
  expect(view('', { kind: 'other', metal: undefined }, [], [other]).recentFrom).toBe(0)
  expect(view('', { kind: 'other', metal: undefined }, [copper], []).recentFrom).toBeNull()
})

test('exact matches precede relaxation and relaxed results report the dropped word', () => {
  const exact = view('pickaxe')
  expect(exact.rows[0]!.goal.id).toBe(copper)
  expect(exact.without).toBeUndefined()
  const relaxed = view('pickaxe zzzzz')
  expect(relaxed.rows.map((r) => r.goal.id)).toEqual(exact.rows.map((r) => r.goal.id))
  expect(relaxed.without).toBe('zzzzz')
})

test('metal pages are offered while typing and only a metal page supplies the browsed preference', () => {
  expect(view('copper').metals.map((m) => m.key)).toEqual(['copper'])
  expect(view('pickaxe', { kind: 'metal', metal: 'bronze' }).rows[0]!.goal.id).toBe(bronze)
  expect(view('pickaxe', { kind: 'fav', metal: 'bronze' }).rows[0]!.goal.id).toBe(copper)
  const row = view('pickaxe').rows[0]!
  expect(row.title).toBe('Copper Pickaxe Head')
  expect(row.metalNote).toBeUndefined()
  expect(row.from).toEqual({ kind: 'input', input: 'Copper Ingot' })
  expect(row.metals).toBe(2)
})
