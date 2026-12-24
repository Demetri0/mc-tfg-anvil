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
  // exports/ holds the local /kubejs export backups (~390,000 files): watching them exhausts the system's file
  // watchers (ENOSPC). tools/ and legacy/ are never part of the app either.
  server: { watch: { ignored: ['**/exports/**', '**/tools/**', '**/legacy/**'] } },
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
    projects: [
      {
        // pure logic: solver, data, links. Runs in Node, no DOM.
        extends: true,
        test: { name: 'unit', environment: 'node', include: ['tests/unit/**/*.test.ts'] },
      },
      {
        // components and browser APIs (storage, theme, wake lock, locale) in real Chromium and Firefox
        extends: true,
        test: {
          name: 'browser',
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
