import { freshStores, lastStores } from './helpers'
import type { Dataset } from '../../src/lib/data/schema'
import { minimalDataset } from '../data/fixtures'
import { MemoryStorage, setLocalStorage } from '../state/helpers'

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
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: SearchBox } = await import('../../src/lib/components/SearchBox.svelte')
  const onselect = vi.fn()
  tl.render(SearchBox, {
    props: { dataset: pickerDataset(), locale, onselect },
    context: (await freshStores()).context,
  })
  return { ...tl, onselect }
}

test('search looks through every tab and metal, so a match is never hidden', async () => {
  const { screen, fireEvent } = await renderSearch()
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'tree tap' } })
  expect(screen.getAllByTestId('search-result').map((x) => x.dataset.recipe)).toEqual(['afc:anvil/tree_tap'])
})

test('search by metal and item: "bronze pickaxe"', async () => {
  const { screen, fireEvent } = await renderSearch()
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'bronze pickaxe' } })
  expect(screen.getAllByTestId('search-result').map((x) => x.dataset.recipe)).toEqual([
    'tfc:anvil/bronze_pickaxe_head',
  ])
})

test('search by metal and item in russian: "медь кирка"', async () => {
  const { screen, fireEvent } = await renderSearch('ru')
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'медь кирка' } })
  expect(screen.getAllByTestId('search-result').map((x) => x.dataset.recipe)).toEqual([
    'tfc:anvil/copper_pickaxe_head',
  ])
})

test('picking a search result switches the tab and metal to it', async () => {
  const { screen, fireEvent, onselect } = await renderSearch()
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'bronze pickaxe' } })
  await fireEvent.click(screen.getAllByTestId('search-result')[0]!)
  expect(onselect).toHaveBeenCalledWith('family:pickaxe_head')
  const { appState } = lastStores()
  expect(appState.ui).toMatchObject({ group: 'tool', metal: 'bronze' })
})

test('the results panel opens while typing and closes when the text is cleared', async () => {
  const { screen, fireEvent } = await renderSearch()
  const search = screen.getByLabelText('Search recipes')
  expect(screen.queryByRole('listbox')).toBeNull()
  await fireEvent.input(search, { target: { value: 'tap' } })
  expect(screen.getByRole('listbox')).toBeInTheDocument()
  await fireEvent.input(search, { target: { value: '' } })
  expect(screen.queryByRole('listbox')).toBeNull()
})

test('picking a result clears the search and closes the panel', async () => {
  const { screen, fireEvent } = await renderSearch()
  const search = screen.getByLabelText('Search recipes') as HTMLInputElement
  await fireEvent.input(search, { target: { value: 'tree tap' } })
  await fireEvent.click(screen.getAllByTestId('search-result')[0]!)
  expect(search.value).toBe('')
  expect(screen.queryByRole('listbox')).toBeNull()
})

test('russian adjective search: "медный кирка" finds the copper pickaxe', async () => {
  const { screen, fireEvent } = await renderSearch('ru')
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'медный кирка' } })
  expect(screen.getAllByTestId('search-result').map((x) => x.dataset.recipe)).toEqual([
    'tfc:anvil/copper_pickaxe_head',
  ])
})

describe('keyboard choice from search results', () => {
  async function typed(text = 'pickaxe') {
    const r = await renderSearch()
    const search = r.screen.getByRole('combobox', { name: 'Search recipes' })
    await r.fireEvent.input(search, { target: { value: text } })
    return { ...r, search }
  }
  const active = (screen: typeof import('@testing-library/svelte').screen) =>
    screen.queryAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')?.dataset.recipe

  test('arrow down moves through the results and enter picks one', async () => {
    const { search, fireEvent, screen, onselect } = await typed()
    await fireEvent.keyDown(search, { key: 'ArrowDown' })
    expect(active(screen)).toBe('tfc:anvil/copper_pickaxe_head')
    await fireEvent.keyDown(search, { key: 'ArrowDown' })
    expect(active(screen)).toBe('tfc:anvil/bronze_pickaxe_head')
    expect(search.getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[1]!.id)
    await fireEvent.keyDown(search, { key: 'Enter' })
    expect(onselect).toHaveBeenCalledWith('family:pickaxe_head')
    const { appState } = lastStores()
    expect(appState.ui.metal).toBe('bronze')
  })

  test('arrow up from the top wraps to the last result, and down from the last wraps to the first', async () => {
    const { search, fireEvent, screen } = await typed()
    const options = screen.getAllByRole('option').map((o) => o.dataset.recipe)
    await fireEvent.keyDown(search, { key: 'ArrowUp' })
    expect(active(screen)).toBe(options.at(-1))
    await fireEvent.keyDown(search, { key: 'ArrowDown' })
    expect(active(screen)).toBe(options[0])
  })

  test('enter with nothing highlighted picks the first result', async () => {
    const { search, fireEvent, onselect } = await typed('tree tap')
    await fireEvent.keyDown(search, { key: 'Enter' })
    expect(onselect).toHaveBeenCalledWith('recipe:afc:anvil/tree_tap')
  })

  test('typing again clears the highlight', async () => {
    const { search, fireEvent, screen } = await typed()
    await fireEvent.keyDown(search, { key: 'ArrowDown' })
    await fireEvent.input(search, { target: { value: 'pickaxe head' } })
    expect(active(screen)).toBeUndefined()
  })

  test('escape clears the search', async () => {
    const { search, fireEvent, screen } = await typed()
    await fireEvent.keyDown(search, { key: 'Escape' })
    expect((search as HTMLInputElement).value).toBe('')
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('keyboard shortcut', () => {
  test('ctrl+k focuses the search from anywhere', async () => {
    const { screen, fireEvent } = await renderSearch()
    await fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(document.activeElement).toBe(screen.getByLabelText('Search recipes'))
  })

  test('cmd+k works too', async () => {
    const { screen, fireEvent } = await renderSearch()
    await fireEvent.keyDown(window, { key: 'K', metaKey: true })
    expect(document.activeElement).toBe(screen.getByLabelText('Search recipes'))
  })

  test('ctrl+k works on a russian keyboard layout (the key reads "л")', async () => {
    // Regression: with the Russian layout the shortcut fell through to the browser's address bar.
    const { screen, fireEvent } = await renderSearch()
    await fireEvent.keyDown(window, { key: 'л', code: 'KeyK', ctrlKey: true })
    expect(document.activeElement).toBe(screen.getByLabelText('Search recipes'))
  })

  test('the field shows the shortcut hint', async () => {
    const { screen } = await renderSearch()
    expect(screen.getByText('Ctrl K')).toBeInTheDocument()
  })
})

test('picking a standalone recipe that has a metal opens that metal page, not Other', async () => {
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: SearchBox } = await import('../../src/lib/components/SearchBox.svelte')
  const st = await freshStores()
  const { appState } = st
  const d = pickerDataset()
  d.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!.metal = 'copper'
  tl.render(SearchBox, {
    props: { dataset: d, locale: 'en', onselect: vi.fn() },
    context: st.context,
  })
  await tl.fireEvent.input(tl.screen.getByLabelText('Search recipes'), { target: { value: 'tree tap' } })
  await tl.fireEvent.click(tl.screen.getAllByTestId('search-result')[0]!)
  expect(appState.ui.metal).toBe('copper')
  expect(appState.ui.group).not.toBe('other')
})
