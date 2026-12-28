import { ESLint } from 'eslint'

const eslint = new ESLint()

// Loading the repository's ESLint config and its plugins takes about two seconds, once per file: that is setup,
// not the first case's work, so it is done before the cases (it put the first case over the 2 s cap on CI).
beforeAll(async () => {
  await eslint.lintText('', { filePath: 'tests/unit/policy.test.ts' })
})

// Regression: numeric Vitest waits and e2e timeout/retry options escaped the hang-guard policy.
test.each([
  ['tests/unit/policy.test.ts', 'vi.waitFor(() => true, 9000)', 'test-policy/no-raised-timeouts'],
  ['tests/unit/policy.test.ts', 'vi.waitUntil(() => true, 9000)', 'test-policy/no-raised-timeouts'],
  ['tests/unit/policy.test.ts', "vi['waitFor'](() => true, 9000)", 'test-policy/no-raised-timeouts'],
  ['e2e/policy.spec.ts', 'expect(l).toBeVisible({ timeout })', 'no-restricted-syntax'],
  ['e2e/policy.spec.ts', 'locator.click({ timeout })', 'no-restricted-syntax'],
  ['e2e/policy.spec.ts', 'expect.poll(fn, { timeout })', 'no-restricted-syntax'],
  ['e2e/policy.spec.ts', 'test.describe.configure({ timeout })', 'no-restricted-syntax'],
  ['e2e/policy.spec.ts', 'test.describe.configure({ retries })', 'no-restricted-syntax'],
  ['e2e/policy.spec.ts', "locator.click({ 'timeout': 9000 })", 'no-restricted-syntax'],
])('the test policy rejects %s: %s', async (filePath, code, ruleId) => {
  const [result] = await eslint.lintText(code, { filePath })
  expect(
    result!.messages.map((message) => message.ruleId),
    code,
  ).toContain(ruleId)
})

test.each([
  ['tests/unit/policy.test.ts', 'vi.waitFor(() => true)'],
  ['e2e/policy.spec.ts', 'locator.click()'],
  ['e2e/policy.spec.ts', "test.describe.configure({ mode: 'parallel' })"],
])('the test policy permits default waits: %s: %s', async (filePath, code) => {
  const [result] = await eslint.lintText(code, { filePath })
  const policy = result!.messages.filter((message) =>
    ['test-policy/no-raised-timeouts', 'no-restricted-syntax'].includes(message.ruleId ?? ''),
  )
  expect(policy, code).toEqual([])
})

// Regression: a nested checkout made lint load two configuration roots and reject every file.
test('the test policy ignores nested agent worktrees', async () => {
  expect(await eslint.isPathIgnored('.claude/worktrees/probe/tests/unit/policy.test.ts')).toBe(true)
})
