import { matchDoc } from '../../../src/lib/core/search'

/** score of an item with these names only */
const score = (q: string, ...names: string[]) => matchDoc(q, { names, metals: [], extra: [] }).score
/** matching items, best first; ties keep the list's order */
function rank<T>(list: readonly T[], q: string, doc: (x: T) => { names: string[]; extra?: string[] }): T[] {
  return list
    .map((x, i) => {
      const d = doc(x)
      return [x, matchDoc(q, { names: d.names, metals: [], extra: d.extra ?? [] }).score, i] as const
    })
    .filter((e) => e[1] > 0)
    .sort((a, b) => b[1] - a[1] || a[2] - b[2])
    .map((e) => e[0])
}

const items = ['Pickaxe Head', 'Pick', 'Pickaxe', 'Refined Iron Bloom', 'кирка, медь', 'Ёлка', 'Sheet']
const f = (x: string) => ({ names: [x] })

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

test('an empty query matches everything', () => {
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
  expect(rank(list, 'ta', (x) => ({ names: [x.n], extra: [x.id] }))[0]!.n).toBe('Tree Tap')
})

describe('matchDoc: ranking whole items', () => {
  const doc = (names: string[], metals: string[][] = [], extra: string[] = []) => ({ names, metals, extra })
  const order = (q: string, docs: Record<string, ReturnType<typeof doc>>) =>
    Object.entries(docs)
      .map(([k, d]) => [k, matchDoc(q, d).score] as const)
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k)

  test('a name that is the query beats a longer name that contains it', () => {
    expect(order('rod', { long: doc(['Long Rod']), rod: doc(['Rod']) })).toEqual(['rod', 'long'])
  })

  test('the item named by a word form beats other items that merely contain the word', () => {
    // real data: "кирка" listed the mattock and the prospector's pick before the pickaxe itself
    expect(
      order('наконечник кирки', {
        mattock: doc(['Кирка-мотыга']),
        pickaxe: doc(['Наконечник кирки']),
      })[0],
    ).toBe('pickaxe')
  })

  test('a name that starts with the query beats one that has it later', () => {
    expect(order('axe', { pick: doc(['Pickaxe Head']), axe: doc(['Axe Head']) })).toEqual(['axe', 'pick'])
  })

  test('a match in the name beats a match in a metal, and a metal beats the extra words', () => {
    expect(
      order('copper', {
        ingot: doc(['Copper Ingot']),
        blade: doc(['Sword Blade'], [['Copper']]),
        tap: doc(['Tree Tap'], [], ['Copper Ingot']),
      }),
    ).toEqual(['ingot', 'blade', 'tap'])
  })

  test('every query word must match somewhere', () => {
    expect(matchDoc('bronze rod', doc(['Rod'], [['Copper']])).score).toBe(0)
    expect(matchDoc('bronze rod', doc(['Rod'], [['Copper'], ['Bronze']])).score).toBeGreaterThan(0)
  })

  test('the metal the query names is reported', () => {
    const d = doc(
      ['Кирка'],
      [
        ['Copper', 'медь'],
        ['Bronze', 'бронза'],
      ],
    )
    expect(matchDoc('бронзовая кирка', d).metal).toBe(1)
    expect(matchDoc('медь кирка', d).metal).toBe(0)
    expect(matchDoc('кирка', d).metal).toBe(-1)
  })

  test('initials still work', () => {
    expect(matchDoc('rib', doc(['Refined Iron Bloom'])).score).toBeGreaterThan(0)
  })
})

describe('Russian word forms meet', () => {
  test.each([
    ['стержни', 'стержень'],
    ['слитки', 'слиток'],
    ['клещи', 'клещей'],
    ['латунный', 'латунь'],
    ['свинцовый', 'свинец'],
    ['двойные', 'двойной'],
    ['нож', 'ножа'],
    ['пластины', 'пластина'],
  ])('%s ~ %s', (a, b) => {
    expect(score(a, b)).toBeGreaterThanOrEqual(95)
  })

  test.each(['Поножи', 'Ножницы'])('"нож" is a form of "ножа", not of "%s"', (other) => {
    expect(score('нож', other)).toBeLessThan(score('нож', 'Ножа'))
  })
})

test('a swap of two neighbouring letters is one typo: "мендый" finds "медный"', () => {
  expect(score('мендый', 'Медный топор')).toBeGreaterThan(0)
})
