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

test('russian plural forms of the weld count', () => {
  firstVisit(['ru'])
  expect([1, 3, 5, 21, 12].map((count) => m.chain_welds({ count }, { locale: 'ru' }))).toEqual([
    '1 сварка',
    '3 сварки',
    '5 сварок',
    '21 сварка',
    '12 сварок',
  ])
})

test('english plural forms of the weld count', () => {
  firstVisit(['en'])
  expect([1, 5].map((count) => m.chain_welds({ count }, { locale: 'en' }))).toEqual(['1 weld', '5 welds'])
})
