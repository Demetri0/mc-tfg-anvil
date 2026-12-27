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
const uiNameMessage =
  'UI names come from m.*() (e2e msg()); game names from the fixture or dataset through a variable (tests/README.md A3).'
const roleCall = "CallExpression:matches([callee.name='getByRole'], [callee.property.name='getByRole'])"
const labelCall =
  'CallExpression:matches([callee.name=/^(getByLabelText|getByLabel|getByPlaceholder|getByPlaceholderText|getByTitle)$/], [callee.property.name=/^(getByLabelText|getByLabel|getByPlaceholder|getByPlaceholderText|getByTitle)$/])'
const uiNameRules = [
  {
    selector: `${roleCall} > ObjectExpression.arguments > Property:matches([key.name='name'], [key.value='name']) > Literal.value[value=type(string)]`,
    message: uiNameMessage,
  },
  {
    selector: `${roleCall} > ObjectExpression.arguments > Property:matches([key.name='name'], [key.value='name']) > TemplateLiteral.value[expressions.length=0]`,
    message: uiNameMessage,
  },
  {
    selector: `${labelCall} > Literal.arguments:first-child[value=type(string)]`,
    message: uiNameMessage,
  },
]
const timeout = 'No raised timeouts: make the test faster (tests/README.md A12).'
/** Follow only the callee chain: callbacks and table data cannot name the called API. */
function apiPath(node) {
  if (node.type === 'Identifier') return [node.name]
  if (node.type === 'CallExpression') return apiPath(node.callee)
  if (node.type === 'TaggedTemplateExpression') return apiPath(node.tag)
  if (node.type === 'MemberExpression') {
    const name = node.computed ? node.property.value : node.property.name
    return [...apiPath(node.object), name]
  }
  return []
}
const timeoutPlugin = {
  rules: {
    'no-raised-timeouts': {
      meta: { type: 'problem', schema: [], messages: { timeout } },
      create(context) {
        return {
          CallExpression(node) {
            const path = apiPath(node.callee)
            const root = path[0]
            const method = path.at(-1)
            const suite = /^(test|it|describe)$/.test(root)
            const hook = /^(beforeEach|afterEach|beforeAll|afterAll)$/.test(root)
            const waiting =
              (root === 'vi' && /^(waitFor|waitUntil)$/.test(method)) ||
              (root === 'expect' && /^(poll|element)$/.test(method))
            // The inner each(table) call supplies data, not a test or suite timeout.
            if (suite && method === 'each' && node.callee.type === 'MemberExpression') return
            if (
              (suite && node.arguments.length >= 3) ||
              (hook && node.arguments.length >= 2) ||
              (root === 'vi' && method === 'setConfig')
            ) {
              context.report({ node, messageId: 'timeout' })
              return
            }
            if (!suite && !hook && !waiting) return
            for (const arg of node.arguments) {
              if (arg.type !== 'ObjectExpression') continue
              for (const property of arg.properties) {
                if (
                  property.type === 'Property' &&
                  (property.key.name === 'timeout' || property.key.value === 'timeout')
                )
                  context.report({ node: property, messageId: 'timeout' })
              }
            }
          },
        }
      },
    },
  },
}
const sleepBan = {
  name: 'setTimeout',
  message: 'No sleeps: wait with expect.element or expect.poll (tests/README.md A5).',
}
const styleBan = {
  name: 'getComputedStyle',
  message: 'Looks belong to the visual suite (tests/README.md A11).',
}
const qualifiedBans = (includeStyle) =>
  ['window', 'globalThis'].flatMap((object) =>
    (includeStyle ? [sleepBan, styleBan] : [sleepBan]).map(({ name, message }) => ({
      object,
      property: name,
      message,
    })),
  )
const browserSyntax = [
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
  ...uiNameRules,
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
    selector:
      "MemberExpression[object.name='localStorage'], MemberExpression[object.name=/^(window|globalThis)$/][property.name='localStorage']",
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
const e2eSyntax = [
  testidRule,
  {
    selector: "CallExpression[callee.object.name='test'][callee.property.name=/^(setTimeout|slow)$/]",
    message: timeout,
  },
]
const vitestRules = {
  'test-policy/no-raised-timeouts': 'error',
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
    plugins: { vitest, 'test-policy': timeoutPlugin },
    rules: vitestRules,
  },
  {
    files: ['tests/browser/**/*.test.ts'],
    ignores: LEGACY,
    rules: {
      'no-restricted-syntax': ['error', ...browserSyntax],
      'no-restricted-globals': ['error', sleepBan, styleBan],
      'no-restricted-properties': ['error', ...qualifiedBans(true)],
    },
  },
  {
    files: ['tests/browser/{components,flows,layout}/**/*.test.ts'],
    ignores: LEGACY,
    rules: { 'no-restricted-syntax': ['error', ...uiSyntax] },
  },
  {
    files: ['tests/browser/style/**/*.test.ts'],
    rules: {
      'no-restricted-globals': ['error', sleepBan],
      'no-restricted-properties': ['error', ...qualifiedBans(false)],
    },
  },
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
      'no-restricted-syntax': ['error', ...e2eSyntax],
    },
  },
  {
    files: ['e2e/**/*.spec.ts'],
    ignores: [...LEGACY, 'e2e/support/**'],
    rules: { 'no-restricted-syntax': ['error', ...e2eSyntax, ...uiNameRules] },
  },
]
