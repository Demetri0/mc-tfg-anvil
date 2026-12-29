import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { containing, chips, pageRoot, touchTargets } from '../support/queries'

beforeEach(() => page.viewport(360, 740))

test('the correction panel fits a phone with touch sized buttons', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345',
    locale: 'ru',
  })
  await chips(page.getByTestId('chain-step').nth(1)).first().click()
  const panel = page.getByRole('region', { name: containing(m.fix_title({ hit: '' }).trim()) })
  await expect.element(panel).toBeVisible()
  await expect.poll(() => touchTargets(panel)).toBeTouchSized()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
  await expect.element(panel).toHaveContentFit()
})

test('the work editor fits a phone with touch sized controls', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345',
    locale: 'ru',
  })
  await page.getByRole('button', { name: m.work_open() }).first().click()
  const editor = page.getByRole('region', { name: m.work_title() })
  await expect.element(editor).toBeVisible()
  await expect.poll(() => touchTargets(editor)).toBeTouchSized()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
  await expect.element(editor).toHaveContentFit()
})

// Regression: tapping the drawn arrow near either end selected a different work column.
test.each(['standard', 'simple'].flatMap((look) => [0, 10, 75, 140, 150].map((value) => ({ look, value }))))(
  'tapping $look work column $value keeps the slider within one unit',
  async ({ look, value }) => {
    await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
    await page.getByRole('button', { name: m.nav_menu() }).click()
    const label = { standard: m.ruler_standard, simple: m.ruler_simple }[look as 'standard' | 'simple']()
    await page.getByRole('group', { name: m.ruler_label() }).getByRole('radio', { name: label }).click()
    await userEvent.keyboard('{Escape}')
    await page.getByRole('button', { name: m.work_open() }).first().click()
    const editor = page.getByRole('region', { name: m.work_title() })
    const slider = editor.getByRole('slider')
    await slider.fill(String(value))
    await editor.getByTestId('ruler-current').click({ force: true })
    await expect
      .poll(() => Math.abs(Number((slider.element() as HTMLInputElement).value) - value))
      .toBeLessThanOrEqual(1)
  },
)
