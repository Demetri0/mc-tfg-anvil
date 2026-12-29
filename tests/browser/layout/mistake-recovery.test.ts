import { page } from 'vitest/browser'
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
