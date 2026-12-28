import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { dataset } from '../../fixtures/dataset-builder'
import { chainDataset, pickerDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { blurToNowhere } from '../support/actions'
import { currentPage, startingWith } from '../support/queries'

const field = () => page.getByRole('combobox', { name: m.search_label() })
const metalButton = (name: string) =>
  page.getByRole('navigation', { name: m.nav_metals() }).getByRole('button', { name: startingWith(name) })

test('Ctrl+K leaves focus inside the open menu', async () => {
  const d = pickerDataset()
  await renderApp({ dataset: d, seeds: [{ input: '1' }], stored: { favourites: [d.recipes[0]!.id] } })
  await page.getByRole('button', { name: m.nav_menu() }).click()
  const close = page.getByRole('dialog', { name: m.nav_menu() }).getByRole('button', { name: m.close() })
  await expect.element(close).toHaveFocus()
  await userEvent.keyboard('{Control>}k{/Control}')
  await expect.element(close).toHaveFocus()
  await expect.element(field()).toHaveAttribute('aria-expanded', 'false')
})

test('Ctrl+K leaves focus inside the open metals drawer', async () => {
  await page.viewport(360, 740)
  const d = pickerDataset()
  await renderApp({ dataset: d, hash: '#/m/copper?seed=1', stored: { favourites: [d.recipes[0]!.id] } })
  await page.getByRole('button', { name: startingWith(d.metals[0]!.name.en) }).click()
  const close = page.getByRole('dialog', { name: m.nav_metals() }).getByRole('button', { name: m.close() })
  await expect.element(close).toHaveFocus()
  await userEvent.keyboard('{Control>}k{/Control}')
  await expect.element(close).toHaveFocus()
  await expect.element(field()).toHaveAttribute('aria-expanded', 'false')
})

test('picking a bronze item from search opens the Bronze page', async () => {
  await renderApp({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' })
  await field().fill('bronze pickaxe')
  await page.getByRole('option', { name: startingWith('Bronze Pickaxe Head') }).click()
  await expect.element(currentPage('Bronze')).toBeVisible()
  await expect.element(metalButton('Bronze')).toHaveAttribute('aria-current', 'true')
})

test('Enter on a copper item opens the Copper page from another metal', async () => {
  await renderApp({ dataset: pickerDataset(), hash: '#/m/bronze?seed=1' })
  await field().fill('sword')
  await userEvent.keyboard('{ArrowDown}{Enter}')
  await expect.element(currentPage('Copper')).toBeVisible()
})

test('a query that names a metal opens its page with Enter and clears the field', async () => {
  await renderApp({ dataset: pickerDataset(), hash: '#/m/bronze?seed=1' })
  await field().fill('copper')
  await expect.element(page.getByRole('option').first()).toHaveAccessibleName(startingWith('Copper'))
  await userEvent.keyboard('{ArrowDown}{Enter}')
  await expect.element(currentPage('Copper')).toBeVisible()
  await expect.element(field()).toHaveValue('')
})

test('a favourite picked with the keyboard from the empty field opens its metal page', async () => {
  await renderApp({
    dataset: pickerDataset(),
    hash: '#/m/bronze?seed=1',
    stored: { favourites: ['tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_sword_blade'] },
  })
  await field().click()
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
  await expect.element(currentPage('Copper')).toBeVisible()
})

test('a recipe outside a family that has a metal opens that metal page, not Other', async () => {
  const d = dataset(pickerDataset())
    .item('test:copper_tap', { en: 'Copper Tap' })
    .recipe('test:anvil/copper_tap', {
      input: 'tfc:metal/ingot/copper',
      output: 'test:copper_tap',
      metal: 'copper',
      group: 'other',
    })
    .build()
  await renderApp({ dataset: d, hash: '#/m/bronze?seed=1' })
  await field().fill('copper tap')
  await page.getByRole('option', { name: startingWith('Copper Tap') }).click()
  await expect.element(currentPage('Copper')).toBeVisible()
})

test('an opened recipe is the first recent item', async () => {
  await renderApp({ dataset: pickerDataset(), hash: '#/r/tfc:anvil/copper_sword_blade?seed=1' })
  await expect.element(page.getByTestId('chain-step')).toBeVisible()
  await field().click()
  await expect
    .element(page.getByRole('listbox').getByRole('option').first())
    .toHaveAccessibleName(startingWith('Copper Sword Blade'))
})

test('favourites stay open when focus leaves the field for nothing, and close when it moves to another control', async () => {
  await renderApp({
    dataset: pickerDataset(),
    hash: '#/m/bronze?seed=1',
    stored: { favourites: ['tfc:anvil/bronze_pickaxe_head'] },
  })
  await field().click()
  await expect.element(page.getByRole('listbox')).toBeVisible()
  blurToNowhere(field())
  await expect.element(page.getByRole('listbox')).toBeVisible()
  await field().click()
  await userEvent.tab()
  await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
})

test('search opens a weld goal as a full chain', async () => {
  const d = chainDataset()
  const name = d.items['tfc:metal/chestplate/wrought_iron']!.name.en
  await renderApp({ dataset: d, hash: '#/m/wrought_iron?seed=12345' })
  await field().fill('chestplate')
  await page.getByRole('option', { name: startingWith(name) }).click()
  await expect.element(page.getByRole('article', { name, exact: true })).toBeVisible()
  await expect.poll(() => page.getByTestId('chain-step').elements().length).toBe(5)
})

// Regression: after opening a custom recipe, later bundled items stopped entering Recent.
test('an item opened after a custom recipe appears in Recent', async () => {
  const d = pickerDataset()
  const recipe = d.recipes.find((r) => r.id === 'tfc:anvil/copper_sword_blade')!
  await renderApp({ dataset: d, hash: '#/r/test:custom?seed=1&rules=hit_last' })
  await expect.element(page.getByRole('article', { name: m.custom_title(), exact: true })).toBeVisible()
  await field().fill(recipe.output.name.en)
  await page.getByRole('option', { name: startingWith(recipe.output.name.en) }).click()
  await expect.element(page.getByRole('article', { name: recipe.output.name.en, exact: true })).toBeVisible()
  await field().click()
  await expect
    .element(page.getByRole('listbox').getByRole('option').first())
    .toHaveAccessibleName(startingWith(recipe.output.name.en))
})

test('a bare address adds the restored item to Recent', async () => {
  const d = pickerDataset()
  const recipe = d.recipes.find((r) => r.id === 'tfc:anvil/copper_sword_blade')!
  await renderApp({
    dataset: d,
    seeds: [{ input: '1' }],
    stored: { ui: { metal: 'copper', group: 'tool', selected: 'family:sword_blade' } },
  })
  await expect.element(page.getByRole('article', { name: recipe.output.name.en, exact: true })).toBeVisible()
  await field().click()
  await expect
    .element(page.getByRole('listbox').getByRole('option').first())
    .toHaveAccessibleName(startingWith(recipe.output.name.en))
})
