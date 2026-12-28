import SearchBox from '../../../src/lib/components/SearchBox.svelte'
import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { nameIn } from '../../../src/lib/data/schema'
import { recentGoals } from '../../../src/lib/prefs'
import { isMacLike } from '../../../src/lib/platform'
import { dataset, manyRecipes } from '../../fixtures/dataset-builder'
import { chainDataset, pickerDataset } from '../../fixtures/datasets'
import { renderWith, type Setup } from '../support/render'
import { names, nameStarting, startingWith } from '../support/queries'
import { openGoalInOtherTab } from '../support/other-tab'

const results = () => page.getByRole('listbox', { name: m.search_results() }).getByRole('option')
const field = () => page.getByRole('combobox', { name: m.search_label() })
const copperPick = 'tfc:anvil/copper_pickaxe_head'
const bronzePick = 'tfc:anvil/bronze_pickaxe_head'
const copperSword = 'tfc:anvil/copper_sword_blade'
const treeTap = 'afc:anvil/tree_tap'
const title = (id: string) => pickerDataset().recipes.find((r) => r.id === id)!.output.name.en
const option = (id: string) => results().filter({ hasText: title(id) })
const namedOption = (id: string) => page.getByRole('option', { name: startingWith(title(id)) })
const selected = () => page.getByRole('option', { selected: true })

async function renderSearch(opts: Setup = {}) {
  const onselect = vi.fn()
  await renderWith(
    SearchBox,
    { dataset: opts.dataset ?? pickerDataset(), locale: opts.locale ?? 'en', onselect },
    opts,
  )
  return { onselect }
}
async function typed(text = 'pickaxe') {
  const r = await renderSearch()
  await field().fill(text)
  return r
}
async function starred() {
  return renderSearch({ stored: { favourites: [bronzePick, copperSword] } })
}

