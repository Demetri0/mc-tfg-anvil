import { currentLocale } from '../../../src/lib/i18n/locale'
import { m } from '../../../src/lib/paraglide/messages.js'

/** a first visit (nothing stored) from a browser with these languages; Paraglide reads both on every call */
function firstVisit(languages: string[]) {
  localStorage.clear()
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
}

afterEach(() => vi.restoreAllMocks())

test('a russian browser gets russian', () => {
  firstVisit(['ru-RU', 'en'])
  expect(currentLocale()).toBe('ru')
})

test('any other browser language gets english', () => {
  firstVisit(['de-DE'])
  expect(currentLocale()).toBe('en')
})

test('russian plural forms of the hit count', () => {
  firstVisit(['ru'])
  expect([1, 3, 5, 21, 12].map((count) => m.hits_count({ count }, { locale: 'ru' }))).toEqual([
    '1 удар',
    '3 удара',
    '5 ударов',
    '21 удар',
    '12 ударов',
  ])
})

test('english plural forms of the hit count', () => {
  firstVisit(['en'])
  expect([1, 5].map((count) => m.hits_count({ count }, { locale: 'en' }))).toEqual(['1 hit', '5 hits'])
})
