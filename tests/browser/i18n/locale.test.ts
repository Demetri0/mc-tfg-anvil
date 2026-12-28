import { currentLocale } from '../../../src/lib/i18n/locale'
import { getLocale, overwriteGetLocale } from '../../../src/lib/paraglide/runtime.js'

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

test('a locale the app does not have falls back to english', () => {
  const real = getLocale
  // Paraglide itself rejects an unknown stored value, so the runtime is overwritten to answer a locale outside LOCALES
  overwriteGetLocale(() => 'de' as never)
  try {
    expect(currentLocale()).toBe('en')
  } finally {
    overwriteGetLocale(real)
  }
})
