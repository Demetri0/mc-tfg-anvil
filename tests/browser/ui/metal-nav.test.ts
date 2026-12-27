import MetalNav from '../../../src/lib/components/MetalNav.svelte'
import { page } from 'vitest/browser'
import { renderWith } from '../support/render'
import { mainMetalsDataset } from '../../fixtures/datasets'

test('the switch buttons are touch-sized and fit the phone drawer', async () => {
  await page.viewport(360, 740)
  const screen = await renderWith(MetalNav, { dataset: mainMetalsDataset(), locale: 'ru' }, { locale: 'ru' })
  for (const name of ['Основные', 'Все']) {
    const box = screen.getByRole('button', { name }).element().getBoundingClientRect()
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.right).toBeLessThanOrEqual(360)
  }
})
