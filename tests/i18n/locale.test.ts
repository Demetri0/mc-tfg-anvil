async function freshRuntime(languages: string[]) {
  vi.resetModules()
  localStorage.clear()
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
  const locale = await import('../../src/lib/i18n/locale')
  const { m } = await import('../../src/lib/paraglide/messages.js')
  return { ...locale, m }
}

afterEach(() => vi.restoreAllMocks())

test('a russian browser gets russian', async () => {
  const { currentLocale } = await freshRuntime(['ru-RU', 'en'])
  expect(currentLocale()).toBe('ru')
})

test('any other browser language gets english', async () => {
  const { currentLocale } = await freshRuntime(['de-DE'])
  expect(currentLocale()).toBe('en')
})

test('russian plural forms of the hit count', async () => {
  const { m } = await freshRuntime(['ru'])
  expect([1, 3, 5, 21, 12].map((count) => m.hits_count({ count }, { locale: 'ru' }))).toEqual([
    '1 удар',
    '3 удара',
    '5 ударов',
    '21 удар',
    '12 ударов',
  ])
})

test('english plural forms of the hit count', async () => {
  const { m } = await freshRuntime(['en'])
  expect([1, 5].map((count) => m.hits_count({ count }, { locale: 'en' }))).toEqual(['1 hit', '5 hits'])
})
