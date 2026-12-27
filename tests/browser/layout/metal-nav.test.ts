import MetalNav from '../../../src/lib/components/MetalNav.svelte'
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'
import { mainMetalsDataset } from '../../fixtures/datasets'
import { pageRoot } from '../support/queries'

beforeEach(() => page.viewport(360, 740))

test('the switch buttons are touch-sized and fit the phone drawer', async () => {
  await renderWith(MetalNav, { dataset: mainMetalsDataset(), locale: 'ru' }, { locale: 'ru' })
  for (const name of [m.metals_main(), m.metals_all()]) {
    const button = page.getByRole('button', { name, exact: true })
    await expect.element(button).toBeVisible()
    await expect.element(button).toBeTouchSized()
    await expect.element(button).toLieInside(pageRoot())
  }
})
