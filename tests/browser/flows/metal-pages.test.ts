import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { pickerDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { startingWith } from '../support/queries'

test('leaving the calculator with the metals drawer open takes the drawer away', async () => {
  // Regression: the drawer moved itself to <body> and stayed there over the welcome screen
  await page.viewport(360, 740)
  await renderApp({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' })
  await page.getByRole('button', { name: startingWith('Copper') }).click()
  await expect.element(page.getByRole('dialog', { name: m.nav_metals() })).toBeVisible()
  location.hash = '#/welcome'
  await expect.element(page.getByRole('heading', { level: 1, name: m.app_title() })).toBeVisible()
  await expect.element(page.getByRole('dialog', { name: m.nav_metals() })).not.toBeInTheDocument()
})
