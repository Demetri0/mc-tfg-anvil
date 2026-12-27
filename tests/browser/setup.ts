import '../../src/app.css'
import { page } from 'vitest/browser'
import { cleanup } from 'vitest-browser-svelte'
import { restoreStorage } from './support/block-storage'
import { resetDocument } from './support/document'
import { installNetwork, unexpectedRequests } from './support/network'
import { installFakeWakeLock, settleWakeLock } from './support/wake-lock'
import './support/matchers'

// github-buttons draws the star into a closed shadow root and asks api.github.com for the count; the fake keeps
// the closed shadow root (the menu's Tab-trap regression depends on it) and asks nothing.
vi.mock('github-buttons', () => ({
  render: (_options: unknown, done: (el: HTMLElement) => void) => {
    const host = document.createElement('span')
    host.style.cssText = 'display:inline-block;width:76px;height:28px'
    const link = document.createElement('a')
    link.href = 'https://github.com/'
    link.textContent = 'Star'
    host.attachShadow({ mode: 'closed' }).append(link)
    done(host)
  },
}))

const DESKTOP = [1280, 800] as const
await page.viewport(...DESKTOP)
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
/** what <body> holds before any test: the runner's own nodes */
const runnerNodes = new Set(document.body.children)

beforeEach(() => {
  localStorage.clear()
  installNetwork()
  installFakeWakeLock()
})

afterEach(async () => {
  // unmount first: vitest-browser-svelte would only do it in the next test's beforeEach, after the resets below
  cleanup()
  // a node the App moved to <body> (a drawer) outlives the unmount; it would cover the next test's page
  const leftovers = [...document.body.children].filter((el) => !runnerNodes.has(el))
  leftovers.forEach((el) => el.remove())
  const stray = [...unexpectedRequests()]
  await settleWakeLock()
  restoreStorage()
  // a style test sets the theme on <html>; the next test starts from the page's default
  delete document.documentElement.dataset.theme
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else delete (navigator as { clipboard?: unknown }).clipboard
  if (window.innerWidth !== DESKTOP[0] || window.innerHeight !== DESKTOP[1]) await page.viewport(...DESKTOP)
  resetDocument()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.scrollTo(0, 0)
  expect(stray, 'requests that no route answers').toEqual([])
  expect(
    leftovers.map((el) => el.outerHTML.slice(0, 80)),
    'nodes left in <body> after the App was unmounted',
  ).toEqual([])
})
