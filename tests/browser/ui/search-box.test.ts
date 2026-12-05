import SearchBox from '../../../src/lib/components/SearchBox.svelte'
import { page, userEvent } from 'vitest/browser'
import { renderWith } from '../helpers'
import type { Dataset } from '../../../src/lib/data/schema'
import { minimalDataset } from '../../fixtures/datasets'

function pickerDataset(): Dataset {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze', ru: 'бронза' }, tier: 2 })
  d.families.push({ key: 'sword_blade', name: { en: 'Sword Blade' }, group: 'tool' })
  const base = d.recipes[0]!
  d.recipes.push(
    { ...base, id: 'tfc:anvil/bronze_pickaxe_head', metal: 'bronze', tier: 2 },
    { ...base, id: 'tfc:anvil/copper_sword_blade', family: 'sword_blade', metal: 'copper' },
  )
  return d
}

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
    const { search, screen, onselect, appState } = await typed()
    await userEvent.keyboard('{ArrowDown}')
    expect(active(screen)).toBe('tfc:anvil/copper_pickaxe_head')
    await userEvent.keyboard('{ArrowDown}')
    expect(active(screen)).toBe('tfc:anvil/bronze_pickaxe_head')
    expect(search.element().getAttribute('aria-activedescendant')).toBe(
      screen.getByRole('option').all()[1]!.element().id,
    )
    await userEvent.keyboard('{Enter}')
    expect(onselect).toHaveBeenCalledWith('family:pickaxe_head')
    expect(appState.ui.metal).toBe('bronze')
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
