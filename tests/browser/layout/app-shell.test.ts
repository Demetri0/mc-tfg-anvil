import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp } from '../support/render'
import { pickerDataset } from '../../fixtures/datasets'
import { startingWith } from '../support/queries'

test('the side list keeps room for its scrollbar, so it never covers the items', async () => {
  // Regression: an overlay scrollbar sat on the selected metal's border and the counts.
  await page.viewport(1280, 800)
  const d = pickerDataset()
  await renderApp({ dataset: d, hash: '#/m/copper?seed=1' })
  const nav = page.getByRole('navigation', { name: m.nav_metals() })
  const item = nav.getByRole('button', { name: startingWith(d.metals[0]!.name.en) })
  await expect.element(item).toBeVisible()
  await expect.element(item).toLieInside(page.getByRole('complementary'), { right: 8 })
})
