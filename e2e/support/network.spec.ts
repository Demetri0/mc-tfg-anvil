import { UPSTREAM_URL } from '../../src/lib/github.ts'
import { expect, STAR_API, test } from './test.ts'

test.fail('a request to another site fails the test', async ({ page }) => {
  await page.goto('./')
  const answer = page.evaluate(() =>
    fetch('https://example.com/').then(
      () => 'answered',
      () => 'refused',
    ),
  )
  await expect(answer).resolves.toBe('refused')
})

test('the pack release answers 403 by default', async ({ page }) => {
  await page.goto('./')
  expect(await page.evaluate(async (url) => (await fetch(url)).status, UPSTREAM_URL)).toBe(403)
})

test('the star count answers 7', async ({ page }) => {
  await page.goto('./')
  expect(
    await page.evaluate(async (url) => (await (await fetch(url)).json()).stargazers_count, STAR_API),
  ).toBe(7)
})

test.describe('with a newer release upstream', () => {
  test.use({ upstream: '0.13.99' })

  test('the pack release answers with that tag', async ({ page }) => {
    await page.goto('./')
    const tag = await page.evaluate(async (url) => (await (await fetch(url)).json()).tag_name, UPSTREAM_URL)
    expect(tag).toBe('0.13.99')
  })
})
