import SearchBox from '../../../src/lib/components/SearchBox.svelte'
import { page } from 'vitest/browser'
import { renderWith } from '../support/render'
import { chainDataset, pickerDataset } from '../../fixtures/datasets'

async function renderSearch(locale: 'en' | 'ru' = 'en') {
  const onselect = vi.fn()
  const tl = await renderWith(SearchBox, { dataset: pickerDataset(), locale, onselect })
  const { appState } = tl.stores
  return { ...tl, screen: tl, appState, onselect }
}

test('on a short phone screen result rows do not overlap', async () => {
  // Regression: in the height-limited panel every grid row shrank to its 52 px minimum, so a two-line subtitle was
  // drawn over the next row's title.
  await page.viewport(360, 420)
  const d = pickerDataset()
  const base = d.recipes[0]!
  d.families.push(
    ...Array.from({ length: 12 }, (_, i) => ({
      key: `long_${i}`,
      name: {
        en: `Copper thing number ${i} with a rather long name that wraps`,
        ru: `Длинная медная вещь ${i}`,
      },
      group: 'tool' as const,
    })),
  )
  d.recipes.push(
    ...Array.from({ length: 12 }, (_, i) => ({
      ...base,
      id: `tfc:anvil/copper_long_${i}`,
      family: `long_${i}`,
    })),
  )
  const screen = await renderWith(SearchBox, { dataset: d, locale: 'en', onselect: vi.fn() })
  await screen.getByLabelText('Search recipes').fill('copper')
  const rows = screen
    .getByTestId('search-result')
    .all()
    .map((x) => x.element() as HTMLElement)
  expect(rows.length).toBeGreaterThan(8)
  for (const [i, row] of rows.entries()) {
    expect(row.scrollHeight, `row ${i} content fits`).toBeLessThanOrEqual(row.clientHeight + 1)
    const next = rows[i + 1]
    if (next)
      expect(next.getBoundingClientRect().top).toBeGreaterThanOrEqual(row.getBoundingClientRect().bottom)
  }
})

test.each(['en', 'ru'] as const)(
  'weld search subtitles name both localized inputs at 360 px (%s)',
  async (locale) => {
    await page.viewport(360, 740)
    try {
      const tl = await renderWith(
        SearchBox,
        { dataset: chainDataset(), locale, onselect: vi.fn() },
        { locale },
      )
      await tl.getByRole('combobox').fill('chestplate')
      // the weld row: the one whose subtitle names its two inputs
      const weld = locale === 'en' ? /^Weld:/ : /^Сварка:/
      await expect.poll(() => tl.getByRole('option').all().length).toBeGreaterThan(0)
      const row = tl
        .getByRole('option')
        .all()
        .find((o) => weld.test(o.element().querySelector('small')?.textContent?.trim() ?? ''))!
      const box = row.element().getBoundingClientRect()
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
    } finally {
      await page.viewport(1280, 720)
    }
  },
)

test('the panel ends inside the visible viewport, above an on-screen keyboard', async () => {
  await page.viewport(360, 380)
  const { screen } = await renderSearch()
  await screen.getByLabelText('Search recipes').fill('copp')
  const panel = document.querySelector<HTMLElement>('.panel')!
  await expect.poll(() => panel.style.getPropertyValue('--fit')).not.toBe('')
  expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.visualViewport!.height)
})
