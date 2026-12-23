import { m } from '../../../src/lib/paraglide/messages.js'

test('weld counts pluralize in both languages', () => {
  expect([1, 3, 5, 21, 12].map((count) => m.chain_welds({ count }, { locale: 'ru' }))).toEqual([
    '1 сварка',
    '3 сварки',
    '5 сварок',
    '21 сварка',
    '12 сварок',
  ])
  expect([1, 5].map((count) => m.chain_welds({ count }, { locale: 'en' }))).toEqual(['1 weld', '5 welds'])
})

test('forging counts in variants pluralize in both languages', () => {
  expect(m.chain_variant({ input: 'Ingot', forgings: 1, perRun: 2 }, { locale: 'en' })).toContain('1 forging')
  expect(m.chain_variant({ input: 'Ingot', forgings: 8, perRun: 2 }, { locale: 'en' })).toContain(
    '8 forgings',
  )
  for (const [count, word] of [
    [1, 'ковка'],
    [2, 'ковки'],
    [8, 'ковок'],
    [21, 'ковка'],
  ] as const) {
    expect(m.chain_variant({ input: '', forgings: count, perRun: 1 }, { locale: 'ru' })).toContain(
      `${count} ${word}`,
    )
  }
})

test('spare messages pluralize in both languages', () => {
  expect(m.chain_spare({ count: 1, item: 'Bolt' }, { locale: 'en' })).toBe('1 spare: Bolt')
  expect(m.chain_spare({ count: 2, item: 'Bolt' }, { locale: 'en' })).toBe('2 spares: Bolt')
  for (const [count, word] of [
    [1, 'Лишняя'],
    [2, 'Лишние'],
    [5, 'Лишних'],
    [21, 'Лишняя'],
  ] as const) {
    expect(m.chain_spare({ count, item: '' }, { locale: 'ru' })).toBe(`${word}: ${count} шт. `)
  }
})
