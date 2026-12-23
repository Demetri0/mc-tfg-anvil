import '../../src/app.css'
import { page } from 'vitest/browser'
import { restoreStorage } from './storage'

// a desktop-sized page; phone tests resize it themselves, and every test starts from this size again
const DESKTOP = [1280, 800] as const
await page.viewport(...DESKTOP)

beforeEach(() => localStorage.clear())

const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

afterEach(async () => {
  restoreStorage()
  // tests replace navigator.clipboard with a mock; put the real one (or none) back
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else delete (navigator as { clipboard?: unknown }).clipboard
  if (window.innerWidth !== DESKTOP[0] || window.innerHeight !== DESKTOP[1]) await page.viewport(...DESKTOP)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.scrollTo(0, 0)
})
