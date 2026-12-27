import SearchBox from '../../../src/lib/components/SearchBox.svelte'
import { page, userEvent } from 'vitest/browser'
import { renderWith } from '../support/render'
import { chainDataset, pickerDataset } from '../../fixtures/datasets'

async function renderSearch(locale: 'en' | 'ru' = 'en') {
  const onselect = vi.fn()
  const tl = await renderWith(SearchBox, { dataset: pickerDataset(), locale, onselect })
  const { appState } = tl.stores
  return { ...tl, screen: tl, appState, onselect }
}

test('search looks through every tab and metal, so a match is never hidden', async () => {
  const { screen } = await renderSearch()
  await screen.getByLabelText('Search recipes').fill('tree tap')
  expect(
    screen
      .getByTestId('search-result')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.recipe),
  ).toEqual(['afc:anvil/tree_tap'])
})

test('search by metal and item: "bronze pickaxe"', async () => {
  const { screen } = await renderSearch()
  await screen.getByLabelText('Search recipes').fill('bronze pickaxe')
  expect(
    screen
      .getByTestId('search-result')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.recipe),
  ).toEqual(['tfc:anvil/bronze_pickaxe_head'])
})

test('search by metal and item in russian: "медь кирка"', async () => {
  const { screen } = await renderSearch('ru')
  await screen.getByLabelText('Search recipes').fill('медь кирка')
  expect(
    screen
      .getByTestId('search-result')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.recipe),
  ).toEqual(['tfc:anvil/copper_pickaxe_head'])
})

test('picking a search result switches the tab and metal to it', async () => {
  const { screen, onselect, appState } = await renderSearch()
  await screen.getByLabelText('Search recipes').fill('bronze pickaxe')
  await screen.getByTestId('search-result').all()[0]!.click()
  expect(onselect).toHaveBeenCalledWith('family:pickaxe_head')
  expect(appState.ui).toMatchObject({ group: 'tool', metal: 'bronze' })
})

test('the results panel opens while typing and closes when the text is cleared', async () => {
  const { screen } = await renderSearch()
  const search = screen.getByLabelText('Search recipes')
  await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
  await search.fill('tap')
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()
  await search.fill('')
  await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
})

test('picking a result clears the search and closes the panel', async () => {
  const { screen } = await renderSearch()
  const search = screen.getByLabelText('Search recipes')
  await search.fill('tree tap')
  await screen.getByTestId('search-result').all()[0]!.click()
  expect((search.element() as HTMLInputElement).value).toBe('')
  await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
})

test('russian adjective search: "медный кирка" finds the copper pickaxe', async () => {
  const { screen } = await renderSearch('ru')
  await screen.getByLabelText('Search recipes').fill('медный кирка')
  expect(
    screen
      .getByTestId('search-result')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.recipe),
  ).toEqual(['tfc:anvil/copper_pickaxe_head'])
})

describe('keyboard choice from search results', () => {
  async function typed(text = 'pickaxe') {
    const r = await renderSearch()
    const search = r.screen.getByRole('combobox', { name: 'Search recipes' })
    await search.fill(text)
    return { ...r, search }
  }
  const active = (screen: Pick<typeof page, 'getByRole'>) =>
    screen
      .getByRole('option')
      .all()
      .find((o) => o.element().getAttribute('aria-selected') === 'true')
      ?.element()
      .getAttribute('data-recipe')

  test('arrow down moves through the results and enter picks one', async () => {
    // A unique metal prefix now offers its metal page before the items.
    const { search, screen, onselect, appState } = await typed('copp')
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByTestId('search-metal').element().getAttribute('aria-selected')).toBe('true')
    await userEvent.keyboard('{ArrowDown}')
    expect(active(screen)).toBe('tfc:anvil/copper_pickaxe_head')
    await userEvent.keyboard('{ArrowDown}')
    expect(active(screen)).toBe('tfc:anvil/copper_sword_blade')
    expect(search.element().getAttribute('aria-activedescendant')).toBe(
      screen.getByRole('option').all()[2]!.element().id,
    )
    await userEvent.keyboard('{Enter}')
    expect(onselect).toHaveBeenCalledWith('family:sword_blade')
    expect(appState.ui.metal).toBe('copper')
  })

  test('arrow up from the top wraps to the last result, and down from the last wraps to the first', async () => {
    const { screen } = await typed()
    const options = screen
      .getByRole('option')
      .all()
      .map((o) => (o.element() as HTMLElement).dataset.recipe)
    await userEvent.keyboard('{ArrowUp}')
    expect(active(screen)).toBe(options.at(-1))
    await userEvent.keyboard('{ArrowDown}')
    expect(active(screen)).toBe(options[0])
  })

  test('enter with nothing highlighted picks the first result', async () => {
    const { onselect } = await typed('tree tap')
    await userEvent.keyboard('{Enter}')
    expect(onselect).toHaveBeenCalledWith('recipe:afc:anvil/tree_tap')
  })

  test('typing again clears the highlight', async () => {
    const { search, screen } = await typed()
    await userEvent.keyboard('{ArrowDown}')
    await search.fill('pickaxe head')
    expect(active(screen)).toBeUndefined()
  })

  test('escape clears the search', async () => {
    const { search, screen } = await typed()
    await userEvent.keyboard('{Escape}')
    expect((search.element() as HTMLInputElement).value).toBe('')
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
  })
})

