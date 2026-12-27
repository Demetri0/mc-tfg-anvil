import { tick } from 'svelte'
import RecipePicker from '../../../src/lib/components/RecipePicker.svelte'
import { page } from 'vitest/browser'
import { renderApp, renderWith } from '../support/render'
import { chainDataset, pickerDataset } from '../../fixtures/datasets'

async function renderPicker(locale: 'en' | 'ru' = 'en') {
  const onselect = vi.fn()
  const tl = await renderWith(RecipePicker, { dataset: pickerDataset(), locale, onselect })
  const { appState } = tl.stores
  return { ...tl, screen: tl, onselect, appState }
}

test.each(['en', 'ru'] as const)('weld tiles in Armor fit 360 px (%s)', async (locale) => {
  await page.viewport(360, 740)
  try {
    const d = chainDataset()
    d.anvils!['2']!.icon = 1
    const app = await renderApp({ dataset: d, locale, hash: '#/m/wrought_iron?seed=12345' })
    const armor = app.getByRole('group', { name: locale === 'en' ? 'Armor' : 'Броня', exact: true })
    const tile = armor.getByRole('button', {
      name: locale === 'en' ? /^(Weld )?chestplate/ : /^(Сварка )?Нагрудник/,
    })
    await expect.element(tile).toBeInTheDocument()
    const box = tile.element().getBoundingClientRect()
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
  } finally {
    await page.viewport(1280, 720)
  }
})

test('grouped favourites fit 360 px and the toggle has a 44 px touch target', async () => {
  await page.viewport(360, 740)
  try {
    const { screen, appState } = await renderPicker()
    appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
    appState.setUi({ group: 'fav' })
    await tick()
    const toggle = screen.getByRole('button', { name: 'Group by metal' }).element()
    expect(toggle.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(toggle.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
  } finally {
    await page.viewport(1280, 800)
  }
})
