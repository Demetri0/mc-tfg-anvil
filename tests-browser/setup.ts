import '../src/app.css'
import { page } from 'vitest/browser'

// a desktop-sized page, like the jsdom suite assumed
await page.viewport(1280, 800)

afterEach(() => {
  vi.unstubAllGlobals()
  window.scrollTo(0, 0)
})
