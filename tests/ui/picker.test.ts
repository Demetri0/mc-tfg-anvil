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

async function renderPicker(locale: 'en' | 'ru' = 'en') {
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: RecipePicker } = await import('../../src/lib/components/RecipePicker.svelte')
  const onselect = vi.fn()
  tl.render(RecipePicker, { dataset: pickerDataset(), locale, onselect })
  return { ...tl, onselect }
}

test('search looks through every tab and metal, so a match is never hidden', async () => {
  const { screen, fireEvent } = await renderPicker()
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'tree tap' } })
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.recipe)).toEqual(['afc:anvil/tree_tap'])
  expect(screen.queryByRole('tab')).toBeNull()
})

test('search by metal and item: "bronze pickaxe"', async () => {
  const { screen, fireEvent } = await renderPicker()
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'bronze pickaxe' } })
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.recipe)).toEqual([
    'tfc:anvil/bronze_pickaxe_head',
  ])
})

test('search by metal and item in russian: "медь кирка"', async () => {
  const { screen, fireEvent } = await renderPicker('ru')
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'медь кирка' } })
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.recipe)).toEqual([
    'tfc:anvil/copper_pickaxe_head',
  ])
})

test('picking a search result switches the tab and metal to it', async () => {
  const { screen, fireEvent, onselect } = await renderPicker()
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'bronze pickaxe' } })
  await fireEvent.click(screen.getAllByTestId('recipe-item')[0]!)
  expect(onselect).toHaveBeenCalledWith('family:pickaxe_head')
  const { appState } = await import('../../src/lib/state/stores.svelte')
  expect(appState.ui).toMatchObject({ group: 'tool', metal: 'bronze' })
})

test('clearing the search brings the tabs back', async () => {
  const { screen, fireEvent } = await renderPicker()
  const search = screen.getByLabelText('Search recipes')
  await fireEvent.input(search, { target: { value: 'tap' } })
  await fireEvent.input(search, { target: { value: '' } })
  expect(screen.getAllByRole('tab')).toHaveLength(4)
})

test('a metal filters the grid to recipes in that metal', async () => {
  const { screen, fireEvent } = await renderPicker()
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.sel)).toEqual([
    'family:pickaxe_head',
    'family:sword_blade',
  ])
  await fireEvent.click(screen.getByRole('button', { name: /Bronze/ }))
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.sel)).toEqual(['family:pickaxe_head'])
})

test('clicking an item selects it', async () => {
  const { screen, fireEvent, onselect } = await renderPicker()
  await fireEvent.click(screen.getAllByTestId('recipe-item')[0]!)
  expect(onselect).toHaveBeenCalledWith('family:pickaxe_head')
})

test('russian names show in russian, falling back to english', async () => {
  const { screen } = await renderPicker('ru')
  expect(screen.getByText('оголовье кирки')).toBeInTheDocument()
  expect(screen.getByText('Sword Blade')).toBeInTheDocument()
})

test('the other tab lists standalone recipes by output name', async () => {
  const { screen, fireEvent } = await renderPicker()
  await fireEvent.click(screen.getByRole('tab', { name: /Other/ }))
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.sel)).toEqual([
    'recipe:afc:anvil/tree_tap',
  ])
  expect(screen.getByText('Tree Tap')).toBeInTheDocument()
})

test('russian adjective search: "медный кирка" finds the copper pickaxe', async () => {
  const { screen, fireEvent } = await renderPicker('ru')
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'медный кирка' } })
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.recipe)).toEqual([
    'tfc:anvil/copper_pickaxe_head',
  ])
})

describe('keyboard choice from search results', () => {
  async function typed(text = 'pickaxe') {
    const r = await renderPicker()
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
    const { appState } = await import('../../src/lib/state/stores.svelte')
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
    expect(screen.getAllByRole('tab')).toHaveLength(4)
  })
})
