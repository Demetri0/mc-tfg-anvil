import { rank, score } from '../../src/lib/core/search'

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
