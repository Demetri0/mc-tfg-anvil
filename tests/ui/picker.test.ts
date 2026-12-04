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

export async function renderPicker(locale: 'en' | 'ru' = 'en') {
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: RecipePicker } = await import('../../src/lib/components/RecipePicker.svelte')
  const onselect = vi.fn()
  tl.render(RecipePicker, {
    props: { dataset: pickerDataset(), locale, onselect },
    context: (await freshStores()).context,
  })
  const { appState } = lastStores()
  return { ...tl, onselect, appState }
}

test('the chosen metal filters the grid to recipes in that metal', async () => {
  const { screen, appState } = await renderPicker()
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.sel)).toEqual([
    'family:pickaxe_head',
    'family:sword_blade',
  ])
  appState.setUi({ metal: 'bronze' })
  await Promise.resolve()
  await new Promise((r) => setTimeout(r))
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.sel)).toEqual(['family:pickaxe_head'])
})

test('clicking an item selects it', async () => {
  const { screen, fireEvent, onselect } = await renderPicker()
  await fireEvent.click(screen.getAllByTestId('recipe-item')[0]!)
  expect(onselect).toHaveBeenCalledWith('family:pickaxe_head')
})

test('russian names show in russian with the english name on a line below, falling back to english', async () => {
  const { screen } = await renderPicker('ru')
  const items = screen
    .getAllByTestId('recipe-item')
    .map((x) => [
      x.querySelector('.title')!.textContent!.trim(),
      x.querySelector('.alt')?.textContent?.trim(),
    ])
  // the English name goes on its own grey line below, without brackets
  expect(items).toEqual([
    ['оголовье кирки', 'Pickaxe Head'],
    ['Sword Blade', undefined],
  ])
})

test('english shows no brackets', async () => {
  const { screen } = await renderPicker('en')
  const items = screen
    .getAllByTestId('recipe-item')
    .map((x) => x.querySelector('.title')!.textContent!.trim())
  expect(items).toEqual(['Pickaxe Head', 'Sword Blade'])
})

test('the other group lists standalone recipes by output name', async () => {
  const { screen, appState } = await renderPicker()
  appState.setUi({ group: 'other' })
  await new Promise((r) => setTimeout(r))
  expect(screen.getAllByTestId('recipe-item').map((x) => x.dataset.sel)).toEqual([
    'recipe:afc:anvil/tree_tap',
  ])
  expect(screen.getByText('Tree Tap')).toBeInTheDocument()
})

test('the grid is grouped by input material, each group with its own heading', async () => {
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: RecipePicker } = await import('../../src/lib/components/RecipePicker.svelte')
  const d = pickerDataset()
  d.families.push({ key: 'mace_head', name: { en: 'Mace Head' }, group: 'tool' })
  d.recipes.push({
    ...d.recipes[0]!,
    id: 'tfc:anvil/copper_mace_head',
    family: 'mace_head',
    input: { item: '#forge:double_ingots/copper', name: { en: 'Copper Double Ingot' } },
  })
  tl.render(RecipePicker, {
    props: { dataset: d, locale: 'en', onselect: vi.fn() },
    context: (await freshStores()).context,
  })
  const groups = tl.screen.getAllByRole('group', { name: /^From:/ })
  expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual([
    'From: Copper Ingot',
    'From: Copper Double Ingot',
  ])
  expect(
    tl
      .within(groups[0]!)
      .getAllByTestId('recipe-item')
      .map((x) => x.dataset.sel),
  ).toEqual(['family:pickaxe_head', 'family:sword_blade'])
  expect(
    tl
      .within(groups[1]!)
      .getAllByTestId('recipe-item')
      .map((x) => x.dataset.sel),
  ).toEqual(['family:mace_head'])
  expect(groups[0]!.textContent).not.toMatch(/from: Copper Ingot/)
})

test('inputs with the same name form one group even when one is a tag and one an item', async () => {
  // Regression: "#forge:ingots/copper" and "minecraft:copper_ingot" both read "Copper Ingot" but made two groups.
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: RecipePicker } = await import('../../src/lib/components/RecipePicker.svelte')
  const d = pickerDataset()
  const sword = d.recipes.find((r) => r.family === 'sword_blade')!
  sword.input = { item: 'minecraft:copper_ingot', name: { en: 'Copper Ingot', ru: 'Медный слиток' } }
  tl.render(RecipePicker, {
    props: { dataset: d, locale: 'en', onselect: vi.fn() },
    context: (await freshStores()).context,
  })
  expect(tl.screen.getAllByRole('group', { name: /^From:/ })).toHaveLength(1)
})

