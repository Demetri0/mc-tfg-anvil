import { rank, score } from '../../../src/lib/core/search'

const items = ['Pickaxe Head', 'Pick', 'Pickaxe', 'Refined Iron Bloom', 'кирка, медь', 'Ёлка', 'Sheet']
const f = (x: string) => [x]

test('exact word beats prefix, and prefix beats substring', () => {
  expect(score('pick', 'Pick')).toBeGreaterThan(score('pick', 'Pickaxe'))
  expect(score('pick', 'Pickaxe')).toBeGreaterThan(score('ick', 'Pickaxe'))
  expect(score('ick', 'Pickaxe')).toBeGreaterThan(0)
})

test('a small typo still matches', () => {
  expect(rank(items, 'pikaxe', f)).toContain('Pickaxe Head')
})

test('initials match', () => {
  expect(rank(items, 'rib', f)[0]).toBe('Refined Iron Bloom')
})

test('russian names match', () => {
  expect(rank(items, 'кирка', f)).toEqual(['кирка, медь'])
})

test('ё and е are the same letter', () => {
  expect(rank(items, 'елка', f)).toEqual(['Ёлка'])
})

test('an empty query keeps the original order', () => {
  expect(rank(items, '  ', f)).toEqual(items)
})

test('no match gives an empty list', () => {
  expect(rank(items, 'zzzz', f)).toEqual([])
})

test('every query word must match', () => {
  expect(rank(items, 'pickaxe head', f)).toEqual(['Pickaxe Head'])
})

test('russian adjectives match the metal noun by stem', () => {
  expect(score('медный', 'Медь')).toBeGreaterThan(0)
  expect(score('железная', 'кованое железо')).toBeGreaterThan(0)
  expect(score('бронзовая', 'бронза')).toBeGreaterThan(0)
  expect(score('стальной', 'сталь')).toBeGreaterThan(0)
  expect(score('оловянный', 'олово')).toBeGreaterThan(0)
})

test('a stem match ranks below an exact word', () => {
  expect(score('медь', 'медь')).toBeGreaterThan(score('медный', 'медь'))
})

test('stems are not used for english words', () => {
  expect(score('pike', 'Pick')).toBe(0)
})

test('unrelated russian words with a short shared start do not match', () => {
  expect(score('медведь', 'медь')).toBe(0)
})

test('recipe ids do not count as initials', () => {
  // Regression (review M-1): "ta" put tfc:anvil/... ids (initials t-a) above "Tree Tap".
  const list = [
    { n: 'Blowpipe', id: 'tfc:anvil/blowpipe' },
    { n: 'Tree Tap', id: 'afc:anvil/tree_tap' },
  ]
  expect(rank(list, 'ta', (x) => [x.n, x.id])[0]!.n).toBe('Tree Tap')
})
