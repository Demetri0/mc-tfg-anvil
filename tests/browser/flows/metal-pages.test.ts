import { dataset } from '../../fixtures/dataset-builder'
import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { pickerDataset, twoMetalsDataset, chainDataset, minimalDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { focusControl, tabCycle } from '../support/actions'
import { startingWith, chainCard, currentPage } from '../support/queries'

import { nameIn } from '../../../src/lib/data/schema'
import { targetIn } from '../../fixtures/targets'
import targetFixture from '../../fixtures/targets/seed_-7347267541319917241.txt?raw'

const nav = () => page.getByRole('navigation', { name: m.nav_metals() })

test('the metals drawer keeps the page behind it out of the focus order', async () => {
  await page.viewport(360, 740)
  const d = pickerDataset()
  await renderApp({ dataset: d, hash: '#/m/copper?seed=1' })
  await page.getByRole('button', { name: startingWith(d.metals[0]!.name.en) }).click()
  const drawer = page.getByRole('dialog', { name: m.nav_metals() })
  const close = drawer.getByRole('button', { name: m.close() })
  await expect.element(close).toHaveFocus()
  focusControl(page.getByRole('banner').getByRole('button', { name: m.nav_menu() }))
  await expect.element(close).toHaveFocus()
  const cycle = await tabCycle(drawer)
  await expect.poll(() => cycle.every((el) => drawer.element().contains(el))).toBe(true)
})

test('closing the metals drawer returns focus to its opener', async () => {
  await page.viewport(360, 740)
  const d = pickerDataset()
  await renderApp({ dataset: d, hash: '#/m/copper?seed=1' })
  const opener = page.getByRole('button', { name: startingWith(d.metals[0]!.name.en) })
  await opener.click()
  await expect.element(page.getByRole('dialog', { name: m.nav_metals() })).toBeVisible()
  await userEvent.keyboard('{Escape}')
  await expect.element(opener).toHaveFocus()
})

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

test('choosing a metal shows it and closes the drawer', async () => {
  await page.viewport(360, 740)
  const d = twoMetalsDataset()
  await renderApp({ dataset: d, hash: '#/m/copper?seed=1' })
  await page.getByRole('button', { name: startingWith(d.metals[0]!.name.en) }).click()
  await page
    .getByRole('dialog', { name: m.nav_metals() })
    .getByRole('button', { name: startingWith(d.metals[1]!.name.en) })
    .click()
  await expect.element(page.getByRole('dialog', { name: m.nav_metals() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: d.metals[1]!.name.en, exact: true })).toBeVisible()
})

test('Other picks the recipes without a metal', async () => {
  const d = twoMetalsDataset()
  await renderApp({ dataset: d, hash: '#/m/copper?seed=1' })
  await nav()
    .getByRole('button', { name: startingWith(m.group_other()) })
    .click()
  await expect.element(currentPage(m.group_other())).toBeVisible()
  await expect
    .element(nav().getByRole('button', { name: startingWith(m.group_other()) }))
    .toHaveAttribute('aria-current', 'true')
  await expect
    .element(nav().getByRole('button', { name: startingWith(d.metals[0]!.name.en) }))
    .not.toHaveAttribute('aria-current')
})

// Regression: a metal family's card stayed open on the Other page.
test('a family item stays off the Other page and says where it is made', async () => {
  const d = twoMetalsDataset()
  const metal = d.metals[0]!
  const recipe = d.recipes[0]!
  const family = d.families.find((f) => f.key === recipe.family)!
  await renderApp({ dataset: d, hash: '#/m/copper?seed=1' })
  await page.getByRole('button', { name: family.name.en, exact: true }).click()
  await expect.element(chainCard()).toHaveAccessibleName(recipe.output.name.en)
  await nav()
    .getByRole('button', { name: startingWith(m.group_other()) })
    .click()
  await expect.element(chainCard()).not.toBeInTheDocument()
  await expect
    .element(page.getByRole('status').filter({ hasText: metal.name.en }))
    .toHaveTextContent(m.card_made_from({ item: recipe.output.name.en, metal: metal.name.en }))
  await nav()
    .getByRole('button', { name: startingWith(metal.name.en) })
    .click()
  await expect.element(chainCard()).toHaveAccessibleName(recipe.output.name.en)
})

test('on a phone the metals open in a drawer that closes once something is picked', async () => {
  await page.viewport(360, 740)
  await renderApp({ seeds: [{ input: '1' }] })
  await page.getByRole('button', { name: startingWith('Copper') }).click()
  await expect
    .poll(() => page.getByRole('dialog', { name: m.nav_metals() }).element().contains(document.activeElement))
    .toBe(true)
  await page
    .getByRole('dialog', { name: m.nav_metals() })
    .getByRole('button', { name: startingWith(m.group_other()) })
    .click()
  await expect.element(page.getByRole('dialog', { name: m.nav_metals() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('button', { name: startingWith('Tree Tap') })).toBeVisible()
  await expect
    .element(page.getByRole('button', { name: startingWith('Pickaxe Head') }))
    .not.toBeInTheDocument()
})

test('choosing another metal keeps the open item and shows it in that metal', async () => {
  const d = twoMetalsDataset()
  await renderApp({ dataset: d, hash: '#/m/bronze?seed=1' })
  await page.getByRole('button', { name: d.families[0]!.name.en, exact: true }).click()
  await expect
    .element(chainCard())
    .toHaveAccessibleName(d.recipes.find((r) => r.id === 'tfc:anvil/bronze_pickaxe_head')!.output.name.en)
  await nav()
    .getByRole('button', { name: startingWith(d.metals[0]!.name.en) })
    .click()
  await expect.element(chainCard()).toHaveAccessibleName(d.recipes[0]!.output.name.en)
})

test('a metal without the open item says so, keeps the choice, and shows it again on a metal that has it', async () => {
  const d = twoMetalsDataset()
  const helmet = d.families.find((f) => f.key === 'helmet')!
  const recipe = d.recipes.find((r) => r.family === helmet.key)!
  await renderApp({ dataset: d, hash: '#/m/bronze?seed=1' })
  await page.getByRole('button', { name: helmet.name.en, exact: true }).click()
  await expect.element(chainCard()).toBeVisible()
  await nav()
    .getByRole('button', { name: startingWith(d.metals[0]!.name.en) })
    .click()
  await expect.element(chainCard()).not.toBeInTheDocument()
  await expect
    .element(page.getByRole('status').filter({ hasText: d.metals[0]!.name.en }))
    .toHaveTextContent(m.card_not_in_metal({ item: helmet.name.en, metal: d.metals[0]!.name.en }))
  await nav()
    .getByRole('button', { name: startingWith(d.metals[1]!.name.en) })
    .click()
  await expect.element(chainCard()).toHaveAccessibleName(recipe.output.name.en)
})

// Regression: standalone recipes stayed open on every metal page.
test('a recipe without a family stays on its own page: another metal or Other says where it is made', async () => {
  const bucket = { en: 'Bucket' }
  const d = dataset(twoMetalsDataset())
    .item('x:bucket', { en: bucket.en })
    .recipe('tfc:anvil/bronze_bucket', {
      input: 'minecraft:copper_ingot',
      output: 'x:bucket',
      metal: 'bronze',
      group: 'tool',
    })
    .build()
  await renderApp({ dataset: d, hash: '#/m/bronze?seed=1' })
  await page.getByRole('button', { name: bucket.en, exact: true }).click()
  await expect.element(chainCard()).toHaveAccessibleName(bucket.en)
  await nav()
    .getByRole('button', { name: startingWith(d.metals[0]!.name.en) })
    .click()
  await expect.element(chainCard()).not.toBeInTheDocument()
  const note = page.getByRole('status').filter({ hasText: d.metals[1]!.name.en })
  await expect
    .element(note)
    .toHaveTextContent(m.card_made_from({ item: bucket.en, metal: d.metals[1]!.name.en }))
  await nav()
    .getByRole('button', { name: startingWith(m.group_other()) })
    .click()
  await expect
    .element(note)
    .toHaveTextContent(m.card_made_from({ item: bucket.en, metal: d.metals[1]!.name.en }))
  await nav()
    .getByRole('button', { name: startingWith(d.metals[1]!.name.en) })
    .click()
  await expect.element(chainCard()).toHaveAccessibleName(bucket.en)
  await nav()
    .getByRole('button', { name: startingWith(m.group_other()) })
    .click()
  const tap = d.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!
  await page.getByRole('button', { name: tap.output.name.en, exact: true }).click()
  await expect.element(chainCard()).toHaveAccessibleName(tap.output.name.en)
  await nav()
    .getByRole('button', { name: startingWith(d.metals[0]!.name.en) })
    .click()
  await expect
    .element(page.getByRole('status').filter({ hasText: d.metals[0]!.name.en }))
    .toHaveTextContent(m.card_not_in_metal({ item: tap.output.name.en, metal: d.metals[0]!.name.en }))
})

test.each(['en', 'ru'] as const)('weld tiles in Armor open the chain (%s)', async (locale) => {
  const d = chainDataset()
  await renderApp({ dataset: d, locale, hash: '#/m/wrought_iron?seed=12345' })
  const weld = d.welds.find((w) => w.family === 'chestplate')!
  const family = d.families.find((f) => f.key === weld.family)!
  await page
    .getByRole('group', { name: m.group_armor(), exact: true })
    .getByRole('button', { name: startingWith(`${m.chain_weld_step()} ${nameIn(family.name, locale)}`) })
    .click()
  await expect.element(chainCard()).toBeVisible()
  await expect.element(chainCard()).toHaveAccessibleName(nameIn(weld.output.name, locale))
})

test('favourites page picks a family in its own metal and opens that recipe card', async () => {
  const d = pickerDataset()
  const recipe = d.recipes.find((r) => r.id === 'tfc:anvil/bronze_pickaxe_head')!
  await renderApp({ dataset: d, hash: '#/fav?seed=1', stored: { favourites: [recipe.id] } })
  await page.getByRole('button', { name: recipe.output.name.en, exact: true }).click()
  await expect.element(currentPage(m.fav_title())).toBeVisible()
  await expect.element(chainCard()).toHaveAccessibleName(recipe.output.name.en)
  await page.getByRole('button', { name: startingWith(m.chain_quantity()) }).click()
  await page.getByRole('spinbutton', { name: m.chain_quantity() }).fill('4')
  await userEvent.keyboard('{Enter}')
  await nav()
    .getByRole('button', { name: startingWith(d.metals.find((x) => x.key === recipe.metal)!.name.en) })
    .click()
  await expect.element(currentPage(d.metals.find((x) => x.key === recipe.metal)!.name.en)).toBeVisible()
  await expect.element(chainCard()).toHaveAccessibleName(recipe.output.name.en)
  history.back()
  await expect.element(currentPage(m.fav_title())).toBeVisible()
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('4')
})

// Regression: the card took bronze while the picker showed copper.
test('a family uses the metal the picker shows, even when another metal comes first in the data', async () => {
  const base = minimalDataset()
  const pick = base.recipes[0]!
  const d = dataset(base)
    .withoutGoals(pick.id)
    .metal('bronze', { en: 'Bronze', tier: 2 })
    .item('test:bronze_pickaxe_head', { en: 'Bronze Pickaxe Head' })
    .recipe('tfc:anvil/bronze_pickaxe_head', {
      input: pick.input.item,
      output: 'test:bronze_pickaxe_head',
      family: 'pickaxe_head',
      metal: 'bronze',
      tier: 2,
    })
    .recipe(pick.id, {
      input: pick.input.item,
      output: pick.output.item,
      outputIcon: pick.output.icon,
      rules: pick.rules,
      family: 'pickaxe_head',
      metal: 'copper',
    })
    .build()
  const seed = '-7347267541319917241'
  await renderApp({ dataset: d, hash: `#/m/copper?seed=${seed}` })
  await page.getByRole('button', { name: d.families[0]!.name.en, exact: true }).click()
  await expect
    .element(
      chainCard().getByRole('button', {
        name: m.chain_target_details({ target: targetIn(targetFixture, 'tfc:anvil/copper_pickaxe_head') }),
      }),
    )
    .toBeVisible()
})
