import SearchBox from '../../../src/lib/components/SearchBox.svelte'
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderWith } from '../support/render'
import { pickerDataset } from '../../fixtures/datasets'
import { startingWith } from '../support/queries'

test.each(['light', 'dark'])(
  '%s favourite results have a corner mark and a hidden text marker',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    const d = pickerDataset()
    const favouriteName = d.recipes.find((r) => r.id === 'tfc:anvil/copper_pickaxe_head')!.output.name.en
    const plainName = d.recipes.find((r) => r.id === 'tfc:anvil/copper_sword_blade')!.output.name.en
    await renderWith(
      SearchBox,
      { dataset: d, locale: 'en', onselect: vi.fn() },
      {
        stored: { favourites: ['tfc:anvil/copper_pickaxe_head'] },
      },
    )
    await page.getByRole('combobox', { name: m.search_label() }).fill('copper')
    const favourite = page.getByRole('option', { name: startingWith(`${m.fav_marker()} ${favouriteName}`) })
    const plain = page.getByRole('option', { name: startingWith(plainName) })
    await expect
      .poll(() => getComputedStyle(favourite.element()).backgroundColor, { message: theme })
      .toBe(getComputedStyle(plain.element()).backgroundColor)
    await expect
      .poll(() => getComputedStyle(favourite.element(), '::before').width, { message: theme })
      .toBe('10px')
    await expect
      .element(favourite.getByText(m.fav_marker(), { exact: true }), { message: theme })
      .toHaveClass('sr-only')
    await expect.poll(() => favourite.element().textContent, { message: theme }).not.toContain('★')
  },
)
