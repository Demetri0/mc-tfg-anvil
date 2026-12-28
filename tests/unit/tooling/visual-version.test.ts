import { readFileSync } from 'node:fs'

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8')
const pkg = JSON.parse(read('package.json')) as { devDependencies: Record<string, string> }
const version = pkg.devDependencies['@playwright/test']!

// Regression: updating Playwright could leave the screenshot runner on incompatible browser binaries.
test('both Playwright packages are pinned to the same exact version', () => {
  expect(version).toMatch(/^\d+\.\d+\.\d+$/)
  expect(pkg.devDependencies.playwright).toBe(version)
})

test.each(['scripts/visual.sh', '.github/workflows/deploy.yml', 'tests/README.md', 'AGENTS.md'])(
  'the visual image in %s matches the pinned Playwright version',
  (path) => {
    const tags = [...read(path).matchAll(/mcr\.microsoft\.com\/playwright:v([^\s`]+)-noble/g)].map(
      (match) => match[1],
    )
    expect(tags, path).toEqual([version])
  },
)
