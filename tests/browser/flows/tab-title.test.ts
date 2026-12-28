import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainBuilder, chainDataset } from '../../fixtures/datasets'
import { nameIn } from '../../../src/lib/data/schema'
import { renderApp } from '../support/render'
import { chainCard } from '../support/queries'

const goal = 'tfc:welding/wrought_iron_double_ingot'
test.each(['en', 'ru'] as const)(
  'tab title follows the goal, locale reload and pages without a goal (%s)',
  async (locale) => {
    const d = chainDataset()
    await renderApp({ dataset: d, hash: `#/r/${goal}?seed=12345`, locale })
    const title = nameIn(d.welds.find((g) => g.id === goal)!.output.name, locale)
    await expect.poll(() => document.title).toBe(`${title} — ${m.app_title()}`)
    location.hash = '#/fav?seed=12345'
    await expect.poll(() => document.title).toBe(m.app_title())
  },
)
test('tab title follows pack changes without repeating metal names', async () => {
  const withName = (name: string) => {
    const base = chainDataset()
    return chainBuilder({ ...base, welds: base.welds.filter((g) => g.id !== goal) })
      .item('tfc:metal/double_ingot/wrought_iron', { en: name, metal: 'wrought_iron', form: 'double_ingot' })
      .weld(goal, {
        inputs: ['gtceu:wrought_iron_ingot', 'gtceu:wrought_iron_ingot'],
        output: 'tfc:metal/double_ingot/wrought_iron',
        tier: 2,
        family: 'double_ingot',
        metal: 'wrought_iron',
        group: 'part',
      })
      .build()
  }
  const d = withName('Wrought Iron Double Ingot')
  const updated = withName('Renamed Double Ingot')
  await renderApp({
    hash: `#/r/${goal}?seed=12345`,
    network: { dataset: (v) => ({ ...(v === '0.13.19' ? updated : d), packVersion: v }) },
  })
  await expect.poll(() => document.title).toBe(`Wrought Iron Double Ingot — ${m.app_title()}`)
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await page.getByRole('combobox', { name: m.pack_label() }).selectOptions('bundled:tfg-0.13.19')
  await expect.poll(() => document.title).toBe(`Renamed Double Ingot — ${m.app_title()}`)
  await page.getByRole('dialog').getByRole('link', { name: m.nav_about() }).click()
  await expect.poll(() => document.title).toBe(m.app_title())
})
test('custom recipe uses its card title in the tab', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/test:custom?seed=12345&rules=hit_last' })
  await expect.element(chainCard()).toBeVisible()
  await expect.poll(() => document.title).toBe(`${m.custom_title()} — ${m.app_title()}`)
})
test('Russian inflected output name is the complete tab title', async () => {
  const d = chainDataset()
  await renderApp({ dataset: d, hash: '#/r/tfc:anvil/wrought_iron_from_bloom?seed=12345', locale: 'ru' })
  await expect.element(chainCard()).toBeVisible()
  await expect
    .poll(() => document.title)
    .toBe(`${d.recipes.find((r) => r.id.endsWith('from_bloom'))!.output.name.ru} — ${m.app_title()}`)
})

// Regression: retrying the same source must update the tab title when its data becomes available.
test('tab title follows a retry of the same source', async () => {
  const d = chainDataset()
  let attempts = 0
  await renderApp({
    hash: `#/r/${goal}?seed=12345`,
    network: {
      dataset: () => (++attempts === 1 ? new Response(null, { status: 503 }) : d),
    },
  })
  await expect.element(page.getByRole('button', { name: m.retry() })).toBeVisible()
  await expect.poll(() => document.title).toBe(m.app_title())
  await page.getByRole('button', { name: m.retry() }).click()
  const title = nameIn(d.welds.find((g) => g.id === goal)!.output.name, 'en')
  await expect.poll(() => document.title).toBe(`${title} — ${m.app_title()}`)
})

// Regression: an unknown recipe hid the card but left its previous goal in the tab title.
test('an unknown recipe notice uses the app title', async () => {
  const d = chainDataset()
  await renderApp({ dataset: d, hash: `#/r/${goal}?seed=12345` })
  await expect.element(chainCard()).toBeVisible()
  location.hash = '#/r/test:missing?seed=12345'
  await expect.element(page.getByText(m.link_unknown_recipe({ id: 'test:missing' }))).toBeVisible()
  await expect.poll(() => document.title).toBe(m.app_title())
})

test.each(['#/m/wrought_iron?seed=12345', '#/other?seed=12345', '#/welcome'])(
  'a page without a card uses the app title: %s',
  async (address) => {
    await renderApp({ dataset: chainDataset(), hash: `#/r/${goal}?seed=12345` })
    await expect.element(chainCard()).toBeVisible()
    location.hash = address
    await expect.poll(() => document.title).toBe(m.app_title())
  },
)