test('with a known form the group heading is short: the form with the material icon', async () => {
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: RecipePicker } = await import('../../src/lib/components/RecipePicker.svelte')
  const d = pickerDataset()
  for (const r of d.recipes) r.input = { ...r.input, kind: { en: 'Ingot', ru: 'Слиток' }, icon: 1 }
  tl.render(RecipePicker, {
    props: { dataset: d, locale: 'ru', onselect: vi.fn() },
    context: (await freshStores()).context,
  })
  const group = tl.screen.getByRole('group', { name: /Слиток/ })
  const head = group.querySelector('.input-head')!
  expect(head.textContent!.replace(/\s+/g, ' ').trim()).toBe('Слиток (Ingot)')
  expect(head.querySelector('.ico')).not.toBeNull()
})

test('a metal page groups recipes by input first, then into faint Tools / Armor / Parts subgroups', async () => {
  vi.resetModules()
  document.body.innerHTML = ''
  setLocalStorage(new MemoryStorage())
  const tl = await import('@testing-library/svelte')
  const { default: RecipePicker } = await import('../../src/lib/components/RecipePicker.svelte')
  const { appState } = lastStores()
  const d = pickerDataset()
  d.families.push(
    { key: 'helmet', name: { en: 'Helmet' }, group: 'armor' },
    { key: 'chestplate', name: { en: 'Chestplate' }, group: 'armor' },
  )
  const plate = { item: '#forge:plates/bronze', name: { en: 'Bronze Plate' } }
  d.recipes.push(
    { ...d.recipes[0]!, id: 'tfc:anvil/bronze_helmet', family: 'helmet', metal: 'bronze', group: 'armor' },
    {
      ...d.recipes[0]!,
      id: 'tfc:anvil/bronze_chestplate',
      family: 'chestplate',
      metal: 'bronze',
      group: 'armor',
      input: plate,
    },
  )
  appState.setUi({ metal: 'bronze', group: 'tool' })
  tl.render(RecipePicker, {
    props: { dataset: d, locale: 'en', onselect: vi.fn() },
    context: (await freshStores()).context,
  })
  // the input is the top level; no top-level Tools / Armor sections any more
  expect(tl.screen.queryAllByRole('region')).toEqual([])
  const inputs = tl.screen.getAllByRole('group', { name: /^From:/ })
  expect(inputs.map((g) => g.getAttribute('aria-label'))).toEqual([
    'From: Copper Ingot',
    'From: Bronze Plate',
  ])
  const cats = (g: HTMLElement) =>
    tl
      .within(g)
      .getAllByRole('group', { name: /^(Tools|Armor|Parts|Other)$/ })
      .map((c) => [
        c.getAttribute('aria-label'),
        tl
          .within(c)
          .getAllByTestId('recipe-item')
          .map((x) => x.dataset.recipe),
      ])
  expect(cats(inputs[0]!)).toEqual([
    ['Tools', ['tfc:anvil/bronze_pickaxe_head']],
    ['Armor', ['tfc:anvil/bronze_helmet']],
  ])
  expect(cats(inputs[1]!)).toEqual([['Armor', ['tfc:anvil/bronze_chestplate']]])
  // the category is a quiet second-level label, under the input heading
  const label = inputs[0]!.querySelector('.cat-head')!
  expect(label.textContent!.trim()).toMatch(/^Tools/)
  expect(inputs[0]!.querySelector('.input-head')!.compareDocumentPosition(label)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
})

describe('standalone recipes made from a metal', () => {
  async function render(group: 'tool' | 'other') {
    vi.resetModules()
    document.body.innerHTML = ''
    setLocalStorage(new MemoryStorage())
    const tl = await import('@testing-library/svelte')
    const { default: RecipePicker } = await import('../../src/lib/components/RecipePicker.svelte')
    const { appState } = lastStores()
    const d = pickerDataset()
    d.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!.metal = 'copper'
    d.recipes.push({
      ...d.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!,
      id: 'tfc:anvil/paper',
      metal: undefined,
    })
    appState.setUi({ metal: 'copper', group })
    tl.render(RecipePicker, {
      props: { dataset: d, locale: 'en', onselect: vi.fn() },
      context: (await freshStores()).context,
    })
    return tl
  }

  test('show on their metal page in an Other section', async () => {
    const tl = await render('tool')
    const other = tl.screen.getByRole('group', { name: 'Other' })
    expect(
      tl
        .within(other)
        .getAllByTestId('recipe-item')
        .map((x) => x.dataset.recipe),
    ).toEqual(['afc:anvil/tree_tap'])
  })

  test('the Other page keeps only recipes without a metal', async () => {
    const tl = await render('other')
    expect(tl.screen.getAllByTestId('recipe-item').map((x) => x.dataset.recipe)).toEqual(['tfc:anvil/paper'])
  })
})
