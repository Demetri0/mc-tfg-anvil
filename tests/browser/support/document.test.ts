import { resetDocument } from './document'

test('resetDocument removes the theme and restores the language, title and hash', () => {
  const before = { lang: document.documentElement.lang, title: document.title }
  document.documentElement.dataset.theme = 'dark'
  document.documentElement.lang = 'ru'
  document.title = 'changed'
  history.replaceState(null, '', '#/fav')
  resetDocument()
  expect(document.documentElement.dataset.theme).toBeUndefined()
  expect({ lang: document.documentElement.lang, title: document.title }).toEqual(before)
  expect(location.hash).toBe('')
})
