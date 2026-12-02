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

const tabCount = (screen: typeof import('@testing-library/svelte').screen, name: string) =>
  screen.getByRole('tab', { name: new RegExp(name) }).querySelector('.n')!.textContent

test('tab counts follow the search text', async () => {
  const { screen, fireEvent } = await renderPicker()
  expect(tabCount(screen, 'Tools')).toBe('2')
  await fireEvent.input(screen.getByLabelText('Search recipes'), { target: { value: 'tree tap' } })
  expect(tabCount(screen, 'Tools')).toBe('0')
  expect(tabCount(screen, 'Other')).toBe('1')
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