describe('keyboard shortcut', () => {
  test('ctrl+k focuses the search from anywhere', async () => {
    const { screen } = await renderSearch()
    await userEvent.keyboard('{Control>}k{/Control}')
    await expect.element(screen.getByLabelText('Search recipes')).toHaveFocus()
  })

  test('cmd+k works too', async () => {
    const { screen } = await renderSearch()
    await userEvent.keyboard('{Meta>}K{/Meta}')
    await expect.element(screen.getByLabelText('Search recipes')).toHaveFocus()
  })

  test('ctrl+k works on a russian keyboard layout (the key reads "л")', async () => {
    // Regression: with the Russian layout the shortcut fell through to the browser's address bar.
    // The OS layout cannot be switched from a test, so send the event that layout produces.
    const { screen } = await renderSearch()
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'л', code: 'KeyK', ctrlKey: true, bubbles: true }),
    )
    await expect.element(screen.getByLabelText('Search recipes')).toHaveFocus()
  })

  test('the field shows the shortcut hint', async () => {
    const { screen } = await renderSearch()
    await expect.element(screen.getByText('Ctrl K')).toBeInTheDocument()
  })
})

test('picking a standalone recipe that has a metal opens that metal page, not Other', async () => {
  const d = pickerDataset()
  d.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!.metal = 'copper'
  const tl = await renderWith(SearchBox, { dataset: d, locale: 'en', onselect: vi.fn() })
  const { appState } = tl.stores
  await tl.getByLabelText('Search recipes').fill('tree tap')
  await tl.getByTestId('search-result').all()[0]!.click()
  expect(appState.ui.metal).toBe('copper')
  expect(appState.ui.group).not.toBe('other')
})

