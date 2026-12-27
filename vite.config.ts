import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { playwright } from '@vitest/browser-playwright'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

/** `vitest run --project unit` (either spelling), the one run whose slow mark is the unit budget. */
function onlyUnit(): boolean {
  const args = process.argv
  return args.some((a, i) => a === '--project=unit' || (a === '--project' && args[i + 1] === 'unit'))
}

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
    slowTestThreshold: onlyUnit() ? 500 : 1500,
    projects: [
      {
        // pure logic: solver, data, links. Runs in Node, no DOM.
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
          testTimeout: 2000,
        },
      },
      {
        // components and browser APIs (storage, theme, wake lock, locale) in real Chromium and Firefox
        extends: true,
        test: {
          name: 'browser',
          testTimeout: 5000,
          // one limit for both browsers. More workers are faster but slow each test: at 8 (39 s) a Firefox test took
          // 4.5 s against its 5 s cap, at 12 some broke it; at 4 (54 s) the slowest takes 1.8 s
          maxWorkers: 4,
          // a project with its own maxWorkers runs as its own group, after the unit tests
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
