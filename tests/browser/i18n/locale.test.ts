import { currentLocale } from '../../../src/lib/i18n/locale'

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
