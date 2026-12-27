import SearchBox from '../../../src/lib/components/SearchBox.svelte'
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { dataset, manyRecipes } from '../../fixtures/dataset-builder'
import { chainDataset, minimalDataset, pickerDataset } from '../../fixtures/datasets'
import { renderWith } from '../support/render'
import { pageRoot, touchTargets } from '../support/queries'

const results = () => page.getByRole('option')

test.each(Array.from({ length: 11 }, (_, i) => i))(
  'on a short phone screen result row %i does not overlap the next',
  async (i) => {
    // Regression: height-limited rows shrank until a subtitle overlapped the next title.
    await page.viewport(360, 420)
    const builder = dataset(pickerDataset())
    for (let j = 0; j < 12; j++) {
      const en = `Copper thing number ${j} with a rather long name that wraps`
      builder
        .family(`long_${j}`, { en, group: 'tool' })
        .item(`test:long_${j}`, { en })
        .recipe(`test:long_${j}`, {
          input: 'tfc:metal/ingot/copper',
          output: `test:long_${j}`,
          family: `long_${j}`,
          metal: 'copper',
        })
    }
    const d = builder.build()
    await renderWith(SearchBox, { dataset: d, locale: 'en', onselect: vi.fn() })
    await page.getByRole('combobox', { name: m.search_label() }).fill('copper')
    await expect.poll(() => results().elements().length).toBeGreaterThan(12)
    await expect.poll(() => results()).toHaveContentFit(1)
    await expect.element(results().nth(i + 1)).not.toOverlap(results().nth(i))
    await expect.element(results().nth(i + 1)).toStartBelow(results().nth(i), 20)
  },
)

test.each(['en', 'ru'] as const)(
  'weld search subtitles name both localized inputs at 360 px (%s)',
  async (locale) => {
    await page.viewport(360, 740)
    await renderWith(SearchBox, { dataset: chainDataset(), locale, onselect: vi.fn() }, { locale })
    await page.getByRole('combobox', { name: m.search_label() }).fill('chestplate')
    await expect.element(results().first()).toBeVisible()
    await expect.poll(() => touchTargets(page.getByRole('listbox'))).toBeTouchSized()
    await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
  },
)

test('the panel ends inside the visible viewport, above an on-screen keyboard', async () => {
  await page.viewport(360, 380)
  // 65 rows are far taller than the 380 px left above the keyboard, so only the panel's own limit keeps it inside
  const many = manyRecipes(dataset(minimalDataset()), 'batch', 65).build()
  await renderWith(SearchBox, { dataset: many, locale: 'en', onselect: vi.fn() })
  await page.getByRole('combobox', { name: m.search_label() }).fill('batch')
  await expect.element(page.getByRole('listbox')).toBeVisible()
  await expect.element(page.getByRole('listbox')).toEndInVisualViewport()
})
