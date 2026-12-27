import { recentGoals } from '../../../src/lib/prefs'
import { blockStorage } from '../support/block-storage'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `tfc:anvil/r${i}`)

test('recent items keep the eight newest, newest first', () => {
  for (const id of ids(10)) recentGoals.add(id)
  expect(recentGoals.get()).toEqual(ids(10).slice(2).reverse())
})

test('reopening a recent item moves it to the front without a duplicate', () => {
  for (const id of ids(3)) recentGoals.add(id)
  recentGoals.add('tfc:anvil/r0')
  expect(recentGoals.get()).toEqual(['tfc:anvil/r0', 'tfc:anvil/r2', 'tfc:anvil/r1'])
})

test('a stored list longer than eight shows its first eight', () => {
  localStorage.setItem(recentGoals.key, JSON.stringify(ids(12)))
  expect(recentGoals.get()).toEqual(ids(8))
})

test.each([
  ['not JSON', '{'],
  ['not a list', '{"a":1}'],
  ['no strings', '[1,null]'],
])('a malformed stored list (%s) counts as empty', (_what, raw) => {
  localStorage.setItem(recentGoals.key, raw)
  expect(recentGoals.get()).toEqual([])
})

test('with storage blocked nothing is remembered and nothing throws', () => {
  blockStorage()
  recentGoals.add('tfc:anvil/r0')
  expect(recentGoals.get()).toEqual([])
})
