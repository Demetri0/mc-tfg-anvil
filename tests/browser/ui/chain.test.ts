/** Interim calculator behavior until Task 8 supplies the chain card. */
import { computeTarget } from '../../../src/lib/core/target'
import { bloomDataset, chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../helpers'

beforeEach(() => history.pushState(null, '', location.href))

test('a forging goal keeps its own target and drops the old backward stages', async () => {
  const id = 'tfc:anvil/wrought_iron_from_bloom'
  const app = await renderApp({ dataset: bloomDataset(), hash: `#/r/${id}?seed=12345`, locale: 'en' })
  await expect.element(app.getByTestId('target')).toHaveTextContent(String(computeTarget(12345n, id)))
  await expect.element(app.getByTestId('chain')).not.toBeInTheDocument()
})

test('a weld address resolves and shows the existing pick placeholder without a forging card', async () => {
  const app = await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:welding/wrought_iron_chestplate?seed=12345',
    locale: 'en',
  })
  await expect.element(app.getByTestId('calculator-screen')).toBeInTheDocument()
  await expect.element(app.getByTestId('target')).not.toBeInTheDocument()
  expect(app.stores.appState.ui.selected).toBe('family:chestplate')
  expect(location.hash).toContain('tfc:welding/wrought_iron_chestplate')
  const note = app.container.querySelector('.content > .note')
  expect(note?.textContent?.trim()).toBeTruthy()
})

test('search can open a weld goal and keep its address', async () => {
  const app = await renderApp({ dataset: chainDataset(), hash: '#/m/wrought_iron?seed=12345', locale: 'en' })
  const search = app.getByRole('combobox')
  await expect.element(search).toBeInTheDocument()
  await search.fill('chestplate')
  const result = app.getByTestId('search-result').first()
  await expect.element(result).toHaveAttribute('data-recipe', 'tfc:welding/wrought_iron_chestplate')
  await result.click()
  await expect.poll(() => location.hash).toContain('tfc:welding/wrought_iron_chestplate')
  await expect.element(app.getByTestId('target')).not.toBeInTheDocument()
})
