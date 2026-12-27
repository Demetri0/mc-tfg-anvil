import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { playwright } from '@vitest/browser-playwright'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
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
    // Vitest 5 reports slow tests globally; combined runs use the stricter unit budget.
    slowTestThreshold: process.argv.some((arg) => arg === 'browser' || arg === '--project=browser')
      ? 1500
      : 500,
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
          // beside 23 other tabs a Firefox test ran 4x slower and broke the cap, and Firefox ran out of memory once at 6;
          // 4 stays green (54 s here against 45 s at 6). A CI runner has 4 cores, so it ran fewer anyway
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
