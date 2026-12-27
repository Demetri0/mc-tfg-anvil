import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'

test('the chain card is named by the item it makes', async () => {
  const dataset = chainDataset()
  const shieldName = dataset.items['tfc:metal/shield/wrought_iron']!.name.en
  await renderApp({ dataset, hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
  await expect.element(page.getByRole('article', { name: shieldName })).toBeVisible()
})

test('variants are a group named Variants with one pressed', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_bolt_from_ingot?seed=12345' })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  await expect.poll(() => variants.getByRole('button', { pressed: true }).elements().length).toBe(1)
})
