/** Puts back what the App changes on the document itself. */
const lang = document.documentElement.lang
const title = document.title

export function resetDocument(): void {
  delete document.documentElement.dataset.theme
  document.documentElement.lang = lang
  document.title = title
  history.replaceState(null, '', location.pathname + location.search)
}
