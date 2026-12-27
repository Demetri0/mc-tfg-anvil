import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { asReturningUser } from './support/app'
import { msg } from './support/messages'
import { expect, test } from './support/test'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
/** D5: measured on 305fc5b — category headings and repeat counts fail color-contrast, the Quantity button
 *  label-content-name-mismatch. Only the screens that show them skip these two rules; D5's fix removes this. */
const D5 = ['color-contrast', 'label-content-name-mismatch']

type Locale = 'en' | 'ru'
const violations = async (page: Page, skip: string[] = []) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(TAGS)
    .exclude('[data-testid="github-stars"]')
    .disableRules(skip)
    .analyze()
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}
const searchReady = (page: Page, locale: Locale) =>
  expect(page.getByRole('combobox', { name: msg('search_label', {}, locale) })).toBeVisible()

for (const [theme, locale] of [
  ['light', 'en'],
  ['dark', 'ru'],
] as const) {
  test.describe(`${theme} theme, ${locale}`, () => {
    test.use({ appLocale: locale, colorScheme: theme })

    test('the welcome screen has no accessibility violations', async ({ page }) => {
      await page.goto('./#/welcome')
      await expect(page.getByRole('heading', { level: 1, name: msg('app_title', {}, locale) })).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test('the Favourites page has no accessibility violations', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/fav?seed=1')
      await searchReady(page, locale)
      expect(await violations(page)).toEqual([])
    })

    test('the open menu has no accessibility violations', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/m/bronze?seed=1')
      await page.getByRole('button', { name: msg('nav_menu', {}, locale) }).click()
      await expect(page.getByRole('dialog', { name: msg('nav_menu', {}, locale) })).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test('a metal page has no accessibility violations besides D5', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/m/bronze?seed=1')
      await searchReady(page, locale)
      expect(await violations(page, D5)).toEqual([])
    })

    test('a chain card has no accessibility violations besides D5', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/r/tfc:anvil/bronze_pickaxe_head?seed=1')
      await expect(
        page.getByRole('button', { name: msg('chain_quantity', {}, locale), exact: true }),
      ).toBeVisible()
      expect(await violations(page, D5)).toEqual([])
    })

    test('the open search has no accessibility violations besides D5', async ({ page }) => {
      await asReturningUser(page)
      await page.goto('./#/m/bronze?seed=1')
      await page
        .getByRole('combobox', { name: msg('search_label', {}, locale) })
        .fill(locale === 'en' ? 'pickaxe' : 'кирка')
      await expect(page.getByRole('listbox').getByRole('option').first()).toBeVisible()
      expect(await violations(page, D5)).toEqual([])
    })

    test(
      'the phone metals drawer has no accessibility violations besides D5',
      { tag: '@phone' },
      async ({ page }) => {
        await asReturningUser(page)
        await page.goto('./#/m/bronze?seed=1')
        await page.getByRole('button', { name: locale === 'en' ? 'Bronze' : 'Бронза' }).click()
        await expect(page.getByRole('dialog', { name: msg('nav_metals', {}, locale) })).toBeVisible()
        expect(await violations(page, D5)).toEqual([])
      },
    )
  })
}
