import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainBuilder, chainDataset, pickerDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { containing, pageRoot, touchTargets } from '../support/queries'

beforeEach(() => page.viewport(360, 740))

test.each(['en', 'ru'] as const)('weld tiles in Armor fit 360 px (%s)', async (locale) => {
  const d = chainDataset()
  await renderApp({ dataset: d, locale, hash: '#/m/wrought_iron?seed=12345' })
  const armor = page.getByRole('group', { name: m.group_armor(), exact: true })
  await expect.poll(() => armor.elements().length).toBe(2)
  await expect.poll(() => touchTargets(armor)).toBeTouchSized()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})

test('long Russian weld titles reserve room for the badge at 360px', async () => {
  const base = chainDataset()
  const weld = base.welds.at(-1)!
  const family = base.families.find((f) => f.key === weld.family)!
  const longName = Array(5).fill(family.name.ru!).join(' ')
  const d = chainBuilder({ ...base, families: base.families.filter((f) => f.key !== family.key) })
    .family(family.key, { en: family.name.en, ru: longName, group: family.group })
    .build()
  await renderApp({ dataset: d, hash: '#/m/wrought_iron?seed=12345', locale: 'ru' })
  const tile = page.getByRole('button', { name: containing(longName) })
  await expect.element(tile).toBeVisible()
  const title = tile.getByText(longName, { exact: true })
  const badge = tile.getByRole('img', { name: m.chain_weld_step() })
  await expect.element(title).toBeVisible()
  await expect.element(title).not.toOverlap(badge)
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})

test('grouped favourites fit 360 px and the toggle has a 44 px touch target', async () => {
  await renderApp({
    dataset: pickerDataset(),
    hash: '#/fav?seed=1',
    stored: { favourites: ['tfc:anvil/copper_pickaxe_head'] },
  })
  await expect.element(page.getByRole('button', { name: m.fav_group_by_metal() })).toBeTouchSized()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})