describe('one row per item', () => {
  const recipes = (screen: Pick<typeof page, 'getByTestId'>) =>
    screen
      .getByTestId('search-result')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.recipe)

  test('an item made of several metals is one row that says how many', async () => {
    const { screen } = await renderSearch()
    await screen.getByLabelText('Search recipes').fill('pickaxe')
    expect(recipes(screen)).toEqual(['tfc:anvil/copper_pickaxe_head'])
    await expect.poll(() => screen.getByTestId('search-result').element().textContent).toMatch(/2 metals/)
  })

  test('the row opens the metal being browsed', async () => {
    const { screen, appState } = await renderSearch()
    appState.setUi({ metal: 'bronze', group: 'tool' })
    await screen.getByLabelText('Search recipes').fill('pickaxe')
    expect(recipes(screen)).toEqual(['tfc:anvil/bronze_pickaxe_head'])
    await expect.poll(() => screen.getByTestId('search-result').element().textContent).toMatch(/Bronze/)
  })

  test('a metal named in the query wins over the browsed one', async () => {
    const { screen, appState } = await renderSearch()
    appState.setUi({ metal: 'bronze', group: 'tool' })
    await screen.getByLabelText('Search recipes').fill('copper pickaxe')
    expect(recipes(screen)).toEqual(['tfc:anvil/copper_pickaxe_head'])
  })

  test('among equal matches, items made of the browsed metal come first', async () => {
    const d = pickerDataset()
    // a bronze-only blade: on the bronze page it comes before the copper-only sword blade
    d.families.push({ key: 'saw_blade', name: { en: 'Saw Blade' }, group: 'tool' })
    d.recipes.push({
      ...d.recipes[0]!,
      id: 'tfc:anvil/bronze_saw_blade',
      family: 'saw_blade',
      metal: 'bronze',
    })
    const tl = await renderWith(SearchBox, { dataset: d, locale: 'en', onselect: vi.fn() })
    await tl.getByLabelText('Search recipes').fill('blade')
    expect(recipes(tl)).toEqual(['tfc:anvil/copper_sword_blade', 'tfc:anvil/bronze_saw_blade'])
    tl.stores.appState.setUi({ metal: 'bronze', group: 'tool' })
    await expect
      .poll(() => recipes(tl))
      .toEqual(['tfc:anvil/bronze_saw_blade', 'tfc:anvil/copper_sword_blade'])
  })

  test('results are a list, one under another', async () => {
    const { screen } = await renderSearch()
    await screen.getByLabelText('Search recipes').fill('copper')
    const boxes = screen
      .getByTestId('search-result')
      .all()
      .map((x) => x.element().getBoundingClientRect())
    expect(boxes.length).toBeGreaterThan(1)
    for (const b of boxes.slice(1)) {
      expect(b.left).toBe(boxes[0]!.left)
      expect(b.top).toBeGreaterThan(boxes[0]!.top)
    }
  })
})

test('no results: the advice fits search, which already covers every metal; the count counts items', async () => {
  const { screen } = await renderSearch()
  await screen.getByLabelText('Search recipes').fill('zzqqxx')
  await expect
    .element(screen.getByText('Nothing found. Check the spelling, or type the name as the game shows it.'))
    .toBeVisible()
  await screen.getByLabelText('Search recipes').fill('pickaxe')
  await expect.element(screen.getByText('1 item found')).toBeVisible()
})

test('a query that names a metal offers its page first; Enter opens it', async () => {
  const { screen, appState } = await renderSearch()
  appState.setUi({ metal: 'bronze', group: 'tool' })
  const field = screen.getByLabelText('Search recipes')
  await field.fill('copper')
  const row = screen.getByTestId('search-metal')
  await expect.poll(() => row.element().textContent).toMatch(/Copper/)
  expect(screen.getByRole('option').all()[0]!.element()).toBe(row.element())
  await userEvent.keyboard('{Enter}')
  expect(appState.ui.metal).toBe('copper')
  expect(appState.ui.group).toBe('tool')
  await expect.element(field).toHaveValue('')
})

test('a word that matches nothing is left out, and the panel says which', async () => {
  const { screen } = await renderSearch()
  await screen.getByLabelText('Search recipes').fill('bronze pickaxe zzqqxx')
  await expect
    .element(screen.getByRole('status'))
    .toHaveTextContent('No match for every word; results without “zzqqxx”')
  expect(
    screen
      .getByTestId('search-result')
      .all()
      .map((x) => (x.element() as HTMLElement).dataset.recipe),
  ).toEqual(['tfc:anvil/bronze_pickaxe_head'])
})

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
      expect(row).toBeDefined()
      expect(row.element().querySelector('small')?.textContent?.trim()).toBe(
        locale === 'en'
          ? 'Weld: Wrought Iron unfinished chestplate + Wrought Iron double sheet'
          : 'Сварка: Незаконченный кованый нагрудник + Двойной лист кованого железа',
      )
      const box = row.element().getBoundingClientRect()
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
    } finally {
      await page.viewport(1280, 720)
    }
  },
)

