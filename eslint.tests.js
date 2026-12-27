import vitest from '@vitest/eslint-plugin'
import playwright from 'eslint-plugin-playwright'

/** Files the strict blocks skip until their migration task moves them; Task 18 deletes this list. */
const LEGACY = ['tests/browser/ui/**', 'tests/browser/state/seeds.test.ts', 'e2e/flow.spec.ts']

/** tests/README.md A3: elements with no role or name a user perceives; `chain` until D4, `chip` until D1 and D2 */
const TESTIDS = [
  'chain-step',
  'card-compact',
  'compact-step',
  'compact-target',
  'ruler-target',
  'ruler-current',
  'github-stars',
  'chain',
  'chip',
]
const testidRule = {
  selector: `CallExpression[callee.property.name='getByTestId'] > Literal:not([value=/^(${TESTIDS.join('|')})$/])`,
  message: 'Find it by role, label or text (tests/README.md A3); this test id is not on the allowlist.',
}
const timeout = 'No raised timeouts: make the test faster (tests/README.md A12).'
const noRaisedTimeouts = [
  { selector: 'CallExpression[callee.name=/^(test|it)$/][arguments.length=3]', message: timeout },
  { selector: "CallExpression[callee.callee.property.name='each'][arguments.length=3]", message: timeout },
  {
    selector:
      "CallExpression[callee.name=/^(test|it|describe)$/] > ObjectExpression > Property[key.name='timeout']",
    message: timeout,
  },
  {
    selector:
      "CallExpression[callee.object.name='expect'][callee.property.name=/^(poll|element)$/] > ObjectExpression > Property[key.name='timeout']",
    message: timeout,
  },
  { selector: "CallExpression[callee.object.name='vi'][callee.property.name='setConfig']", message: timeout },
]
const browserSyntax = [
  ...noRaisedTimeouts,
  {
    selector:
      "CallExpression[callee.object.name='vi'][callee.property.name='stubGlobal'][arguments.0.value='fetch']",
    message: 'Route the network with Setup.network or routeNetwork() (tests/README.md A8).',
  },
  {
    selector: "CallExpression[callee.object.name='vi'][callee.property.name='mock']",
    message: 'Do not mock app modules; setup.ts provides the browser fakes (tests/README.md A9).',
  },
]
const uiSyntax = [
  ...browserSyntax,
  testidRule,
  {
    selector: 'CallExpression[callee.property.name=/^(querySelector|querySelectorAll|closest)$/]',
    message: 'No CSS queries in tests: use a role query (tests/README.md A3).',
  },
  {
    selector:
      'MemberExpression[property.name=/^(container|parentElement|previousElementSibling|nextElementSibling|children|firstElementChild|outerHTML|classList)$/]',
    message: 'No DOM structure in tests (tests/README.md A3, A5).',
  },
  {
    selector:
      'CallExpression[callee.property.name=/^(setUi|setChain|toggleFavourite|openSeed|addSeed|renameSeed|deleteSeed|setActive|saveLinkSeed)$/]',
    message: 'Act as the user, not through the store (tests/README.md A4).',
  },
  {
    selector: "CallExpression[callee.name='tick']",
    message: 'No tick(): assert with expect.element or expect.poll (tests/README.md A5).',
  },
  {
    selector: "CallExpression[callee.property.name='getBoundingClientRect']",
    message: 'Geometry only through the layout matchers (tests/README.md A7, A10).',
  },
  {
    selector: "MemberExpression[object.name='localStorage']",
    message: 'Prove persistence with reopenApp(), arrange with Setup.stored (tests/README.md A4, A5).',
  },
  {
    selector:
      "CallExpression[callee.property.name=/^(element|elements|all|query)$/]:not([callee.object.name='expect']):not([callee.object.name='Promise']):not(CallExpression[callee.property.name='poll'] CallExpression)",
    message: 'Read the DOM only inside expect.poll (tests/README.md A5).',
  },
  {
    selector: 'MemberExpression[property.name=/^(toHaveClass|toHaveStyle|toContainHTML)$/]',
    message: 'Assert what a user perceives, not classes or styles (tests/README.md A5).',
  },
]
const vitestRules = {
  ...vitest.configs.recommended.rules,
  'vitest/valid-expect': ['error', { maxArgs: 2 }],
  'vitest/no-focused-tests': 'error',
  'vitest/no-disabled-tests': 'error',
  'vitest/no-conditional-in-test': 'error',
  'vitest/no-conditional-expect': 'error',
  'vitest/no-standalone-expect': 'error',
  'vitest/require-awaited-expect-poll': 'error',
  'vitest/prefer-hooks-on-top': 'error',
  'vitest/no-duplicate-hooks': 'error',
  'vitest/max-nested-describe': ['error', { max: 2 }],
}

export default [
  {
    files: LEGACY.filter((f) => f.startsWith('tests/')),
    plugins: { vitest },
    rules: { 'vitest/no-focused-tests': 'error', 'vitest/no-identical-title': 'error' },
  },
  {
    files: ['tests/unit/**/*.test.ts', 'tests/browser/**/*.test.ts'],
    ignores: LEGACY,
    plugins: { vitest },
    rules: { ...vitestRules, 'no-restricted-syntax': ['error', ...noRaisedTimeouts] },
  },
  {
    files: ['tests/browser/**/*.test.ts'],
    ignores: LEGACY,
    rules: {
      'no-restricted-syntax': ['error', ...browserSyntax],
      'no-restricted-globals': [
        'error',
        {
          name: 'setTimeout',
          message: 'No sleeps: wait with expect.element or expect.poll (tests/README.md A5).',
        },
        { name: 'getComputedStyle', message: 'Looks belong to the visual suite (tests/README.md A11).' },
      ],
    },
  },
  {
    files: ['tests/browser/{components,flows,layout}/**/*.test.ts'],
    rules: { 'no-restricted-syntax': ['error', ...uiSyntax] },
  },
  { files: ['tests/browser/style/**/*.test.ts'], rules: { 'no-restricted-globals': 'off' } },
  {
    ...playwright.configs['flat/recommended'],
    files: ['e2e/**/*.spec.ts'],
    ignores: LEGACY,
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      'playwright/no-raw-locators': 'error',
      'playwright/prefer-web-first-assertions': 'error',
      'playwright/no-conditional-in-test': 'error',
      'playwright/no-skipped-test': 'error',
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-element-handle': 'error',
      'playwright/no-page-pause': 'error',
      // e2e helpers that assert (A7) count as assertions
      'playwright/expect-expect': ['warn', { assertFunctionNames: ['expectNoHorizontalOverflow'] }],
      'playwright/no-networkidle': 'error',
      'playwright/missing-playwright-await': 'error',
      'no-restricted-syntax': [
        'error',
        testidRule,
        {
          selector: "CallExpression[callee.object.name='test'][callee.property.name=/^(setTimeout|slow)$/]",
          message: timeout,
        },
      ],
    },
  },
]
