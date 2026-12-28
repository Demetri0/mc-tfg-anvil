import { metalNote } from '../../../../src/lib/data/view/names'

test('the metal note is omitted when the localized title already names the metal', () => {
  const metal = { en: 'Steel' }
  expect(metalNote({ en: 'STEEL Ingot' }, metal, 'en')).toBeUndefined()
  expect(metalNote({ en: 'STEEL' }, metal, 'ru')).toBeUndefined()
  expect(metalNote({ en: 'Ingot' }, metal, 'en')).toBe('Steel')
  expect(metalNote({ en: 'Ingot' }, undefined, 'en')).toBeUndefined()
})
