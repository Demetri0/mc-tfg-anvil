import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset, pickerDataset } from '../../fixtures/datasets'
import { roomBelow, scrollToEnd } from '../support/actions'
import { renderApp, type Setup } from '../support/render'
import { pageRoot, startingWith, touchTargets } from '../support/queries'

beforeEach(() => page.viewport(360, 740))

const SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'
const TWO_SEEDS: Setup = {
  seeds: [
    { input: '1', name: 'Base' },
    { input: '2', name: 'Mine' },
  ],
}
const menu = () => page.getByRole('dialog', { name: m.nav_menu() })
const openMenu = async () => {
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await expect.element(menu()).toBeVisible()
}
const nothing = async () => {}

const STATES: [string, () => Setup, () => Promise<unknown>][] = [
  ['the welcome form', () => ({ hash: '#/welcome' }), nothing],
  ['a metal page', () => ({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' }), nothing],
  [
    'the metals drawer',
    () => ({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' }),
    () => page.getByRole('button', { name: startingWith('Copper') }).click(),
  ],
  ['a chain card', () => ({ dataset: chainDataset(), hash: SHIELD }), nothing],
  [
    'open target details',
    () => ({ dataset: chainDataset(), hash: SHIELD }),
    () => page.getByRole('button', { name: m.chain_target_details({ target: 89 }) }).click(),
  ],
  [
    'quantity editing',
    () => ({ dataset: chainDataset(), hash: SHIELD }),
    () => page.getByRole('button', { name: startingWith(m.chain_quantity()) }).click(),
  ],
  [
    'the compact card',
    () => ({ dataset: chainDataset(), hash: '#/r/tfc:welding/wrought_iron_chestplate?seed=12345' }),
    async () => {
      await expect.element(page.getByTestId('chain-step').first()).toBeVisible()
      // on a phone the chain card ends the page: room below it lets the steps scroll under the search bar
      roomBelow()
      await scrollToEnd()
      await expect.element(page.getByTestId('card-compact')).toBeVisible()
    },
  ],
  [
    'search results',
    () => ({ dataset: pickerDataset(), hash: '#/m/copper?seed=1' }),
    () => page.getByRole('combobox', { name: m.search_label() }).fill('pickaxe'),
  ],
  ['the menu', () => TWO_SEEDS, openMenu],
  [
    'the add-seed form',
    () => TWO_SEEDS,
    async () => {
      await openMenu()
      await menu().getByRole('button', { name: m.seed_add() }).click()
    },
  ],
  [
    'the rename form',
    () => TWO_SEEDS,
    async () => {
      await openMenu()
      await menu().getByRole('button', { name: m.seed_rename() }).first().click()
    },
  ],
  [
    'the delete confirmation',
    () => TWO_SEEDS,
    async () => {
      await openMenu()
      await menu().getByRole('button', { name: m.seed_delete() }).first().click()
    },
  ],
]

test.each(STATES)('%s: every control is at least 44×44 px', async (_name, setup, open) => {
  await renderApp(setup())
  await expect
    .element(
      page
        .getByRole('banner')
        .or(page.getByRole('heading', { level: 1 }))
        .first(),
    )
    .toBeVisible()
  await open()
  await expect.poll(() => touchTargets(pageRoot())).toBeTouchSized()
})

test.each(STATES)('%s: nothing scrolls sideways at 360 px', async (_name, setup, open) => {
  await renderApp(setup())
  await expect
    .element(
      page
        .getByRole('banner')
        .or(page.getByRole('heading', { level: 1 }))
        .first(),
    )
    .toBeVisible()
  await open()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})
