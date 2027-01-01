import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { playwright } from '@vitest/browser-playwright'
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { defineConfig } from 'vitest/config'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

/** `vitest run --project unit` (either spelling), the one run whose slow mark is the unit budget. */
function onlyUnit(): boolean {
  const args = process.argv
  return args.some((a, i) => a === '--project=unit' || (a === '--project' && args[i + 1] === 'unit'))
}

/**
 * `npm run coverage` sets COVERAGE=1. Instrumentation slows every test about twofold, so in that run every cap is
 * multiplied by the same factor; the caps stay hang guards, and the normal run keeps 2 / 10 s.
 */
const capScale = process.env.COVERAGE ? 3 : 1

export default defineConfig({
  base: '/mc-tfg-anvil/',
  // the release shown in the footer; bumped with each deploy (see CHANGELOG.md)
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Watch only what the app is built from. exports/ holds the /kubejs export backups (~390,000 files) and alone
  // exhausts the system's file watchers (ENOSPC); the rest is build output, reports, docs, tooling and agent notes.
  // Vite already skips .git, node_modules and test-results. tests/ stays watched: Vitest's watch mode uses this server.
  server: {
    watch: {
      ignored: [
        '**/exports/**',
        '**/dist/**',
        '**/playwright-report/**',
        '**/docs/**',
        '**/tools/**',
        '**/legacy/**',
        '**/e2e/**',
        '**/scripts/**',
        '**/.github/**',
        '**/.claude/**',
        '**/.superpowers/**',
        '**/__pycache__/**',
      ],
    },
  },
  plugins: [
    svelte(),
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/lib/paraglide',
      // keep in step with the "paraglide" script in package.json (tests and checks compile with it)
      strategy: ['localStorage', 'preferredLanguage', 'baseLocale'],
      emitTsDeclarations: true,
    }),
  ],
  resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
  test: {
    globals: true,
    // Vitest 5 takes the slow threshold only globally: 500 ms when only the unit project runs, else the browser
    // project's 1500 ms (500 would mark most browser tests, so a run that includes them could not use the mark)
    slowTestThreshold: (onlyUnit() ? 500 : 1500) * capScale,
    // v8 coverage of the unit run and the Chromium browser run (`npm run coverage`); v8 cannot measure Firefox
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: ['src/lib/paraglide/**'],
      reporter: ['text-summary', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      // a little under the measured 97.2 / 90.7 / 98.1 / 97.9, so a change cannot drop coverage unnoticed
      thresholds: { statements: 95, branches: 88, functions: 95, lines: 95 },
    },
    projects: [
      {
        // pure logic: solver, data, links. Runs in Node, no DOM.
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
          testTimeout: 2000 * capScale,
          // its own worker count needs its own group: the unit run first, then the browser run
          sequence: { groupOrder: 0 },
        },
      },
      {
        // components and browser APIs (storage, theme, wake lock, locale) in real Chromium and Firefox
        extends: true,
        test: {
          name: 'browser',
          testTimeout: 10_000 * capScale,
          // Each worker is a tab, and every tab of a browser is driven through one Playwright connection, so
          // each click waits its turn. The default (half the cores: 12 tabs per browser on 24 cores) made
          // a nine-click Firefox flow, under 1 s alone, take 9–10 s; 6 tabs keep it under 4 s for 13 s more in all.
          // A 4-core CI runner stays at its default of 2.
          maxWorkers: Math.min(6, Math.max(1, Math.floor(availableParallelism() / 2))),
          sequence: { groupOrder: 1 },
          setupFiles: ['tests/browser/setup.ts'],
          include: ['tests/browser/**/*.test.ts'],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            screenshotFailures: false,
            instances: [{ browser: 'chromium' }, { browser: 'firefox' }],
          },
        },
      },
    ],
  },
})
