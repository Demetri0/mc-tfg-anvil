import js from '@eslint/js'
import svelte from 'eslint-plugin-svelte'
import globals from 'globals'
import ts from 'typescript-eslint'
import svelteConfig from './svelte.config.js'
import arch from './eslint.arch.js'
import tests from './eslint.tests.js'

export default ts.config(
  {
    ignores: [
      'dist/',
      'legacy/',
      'node_modules/',
      // the local /kubejs export backups (~400,000 files): walking them alone took lint from 8 s to 26-40 s
      'exports/',
      'src/lib/paraglide/',
      'test-results/',
      'coverage/',
      'playwright-report/',
      '.superpowers/',
      '.claude/worktrees/',
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        extraFileExtensions: ['.svelte'],
        parser: ts.parser,
        svelteConfig,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },
  ...arch,
  ...tests,
)
