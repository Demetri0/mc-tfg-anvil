import { compactItems } from '../support/matchers'
import { pageRoot, touchTargets } from '../support/queries'
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { dataset, manyRecipes } from '../../fixtures/dataset-builder'
import { chainDataset, minimalDataset } from '../../fixtures/datasets'
import { roomBelow, scrollToEnd } from '../support/actions'
import { renderApp } from '../support/render'

test('the compact bar sits right under the search bar', async () => {
  const longPage = manyRecipes(dataset(minimalDataset()), 'batch', 65).build()
  await renderApp({ dataset: longPage, hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1' })
  await expect.element(page.getByTestId('chain-step')).toBeVisible()
  await scrollToEnd()
  await expect.element(page.getByTestId('card-compact')).toHaveEdgeAt('top', 58, 0)
  await expect
    .element(page.getByTestId('card-compact'))
    .toStartBelow(page.getByRole('combobox', { name: m.search_label() }), 8)
})

test.each([360, 1280])('compact chain at %i px keeps touch targets inside the page', async (width) => {
  await page.viewport(width, 740)
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
  await expect.element(page.getByTestId('chain-step').first()).toBeVisible()
  roomBelow()
  scrollToEnd()
  const bar = page.getByTestId('card-compact')
  await expect.element(bar).toBeVisible()
  for (const i of [1, 3]) {
    const row = bar.getByTestId('compact-step').nth(i)
    await expect.poll(() => row.getByTestId('compact-target')).toHaveHorizontalGap(compactItems(row), 6)
  }
  await expect.poll(() => touchTargets(bar)).toBeTouchSized()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})