test('search looks through every tab and metal, so a match is never hidden', async () => {
  await typed('tree tap')
  await expect.poll(() => names(results())).toEqual([nameStarting(title(treeTap))])
})
test('search by metal and item: "bronze pickaxe"', async () => {
  await typed('bronze pickaxe')
  await expect.poll(() => names(results())).toEqual([nameStarting(title(bronzePick))])
})
test('picking a search result switches the tab and metal to it', async () => {
  const { onselect } = await typed('bronze pickaxe')
  await namedOption(bronzePick).click()
  await expect.poll(() => onselect.mock.calls.at(-1)?.[0]).toBe('family:pickaxe_head')
})
test('the results panel opens while typing and closes when the text is cleared', async () => {
  await renderSearch()
  await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
  await field().fill('tap')
  await expect.element(page.getByRole('listbox')).toBeInTheDocument()
  await field().fill('')
  await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
})
test('picking a result clears the search and closes the panel', async () => {
  await typed('tree tap')
  await namedOption(treeTap).click()
  await expect.element(field()).toHaveValue('')
  await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
})
test('arrow down moves through the results and enter picks one', async () => {
  const { onselect } = await typed('copp')
  await userEvent.keyboard('{ArrowDown}')
  const copper = pickerDataset().metals.find((x) => x.key === 'copper')!.name.en
  await expect
    .element(page.getByRole('option', { name: startingWith(copper), exact: false }).first())
    .toHaveAttribute('aria-selected', 'true')
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(namedOption(copperPick)).toHaveAttribute('aria-selected', 'true')
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(namedOption(copperSword)).toHaveAttribute('aria-selected', 'true')
  await expect
    .poll(
      () => field().element().getAttribute('aria-activedescendant') === namedOption(copperSword).element().id,
    )
    .toBe(true)
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => onselect.mock.calls.at(-1)?.[0]).toBe('family:sword_blade')
})
test('arrow up from the top wraps to the last result, and down from the last wraps to the first', async () => {
  await typed()
  await userEvent.keyboard('{ArrowUp}')
  await expect.element(results().last()).toHaveAttribute('aria-selected', 'true')
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(results().first()).toHaveAttribute('aria-selected', 'true')
})
test('enter with nothing highlighted picks the first result', async () => {
  const { onselect } = await typed('tree tap')
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => onselect.mock.calls.at(-1)?.[0]).toBe('recipe:afc:anvil/tree_tap')
})
test('typing again clears the highlight', async () => {
  await typed()
  await userEvent.keyboard('{ArrowDown}')
  await field().fill('pickaxe head')
  await expect.element(selected()).not.toBeInTheDocument()
})
test('escape clears the search', async () => {
  await typed()
  await userEvent.keyboard('{Escape}')
  await expect.element(field()).toHaveValue('')
  await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
})
test('ctrl+k focuses the search from anywhere', async () => {
  await renderSearch()
  await userEvent.keyboard('{Control>}k{/Control}')
  await expect.element(field()).toHaveFocus()
})
test('cmd+k works too', async () => {
  await renderSearch()
  await userEvent.keyboard('{Meta>}K{/Meta}')
  await expect.element(field()).toHaveFocus()
})
test('ctrl+k works on a russian keyboard layout (the key reads "л")', async () => {
  // Regression: with the Russian layout the shortcut fell through to the browser's address bar.
  await renderSearch()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'л', code: 'KeyK', ctrlKey: true, bubbles: true }))
  await expect.element(field()).toHaveFocus()
})
test('the field shows the shortcut hint', async () => {
  await renderSearch()
  await expect
    .element(page.getByText(isMacLike() ? m.search_shortcut_mac() : m.search_shortcut(), { exact: true }))
    .toBeInTheDocument()
})
test('picking a standalone recipe that has a metal opens that metal page, not Other', async () => {
  const d = dataset(pickerDataset())
    .item('test:copper_tap', { en: 'Copper Tap' })
    .recipe('test:anvil/copper_tap', {
      input: 'tfc:metal/ingot/copper',
      output: 'test:copper_tap',
      metal: 'copper',
      group: 'other',
    })
    .build()
  const { onselect } = await renderSearch({ dataset: d })
  await field().fill('copper tap')
  const output = d.recipes.find((r) => r.id === 'test:anvil/copper_tap')!.output.name.en
  await page.getByRole('option', { name: startingWith(output) }).click()
  await expect.poll(() => onselect.mock.calls.at(-1)?.[0]).toBe('recipe:test:anvil/copper_tap')
})
test('an item made of several metals is one row that says how many', async () => {
  await typed()
  await expect.poll(() => names(results())).toEqual([nameStarting(title(copperPick))])
  await expect
    .element(namedOption(copperPick).getByText(m.search_metals({ count: 2 }), { exact: false }))
    .toBeVisible()
})
test('the row opens the metal being browsed', async () => {
  await renderSearch({ stored: { ui: { metal: 'bronze' } } })
  await field().fill('pickaxe')
  await expect.poll(() => names(results())).toEqual([nameStarting(title(bronzePick))])
})
test('a metal named in the query wins over the browsed one', async () => {
  await renderSearch({ stored: { ui: { metal: 'bronze' } } })
  await field().fill('copper pickaxe')
  await expect.poll(() => names(results())).toEqual([nameStarting(title(copperPick))])
})
test.each([
  ['copper', ['Copper Sword Blade', 'Bronze Saw Blade']],
  ['bronze', ['Bronze Saw Blade', 'Copper Sword Blade']],
])('among equal matches, items made of the browsed metal come first (%s)', async (metal, expected) => {
  const d = dataset(pickerDataset())
    .family('saw_blade', { en: 'Saw Blade', group: 'tool' })
    .item('test:bronze_saw_blade', { en: 'Bronze Saw Blade' })
    .recipe('tfc:anvil/bronze_saw_blade', {
      input: 'tfc:metal/ingot/copper',
      output: 'test:bronze_saw_blade',
      family: 'saw_blade',
      metal: 'bronze',
    })
    .build()
  await renderSearch({ dataset: d, stored: { ui: { metal: metal as string } } })
  await field().fill('blade')
  await expect
    .poll(() => names(results()), { message: `browsing ${metal}` })
    .toEqual((expected as string[]).map(nameStarting))
})
test('results are a list, one under another', async () => {
  await typed('copper')
  await expect.element(page.getByRole('listbox', { name: m.search_results() })).toBeVisible()
  await expect
    .poll(() => names(results()))
    .toEqual([
      nameStarting(pickerDataset().metals.find((x) => x.key === 'copper')!.name.en),
      nameStarting(title(copperPick)),
      nameStarting(title(copperSword)),
    ])
})
test('no results: the advice fits search, which already covers every metal; the count counts items', async () => {
  await typed('zzqqxx')
  await expect.element(page.getByText(m.search_empty())).toBeVisible()
  await field().fill('pickaxe')
  await expect.element(page.getByText(m.search_found({ count: 1 }), { exact: true }).first()).toBeVisible()
})
test('a query that names a metal offers its page first; Enter opens it', async () => {
  await renderSearch({ stored: { ui: { metal: 'bronze' } } })
  await field().fill('copper')
  const copper = pickerDataset().metals.find((x) => x.key === 'copper')!.name.en
  await expect.element(results().first()).toHaveAccessibleName(startingWith(copper))
  await userEvent.keyboard('{Enter}')
  await expect.element(field()).toHaveValue('')
})
test('a word that matches nothing is left out, and the panel says which', async () => {
  await typed('bronze pickaxe zzqqxx')
  await expect.element(page.getByRole('status')).toHaveTextContent(m.search_without({ word: 'zzqqxx' }))
  await expect.poll(() => names(results())).toEqual([nameStarting(title(bronzePick))])
})
test.each(['en', 'ru'] as const)('a weld row names both inputs (%s)', async (locale) => {
  const d = chainDataset()
  const weld = d.welds.find((w) => w.output.name.en.toLowerCase().includes('chestplate'))!
  await renderSearch({ dataset: d, locale })
  await field().fill('chestplate')
  await expect
    .element(
      page
        .getByRole('option', { name: startingWith(nameIn(weld.output.name, locale)) })
        .getByText(
          m.search_weld({ a: nameIn(weld.inputs[0].name, locale), b: nameIn(weld.inputs[1].name, locale) }),
          { exact: true },
        ),
      { message: locale },
    )
    .toBeVisible()
})
test('two metals of one item both show as favourites', async () => {
  // Regression: two metals of one family shared a row key and Svelte threw.
  await renderSearch({ stored: { favourites: [bronzePick, copperPick] } })
  await field().click()
  await expect.element(page.getByRole('status')).toHaveTextContent(m.fav_title())
  await expect
    .poll(() => names(results()))
    .toEqual([nameStarting(title(bronzePick)), nameStarting(title(copperPick))])
})
test('empty focus lists newest favourites and keyboard picks the second', async () => {
  const { onselect } = await starred()
  await field().click()
  await expect.element(page.getByRole('status')).toHaveTextContent(m.fav_title())
  await expect
    .poll(() => names(results()))
    .toEqual([nameStarting(title(bronzePick)), nameStarting(title(copperSword))])
  await expect.element(page.getByText(m.fav_marker(), { exact: true })).not.toBeInTheDocument()
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
  await expect.poll(() => onselect.mock.calls.at(-1)?.[0]).toBe('family:sword_blade')
  await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
})
test('empty focus without favourites opens nothing', async () => {
  await renderSearch()
  await field().click()
  await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
})
test.each([
  ['Escape', () => userEvent.keyboard('{Escape}')],
  ['a click on the backdrop', () => page.getByRole('presentation').click({ position: { x: 5, y: 5 } })],
  ['Tab out of the field', () => userEvent.tab()],
] as const)('%s closes the favourites panel', async (method, close) => {
  await starred()
  // A standalone SearchBox has no next control; provide the surrounding page's Tab destination.
  const outside = document.body.appendChild(document.createElement('button'))
  outside.textContent = m.nav_menu()
  try {
    await field().click()
    await expect.element(page.getByRole('listbox'), { message: method }).toBeVisible()
    await close()
    await expect.element(page.getByRole('listbox'), { message: method }).not.toBeInTheDocument()
  } finally {
    outside.remove()
  }
})
test('typing over favourites shows ranked results, favourites marked', async () => {
  await starred()
  await field().click()
  await field().fill('copp')
  await expect
    .poll(() => names(results()))
    .toEqual([
      nameStarting(pickerDataset().metals.find((x) => x.key === 'copper')!.name.en),
      nameStarting(`${m.fav_marker()} ${title(copperSword)}`),
      nameStarting(title(copperPick)),
    ])
  await expect.element(option(copperSword)).toHaveAccessibleName(new RegExp(m.fav_marker()))
})
test.each(['Control', 'Meta'])(
  '%s+K reopens favourites while search retains focus after Escape',
  async (modifier) => {
    await renderSearch({ stored: { favourites: [copperPick] } })
    await field().click()
    await userEvent.keyboard('{Escape}')
    await expect.element(field(), { message: modifier }).toHaveFocus()
    await expect.element(page.getByRole('listbox'), { message: modifier }).not.toBeInTheDocument()
    await userEvent.keyboard(`{${modifier}>}k{/${modifier}}`)
    await expect.element(page.getByRole('listbox'), { message: modifier }).toBeInTheDocument()
  },
)
test('a favourite result says Favourite to screen readers', async () => {
  await renderSearch({ stored: { favourites: [copperPick] } })
  await field().fill('copper')
  await expect.element(option(copperPick)).toHaveAccessibleName(new RegExp(m.fav_marker()))
})
test.each([false, true])(
  'an empty field lists recently opened items, after favourites and without repeating them (favourite: %s)',
  async (favourite) => {
    recentGoals.add(copperSword)
    recentGoals.add(bronzePick)
    await renderSearch({
      keepStorage: true,
      locale: 'en',
      stored: { favourites: favourite ? [copperSword] : [] },
    })
    await field().click()
    await expect
      .element(page.getByRole('status'), { message: `favourite: ${favourite}` })
      .toHaveTextContent(favourite ? m.fav_title() : m.search_recent())
    await expect
      .poll(() => names(results()), { message: `favourite: ${favourite}` })
      .toEqual(
        (favourite ? [copperSword, bronzePick] : [bronzePick, copperSword]).map((id) =>
          nameStarting(title(id)),
        ),
      )
    await expect
      .element(page.getByText(m.search_recent(), { exact: true }), { message: `favourite: ${favourite}` })
      .toBeVisible()
  },
)
test('screen readers hear the count once typing pauses, not on every key', async () => {
  await typed()
  await expect.element(page.getByRole('status')).toHaveTextContent('')
  await expect.element(page.getByRole('status')).toHaveTextContent(m.search_found({ count: 1 }))
})
test('large searches render in batches and keyboard navigation reaches the last result', async () => {
  await page.viewport(360, 740)
  const d = manyRecipes(dataset(pickerDataset()), 'batch', 65).build()
  const { onselect } = await renderSearch({ dataset: d })
  await field().fill('batch')
  await expect.poll(() => names(results()).length).toBe(30)
  await userEvent.keyboard('{ArrowUp}')
  await expect.poll(() => names(results()).length).toBe(65)
  await expect.element(selected()).toHaveAttribute('aria-posinset', '65')
  await expect.element(selected()).toHaveAttribute('aria-setsize', '65')
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => onselect.mock.calls.at(-1)?.[0]).toMatch(/^family:batch_/)
})
test('large searches reveal further results when scrolled', async () => {
  await page.viewport(360, 740)
  const d = manyRecipes(dataset(pickerDataset()), 'batch', 65).build()
  await renderSearch({ dataset: d })
  await field().fill('batch')
  await expect.poll(() => names(results()).length).toBe(30)
  await page.getByRole('listbox').wheel({ delta: { y: 10000 } })
  await expect.poll(() => names(results()).length).toBeGreaterThan(30)
  await field().fill('copper')
  await expect
    .poll(() => names(results().filter({ hasNotText: m.search_metal_page() })).length)
    .toBeLessThanOrEqual(30)
})

// Regression: P7 must preserve the open panel's Recent list until it is reopened (B8 is outside this phase).
test('Recent keeps its displayed items until the panel is reopened after another tab opens a goal', async () => {
  recentGoals.add(copperSword)
  await renderSearch({ keepStorage: true })
  await field().click()
  await expect.poll(() => names(results())).toEqual([nameStarting(title(copperSword))])
  openGoalInOtherTab(bronzePick)
  await expect.poll(() => names(results())).toEqual([nameStarting(title(copperSword))])
  await userEvent.keyboard('{Escape}')
  await field().click()
  await expect
    .poll(() => names(results()))
    .toEqual([nameStarting(title(bronzePick)), nameStarting(title(copperSword))])
})