describe('favourites panel', () => {
  async function starred() {
    const r = await renderSearch()
    r.appState.toggleFavourite('tfc:anvil/copper_sword_blade')
    r.appState.toggleFavourite('tfc:anvil/bronze_pickaxe_head')
    return r
  }

  test('two metals of one item both show as favourites', async () => {
    // Regression: rows were keyed by the search entry, which two metals of one family share, so Svelte threw
    const r = await renderSearch()
    r.appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
    r.appState.toggleFavourite('tfc:anvil/bronze_pickaxe_head')
    await r.screen.getByRole('combobox').click()
    await expect.element(r.screen.getByRole('status')).toHaveTextContent('Favourites')
    expect(
      r.screen
        .getByRole('option')
        .all()
        .map((o) => o.element().getAttribute('data-recipe')),
    ).toEqual(['tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_pickaxe_head'])
  })

  test('empty focus lists newest favourites and keyboard picks the second', async () => {
    const { screen, onselect, appState } = await starred()
    await screen.getByRole('combobox').click()
    await expect.element(screen.getByRole('status')).toHaveTextContent('Favourites')
    expect(
      screen
        .getByRole('option')
        .all()
        .map((o) => o.element().getAttribute('data-recipe')),
    ).toEqual(['tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_sword_blade'])
    expect(screen.container.querySelector('[data-favourite]')).toBeNull()
    expect(screen.container.querySelector('[data-testid=search-result] .sr-only')).toBeNull()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onselect).toHaveBeenCalledWith('family:sword_blade')
    expect(appState.ui.metal).toBe('copper')
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
  })

  test('empty focus without favourites opens nothing', async () => {
    const { screen } = await renderSearch()
    await screen.getByRole('combobox').click()
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
  })

  test('escape, backdrop and leaving the bar close favourites; typing shows ranked marked results', async () => {
    const { screen } = await starred()
    const search = screen.getByRole('combobox')
    await search.click()
    await userEvent.keyboard('{Escape}')
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
    await search.click()
    await userEvent.click(document.querySelector('.backdrop')!)
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
    await search.click()
    // focus moving to another control (Tab) closes it; a click on nothing focusable is the backdrop's job
    const outside = document.body.appendChild(document.createElement('button'))
    outside.focus()
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
    outside.remove()
    await search.click()
    ;(search.element() as HTMLInputElement).blur()
    await expect.element(screen.getByRole('listbox')).toBeInTheDocument()
    await userEvent.click(document.querySelector('.backdrop')!)
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
    await search.fill('copp')
    expect(screen.getByTestId('search-result').all()[0]!.element().getAttribute('data-recipe')).toBe(
      'tfc:anvil/copper_sword_blade',
    )
    await expect.element(screen.getByText('Favourite', { exact: true })).toHaveClass('sr-only')
    expect(screen.container.querySelector('[data-favourite]')).not.toBeNull()
  })
})

test.each(['Control', 'Meta'])(
  '%s+K reopens favourites while search retains focus after Escape',
  async (modifier) => {
    const { screen, appState } = await renderSearch()
    appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
    const search = screen.getByRole('combobox')
    await search.click()
    await userEvent.keyboard('{Escape}')
    await expect.element(search).toHaveFocus()
    await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument()
    await userEvent.keyboard(`{${modifier}>}k{/${modifier}}`)
    await expect.element(screen.getByRole('listbox')).toBeInTheDocument()
  },
)

test.each(['light', 'dark'])(
  '%s favourite results have a corner mark and a hidden text marker',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    try {
      const { screen, appState } = await renderSearch()
      appState.toggleFavourite('tfc:anvil/copper_pickaxe_head')
      await screen.getByRole('combobox').fill('copper')
      const items = screen
        .getByTestId('search-result')
        .all()
        .map((x) => x.element())
      const favourite = items.find((x) => x.hasAttribute('data-favourite'))!
      const plain = items.find((x) => !x.hasAttribute('data-favourite'))!
      expect(getComputedStyle(favourite).backgroundColor).toBe(getComputedStyle(plain).backgroundColor)
      expect(getComputedStyle(favourite, '::before').width).toBe('10px')
      expect(favourite.querySelector('.sr-only')?.textContent).toBe('Favourite')
      expect(favourite.textContent).not.toContain('★')
    } finally {
      delete document.documentElement.dataset.theme
    }
  },
)

