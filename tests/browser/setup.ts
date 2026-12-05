import '../../src/app.css'
import { page } from 'vitest/browser'
import { restoreStorage } from './storage'

// a desktop-sized page; phone tests resize it themselves
await page.viewport(1280, 800)

beforeEach(() => localStorage.clear())

afterEach(() => {
  restoreStorage()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.scrollTo(0, 0)
})
