import { defineConfig, devices } from '@playwright/test'

/** Screenshots (D6): only with PW_VISUAL=1, in the pinned Playwright container (scripts/visual.sh). */
const visual = {
  name: 'visual',
  testMatch: /visual\.spec\.ts/,
  use: { ...devices['Desktop Chrome'] },
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  expect: { toHaveScreenshot: { animations: 'disabled' as const, caret: 'hide' as const } },
}

/** Runs against the production build (`npm run build` first) served by `vite preview`. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 30_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: 'http://localhost:4173/mc-tfg-anvil/', screenshot: 'off', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/mc-tfg-anvil/',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'phone',
      use: { ...devices['Pixel 5'], viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
      grepInvert: /@desktop/,
      testIgnore: /visual\.spec\.ts/,
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
      grepInvert: /@phone/,
      testIgnore: /visual\.spec\.ts/,
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } },
      grepInvert: /@phone/,
      testIgnore: /visual\.spec\.ts/,
    },
    ...(process.env.PW_VISUAL === '1' ? [visual] : []),
  ],
})