describe('recent items', () => {
  test('an empty field lists recently opened items, after favourites and without repeating them', async () => {
    const { screen, appState } = await renderSearch() // renders with fresh storage
    localStorage.setItem(
      'mc-tfg-anvil:recent',
      JSON.stringify(['tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_sword_blade']),
    )
    await screen.getByRole('combobox').click()
    await expect.element(screen.getByRole('status')).toHaveTextContent('Recent')
    const ids = () =>
      screen
        .getByRole('option')
        .all()
        .map((o) => o.element().getAttribute('data-recipe'))
    expect(ids()).toEqual(['tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_sword_blade'])
    await userEvent.keyboard('{Escape}')
    appState.toggleFavourite('tfc:anvil/copper_sword_blade')
    await screen.getByRole('combobox').click()
    await expect.element(screen.getByRole('status')).toHaveTextContent('Favourites')
    expect(ids()).toEqual(['tfc:anvil/copper_sword_blade', 'tfc:anvil/bronze_pickaxe_head'])
    await expect.element(screen.getByText('Recent', { exact: true })).toBeVisible()
  })
})

test('the panel ends inside the visible viewport, above an on-screen keyboard', async () => {
  await page.viewport(360, 380)
  const { screen } = await renderSearch()
  await screen.getByLabelText('Search recipes').fill('copp')
  const panel = document.querySelector<HTMLElement>('.panel')!
  await expect.poll(() => panel.style.getPropertyValue('--fit')).not.toBe('')
  expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.visualViewport!.height)
})

test('screen readers hear the count once typing pauses, not on every key', async () => {
  const { screen } = await renderSearch()
  await screen.getByLabelText('Search recipes').fill('pickaxe')
  const announce = screen.getByTestId('search-announce')
  expect(announce.element().textContent).toBe('')
  await expect.element(announce).toHaveTextContent('1 item found')
})

test('large searches render in batches and keyboard navigation reaches the last result', async () => {
  await page.viewport(360, 740)
  const d = pickerDataset()
  const base = d.recipes[0]!
  for (let i = 0; i < 65; i++) {
    d.families.push({ key: `batch_${i}`, name: { en: `Batch ${i}` }, group: 'tool' })
    d.recipes.push({
      ...base,
      id: `test:batch_${i}`,
      family: `batch_${i}`,
      output: { ...base.output, name: { en: `Batch ${i}` } },
    })
  }
  const onselect = vi.fn()
  const screen = await renderWith(SearchBox, { dataset: d, locale: 'en', onselect })
  const input = screen.getByRole('combobox')
  await input.fill('batch')
  expect(screen.getByTestId('search-result').all()).toHaveLength(30)
  await userEvent.keyboard('{ArrowUp}')
  await expect.poll(() => screen.getByTestId('search-result').all().length).toBe(65)
  const active = screen
    .getByRole('option')
    .all()
    .find((r) => r.element().getAttribute('aria-selected') === 'true')!
  expect(active.element().getAttribute('aria-posinset')).toBe('65')
  expect(active.element().getAttribute('aria-setsize')).toBe('65')
  await userEvent.keyboard('{Enter}')
  expect(onselect).toHaveBeenCalledWith(expect.stringMatching(/^family:batch_/))
})

test('large searches reveal further results when scrolled', async () => {
  await page.viewport(360, 740)
  const d = pickerDataset()
  const base = d.recipes[0]!
  for (let i = 0; i < 65; i++) {
    d.families.push({ key: `scroll_${i}`, name: { en: `Scroll ${i}` }, group: 'tool' })
    d.recipes.push({
      ...base,
      id: `test:scroll_${i}`,
      family: `scroll_${i}`,
      output: { ...base.output, name: { en: `Scroll ${i}` } },
    })
  }
  const screen = await renderWith(SearchBox, { dataset: d, locale: 'en', onselect: vi.fn() })
  await screen.getByRole('combobox').fill('scroll')
  const list = screen.getByRole('listbox').element() as HTMLElement
  list.scrollTop = list.scrollHeight
  list.dispatchEvent(new Event('scroll'))
  await expect.poll(() => screen.getByTestId('search-result').all().length).toBeGreaterThan(30)
  await screen.getByRole('combobox').fill('copper')
  expect(screen.getByTestId('search-result').all().length).toBeLessThanOrEqual(30)
})
