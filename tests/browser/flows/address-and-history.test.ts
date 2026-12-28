/** The address is the screen's state: every change is a history entry, and Back / Forward walk through them. */
import { dataset as buildDataset } from '../../fixtures/dataset-builder'
import { computeTarget } from '../../../src/lib/core/target'
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainBuilder, chainDataset, twoMetalsWithIngotDataset } from '../../fixtures/datasets'
import { currentPage, startingWith, chainCard } from '../support/queries'
import { renderApp, reopenApp, countHistoryEntries, type Setup } from '../support/render'

// A floor entry: if the app ever stops adding history entries, Back lands here (a plain failure) instead of
// leaving the test page and taking the whole run down.
beforeEach(() => history.pushState(null, '', location.href))

const start = (more: Setup = {}) =>
  renderApp({
    seeds: [
      { input: '1', name: 'A' },
      { input: '2', name: 'B' },
    ],
    dataset: twoMetalsWithIngotDataset(),
    ...more,
  })

const hash = () => location.hash
const titles: Record<string, string> = {
  'tfc:anvil/copper_pickaxe_head': 'Copper Pickaxe Head',
  'tfc:anvil/copper_ingot': 'Copper Ingot',
  'tfc:anvil/bronze_helmet': 'Bronze Helmet',
}
const recipeShown = async (id: string) =>
  await expect.element(page.getByRole('article', { name: titles[id], exact: true })).toBeVisible()
const nav = () => page.getByRole('navigation', { name: m.nav_metals() })
const pick = async (name: RegExp) => {
  await page.getByRole('button', { name }).click()
}
async function openIngot() {
  await page.getByRole('combobox', { name: m.search_label() }).fill('Copper Ingot')
  await page.getByRole('option', { name: startingWith('Copper Ingot') }).click()
}

test('Back after searching for another goal returns to the item', async () => {
  await start()
  await pick(/Pickaxe Head/)
  await recipeShown('tfc:anvil/copper_pickaxe_head')
  await openIngot()
  await recipeShown('tfc:anvil/copper_ingot')

  history.back()
  await recipeShown('tfc:anvil/copper_pickaxe_head')
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')

  history.forward()
  await recipeShown('tfc:anvil/copper_ingot')
})

test('the metal page is in the address, and Back undoes a metal switch', async () => {
  await start()
  await expect.poll(hash).toBe('#/m/copper?seed=1')
  await nav()
    .getByRole('button', { name: /^Bronze/ })
    .click()
  await expect.poll(hash).toBe('#/m/bronze?seed=1')
  await nav()
    .getByRole('button', { name: startingWith(m.group_other()) })
    .click()
  await expect.poll(hash).toBe('#/other?seed=1')

  history.back()
  await expect.poll(hash).toBe('#/m/bronze?seed=1')
  await expect.element(nav().getByRole('button', { name: /^Bronze/ })).toHaveAttribute('aria-current', 'true')
})

test('an item kept on a metal that does not make it has an address, and Back brings it back', async () => {
  await start()
  await nav()
    .getByRole('button', { name: /^Bronze/ })
    .click()
  await pick(/Helmet/)
  await recipeShown('tfc:anvil/bronze_helmet')
  await nav()
    .getByRole('button', { name: /^Copper/ })
    .click()
  await expect
    .element(
      page.getByRole('status').filter({ hasText: m.card_not_in_metal({ item: 'Helmet', metal: 'Copper' }) }),
    )
    .toBeInTheDocument()
  await expect.poll(hash).toBe('#/m/copper?seed=1&item=helmet')

  history.back()
  await recipeShown('tfc:anvil/bronze_helmet')
})

test('Back undoes a seed switch', async () => {
  const app = await start()
  await pick(/Pickaxe Head/)
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  await app.getByRole('button', { name: m.nav_menu() }).click()
  await page
    .getByRole('dialog', { name: m.nav_menu() })
    .getByRole('button', { name: m.seed_use_named({ name: 'B' }) })
    .click()
  await page.getByRole('button', { name: m.close() }).click()
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=2')

  history.back()
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  await expect.element(app.getByRole('button', { name: startingWith('A'), exact: true })).toBeInTheDocument()
})

test('each change is one history entry', async () => {
  const app = await start()
  await expect.poll(hash).toBe('#/m/copper?seed=1')
  const save = vi.spyOn(app.stores.appState, 'setUi')
  const push = vi.spyOn(history, 'pushState')
  await pick(/Pickaxe Head/)
  await expect.poll(() => push.mock.calls.length).toBe(1)
  // A search pick changes the page and the recipe at once: still one step.
  await openIngot()
  await recipeShown('tfc:anvil/copper_ingot')
  await expect.poll(() => push.mock.calls.length).toBe(2)
  await expect.poll(() => save.mock.calls.length).toBe(2)
})

test('filling in a bare address adds no history entry', async () => {
  const push = vi.spyOn(history, 'pushState')
  await start({ hash: '' })
  await expect.element(nav()).toBeInTheDocument()
  await expect.poll(hash).toBe('#/m/copper?seed=1')
  await expect.poll(() => push.mock.calls.length).toBe(0)
})

test('a bare address opens where the user stopped', async () => {
  await start({
    hash: '',
    stored: { ui: { selected: 'family:helmet', metal: 'bronze', group: 'armor' } },
  })
  await recipeShown('tfc:anvil/bronze_helmet')
  await expect.poll(hash).toBe('#/r/tfc:anvil/bronze_helmet?seed=1')
})

test('an address with a page opens that page', async () => {
  const app = await start({ hash: '#/m/bronze?seed=2' })
  await expect.element(nav().getByRole('button', { name: /^Bronze/ })).toHaveAttribute('aria-current', 'true')
  await expect.element(app.getByRole('button', { name: startingWith('B'), exact: true })).toBeInTheDocument()
})

describe('no step that Back would bounce off', () => {
  /** label the current history entry, to tell later whether we are still on it */
  const mark = () => history.replaceState({ mark: 'here' }, '', location.href)
  const stillMarked = () => (history.state as { mark?: string } | null)?.mark

  test('starting from the welcome screen', async () => {
    const app = await renderApp({ dataset: twoMetalsWithIngotDataset() })
    mark()
    await app.getByLabelText(m.seed_label()).fill('1')
    await app.getByRole('button', { name: m.welcome_start() }).click()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    await expect.poll(stillMarked).toBe('here')
  })

  test('About from the menu, then back to the calculator', async () => {
    const app = await start()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    mark()
    await app.getByRole('button', { name: m.nav_menu() }).click()
    await page.getByRole('dialog', { name: m.nav_menu() }).getByRole('link', { name: m.nav_about() }).click()
    await expect.element(page.getByRole('button', { name: m.welcome_back() })).toBeInTheDocument()
    await app.getByRole('button', { name: m.welcome_back() }).click()
    await expect.element(page.getByRole('combobox', { name: m.search_label() })).toBeInTheDocument()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    await expect.poll(stillMarked).toBe('here')
  })

  test('the title in the header', async () => {
    await start()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    mark()
    await page
      .getByRole('banner')
      .getByRole('link', { name: startingWith(m.app_title()) })
      .click()
    await expect.element(page.getByRole('combobox', { name: m.search_label() })).toBeInTheDocument()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    await expect.poll(stillMarked).toBe('here')
  })
})

test('changing quantity pushes a history entry and Back restores the previous quantity', async () => {
  await start({ hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1' })
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  await recipeShown('tfc:anvil/copper_pickaxe_head')
  const push = vi.spyOn(history, 'pushState')
  await page.getByRole('button', { name: m.chain_quantity_more() }).click()
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1&n=2')
  await expect.poll(() => push.mock.calls.length).toBe(1)
  history.back()
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('1')
  history.forward()
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('2')
})

test('changing via pushes a history entry and Back restores the previous variants', async () => {
  const dataset = chainBuilder(chainDataset())
    .item('test:goal', { en: 'Goal', metal: 'wrought_iron' })
    .recipe('test:goal', { input: 'tfc:metal/bolt/wrought_iron', output: 'test:goal', metal: 'wrought_iron' })
    .build()
  await start({ dataset, hash: '#/r/test:goal?seed=1' })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  const original = variants.getByRole('button', { name: /from Wrought Iron Ingot/ })
  await expect.element(original).toHaveAttribute('aria-pressed', 'true')
  const next = variants.getByRole('button', { pressed: false })
  const push = vi.spyOn(history, 'pushState')
  await next.click()
  await expect.poll(hash).toContain('&via=tfc%3Aanvil%2Fwrought_iron_bolt_from_rod')
  await expect.poll(() => push.mock.calls.length).toBe(1)
  history.back()
  await expect.element(original).toHaveAttribute('aria-pressed', 'true')
  history.forward()
  await expect.element(original).toHaveAttribute('aria-pressed', 'false')
})

test('changing the metal of a family resets quantity and Back restores it', async () => {
  await start({ hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1&n=20' })
  await recipeShown('tfc:anvil/copper_pickaxe_head')
  await nav()
    .getByRole('button', { name: /^Bronze/ })
    .click()
  await expect.poll(hash).toBe('#/r/tfc:anvil/bronze_pickaxe_head?seed=1')
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('1')
  history.back()
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('20')
})

const ID = 'tfc:anvil/copper_pickaxe_head'
test('choosing a recipe puts it and the seed in the address', async () => {
  await renderApp({ seeds: [{ input: '-7347267541319917241' }] })
  await page.getByRole('button', { name: startingWith('Pickaxe Head') }).click()
  await expect.poll(() => location.hash).toBe(`#/r/${ID}?seed=-7347267541319917241`)
})

test('a custom recipe travels with its rules', async () => {
  await renderApp({
    seeds: [{ input: '1' }],
    hash: '#/r/tfc:anvil/test?seed=1&rules=hit_last,draw_last',
  })
  await expect.element(page.getByText(m.no_plan())).toBeInTheDocument()
})

test('pasting a new link into the address bar switches to it', async () => {
  await renderApp({ seeds: [{ input: '1' }] })
  await expect.element(page.getByRole('button', { name: startingWith('Pickaxe Head') })).toBeInTheDocument()
  location.hash = `#/r/${ID}?seed=777`
  await expect
    .element(page.getByRole('button', { name: m.chain_target_details({ target: computeTarget(777n, ID) }) }))
    .toBeVisible()
})

test('an unknown recipe keeps its address until Back restores the previous recipe', async () => {
  // Regression: an unknown link showed the previous recipe under a new seed and lost its own address.
  await renderApp({ seeds: [{ input: '1' }], hash: `#/r/${ID}?seed=1&n=3` })
  await expect.element(chainCard()).toBeVisible()
  location.hash = '#/r/tfc:anvil/nope?seed=777'
  await expect.element(page.getByText(m.link_unknown_recipe({ id: 'tfc:anvil/nope' }))).toBeVisible()
  await expect.element(chainCard()).not.toBeInTheDocument()
  await expect.poll(hash).toBe('#/r/tfc:anvil/nope?seed=777')
  history.back()
  await expect.element(chainCard()).toBeVisible()
  await expect
    .element(page.getByText(m.link_unknown_recipe({ id: 'tfc:anvil/nope' })))
    .not.toBeInTheDocument()
  await expect.poll(hash).toBe(`#/r/${ID}?seed=1&n=3`)
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('3')
})

test('picking a recipe after an unknown link opens it and writes its address', async () => {
  // Regression: only a hashchange cleared the notice, and picking writes the address with pushState.
  await renderApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/nope?seed=1' })
  await expect.element(page.getByText(m.link_unknown_recipe({ id: 'tfc:anvil/nope' }))).toBeVisible()
  await page.getByRole('button', { name: startingWith('Pickaxe Head') }).click()
  await expect.element(chainCard()).toBeInTheDocument()
  await expect
    .element(page.getByText(m.link_unknown_recipe({ id: 'tfc:anvil/nope' })))
    .not.toBeInTheDocument()
  await expect.poll(hash).toBe(`#/r/${ID}?seed=1`)
  history.back()
  await expect.poll(hash).toBe('#/r/tfc:anvil/nope?seed=1')
  await expect.element(chainCard()).not.toBeInTheDocument()
  await expect.element(page.getByText(m.link_unknown_recipe({ id: 'tfc:anvil/nope' }))).toBeVisible()
})

test('a custom recipe without rules is still shareable', async () => {
  const app = await renderApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/mine?seed=1&rules=' })
  await app
    .getByRole('button', { name: m.chain_target_details({ target: computeTarget(1n, 'tfc:anvil/mine') }) })
    .click()
  await expect.element(app.getByText('tfc:anvil/mine')).toBeInTheDocument()
})

test.each([
  ['#/m/andesite?seed=1', '#/m/wrought_iron?seed=1'],
  ['#/r/tfc:anvil/wrought_iron_from_bloom?seed=1', '#/r/tfc:anvil/wrought_iron_from_bloom?seed=1'],
  ['#/r/tfc:welding/wrought_iron_chestplate?seed=1', '#/r/tfc:welding/wrought_iron_chestplate?seed=1'],
])('an address opens its goal: %s', async (hash, canonical) => {
  await renderApp({ dataset: chainDataset(), hash })
  await expect.poll(() => location.hash).toBe(canonical)
})
test('quantity and variants are never stored', async () => {
  const dataset = chainBuilder(chainDataset())
    .item('test:goal', { en: 'Goal', metal: 'wrought_iron' })
    .recipe('test:goal', { input: 'tfc:metal/bolt/wrought_iron', output: 'test:goal', metal: 'wrought_iron' })
    .build()
  await renderApp({
    seeds: [{ input: '1', name: 'Base' }],
    dataset,
    hash: '#/r/test:goal?seed=1&n=20&via=tfc:anvil/wrought_iron_bolt_from_rod',
  })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  const original = variants.getByRole('button', { name: /from Wrought Iron Ingot/ })
  await expect.element(original).toHaveAttribute('aria-pressed', 'false')
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('20')
  await reopenApp({ dataset })
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('1')
  await expect.element(original).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => location.hash).not.toContain('via=')
})
test('a second custom link fills the custom recipe form with its own id', async () => {
  // Regression: the form kept the first link's id.
  await renderApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/first?seed=1&rules=hit_last' })
  await expect.element(chainCard()).toBeVisible()
  location.hash = '#/r/tfc:anvil/second?seed=1&rules=hit_last'
  await page
    .getByRole('group')
    .filter({ hasText: m.custom_help() })
    .getByText(m.custom_title(), { exact: true })
    .click()
  await expect.element(page.getByLabelText(m.custom_id_label())).toHaveValue('tfc:anvil/second')
})
test('the goal sibling opens another address', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345' })
  await page.getByRole('group', { name: m.chain_variants() }).getByRole('button', { pressed: false }).click()
  await expect.poll(() => location.hash).toBe('#/r/tfc:anvil/wrought_iron_bolt_from_ingot?seed=12345')
})
test('sibling keeps twenty bolts in one history entry', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345&n=20',
  })
  await expect.element(chainCard()).toBeVisible()
  const entries = countHistoryEntries()
  await page.getByRole('group', { name: m.chain_variants() }).getByRole('button', { pressed: false }).click()
  await expect.poll(() => location.hash).toBe('#/r/tfc:anvil/wrought_iron_bolt_from_ingot?seed=12345&n=20')
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('20')
  await expect.poll(entries).toBe(1)
})
test('sibling navigation stays on Favourites', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345&at=fav',
  })
  await page.getByRole('group', { name: m.chain_variants() }).getByRole('button', { pressed: false }).click()
  await expect.poll(() => location.hash).toBe('#/r/tfc:anvil/wrought_iron_bolt_from_ingot?seed=12345&at=fav')
  await expect.element(currentPage(m.fav_title())).toBeVisible()
})

// Regression: Back rewrote an explicit Bronze page to the standalone goal's Copper page.
test('Back restores the tree tap alert on Bronze', async () => {
  const dataset = structuredClone(twoMetalsWithIngotDataset())
  dataset.recipes = dataset.recipes.map((g) =>
    g.id === 'afc:anvil/tree_tap' ? { ...g, metal: 'copper' } : g,
  )
  const goal = dataset.recipes.find((g) => g.id === 'afc:anvil/tree_tap')!
  const copper = dataset.metals.find((m) => m.key === 'copper')!
  await start({ dataset, hash: '#/r/afc:anvil/tree_tap?seed=1' })
  await expect.element(chainCard()).toBeVisible()
  await nav()
    .getByRole('button', { name: /^Bronze/ })
    .click()
  await expect.poll(hash).toBe('#/r/afc:anvil/tree_tap?seed=1&at=bronze')
  await nav()
    .getByRole('button', { name: /^Copper/ })
    .click()
  await expect.element(chainCard()).toBeVisible()
  history.back()
  await expect
    .element(page.getByText(m.card_made_from({ item: goal.output.name.en, metal: copper.name.en })))
    .toBeVisible()
  await expect.poll(hash).toBe('#/r/afc:anvil/tree_tap?seed=1&at=bronze')
})

// Regression: a shared Copper family link ignored its explicit Bronze page.
test('a shared family link opens the member on its addressed metal page', async () => {
  await start({ hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1&at=bronze' })
  await expect
    .element(
      page.getByRole('article', {
        name: twoMetalsWithIngotDataset().recipes.find((g) => g.id === 'tfc:anvil/bronze_pickaxe_head')!
          .output.name.en,
        exact: true,
      }),
    )
    .toBeVisible()
  await expect.poll(hash).toBe('#/r/tfc:anvil/bronze_pickaxe_head?seed=1')
})

// Regression: visiting Other removed n=3 and returning to Copper reset the quantity.
test('a shovel head keeps quantity three through Other', async () => {
  const dataset = buildDataset(twoMetalsWithIngotDataset())
    .family('shovel_head', { en: 'Shovel Head', group: 'tool' })
    .item('test:shovel', { en: 'Copper Shovel Head' })
    .recipe('tfc:anvil/copper_shovel_head', {
      input: 'minecraft:copper_ingot',
      output: 'test:shovel',
      family: 'shovel_head',
      metal: 'copper',
    })
    .build()
  await start({ dataset, hash: '#/r/tfc:anvil/copper_shovel_head?seed=1&n=3' })
  await expect.element(chainCard()).toBeVisible()
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_shovel_head?seed=1&n=3')
  await nav()
    .getByRole('button', { name: startingWith(m.group_other()) })
    .click()
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_shovel_head?seed=1&at=other&n=3')
  await nav()
    .getByRole('button', { name: /^Copper/ })
    .click()
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_shovel_head?seed=1&n=3')
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('3')
})

test('a pick after Back returns to the same entry on Back', async () => {
  await start()
  await pick(/Pickaxe Head/)
  await recipeShown('tfc:anvil/copper_pickaxe_head')
  await openIngot()
  await recipeShown('tfc:anvil/copper_ingot')
  history.back()
  await recipeShown('tfc:anvil/copper_pickaxe_head')
  await openIngot()
  await recipeShown('tfc:anvil/copper_ingot')
  history.back()
  await recipeShown('tfc:anvil/copper_pickaxe_head')
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')
})

test('Back from a canonical bare address leaves its entry', async () => {
  history.replaceState({ floor: true }, '', '#/welcome')
  history.pushState(null, '', '#/')
  await start({ hash: '#/' })
  await expect.poll(hash).toBe('#/m/copper?seed=1')
  history.back()
  await expect.poll(() => history.state).toEqual({ floor: true })
  await expect.poll(hash).toBe('#/welcome')
})

test.each(['#/welcome', '#/'])('a first visit preserves %s without a seed', async (address) => {
  await renderApp({ hash: address })
  await expect.element(page.getByRole('button', { name: m.welcome_start() })).toBeVisible()
  await expect.poll(hash).toBe(address)
})

test('each hash navigation applies its place once', async () => {
  const app = await start({ hash: '#/m/copper?seed=1' })
  await expect.element(nav()).toBeVisible()
  const save = vi.spyOn(app.stores.appState, 'setUi')
  location.hash = '#/m/bronze?seed=1'
  await expect.element(nav().getByRole('button', { name: /^Bronze/ })).toHaveAttribute('aria-current', 'true')
  await expect.poll(() => save.mock.calls.length).toBe(1)
  history.back()
  await expect.element(nav().getByRole('button', { name: /^Copper/ })).toHaveAttribute('aria-current', 'true')
  await expect.poll(() => save.mock.calls.length).toBe(2)
  history.forward()
  await expect.element(nav().getByRole('button', { name: /^Bronze/ })).toHaveAttribute('aria-current', 'true')
  await expect.poll(() => save.mock.calls.length).toBe(3)
})

// Regression: leaving welcome applied the writer's canonical page instead of the seedless bare address.
test('starting after data loads keeps the bare address place unsaved', async () => {
  const app = await renderApp({ hash: '#/welcome', dataset: twoMetalsWithIngotDataset() })
  await expect.poll(() => app.stores.datasetState.status).toBe('ready')
  const save = vi.spyOn(app.stores.appState, 'setUi')
  await page.getByLabelText(m.seed_label()).fill('1')
  await page.getByRole('button', { name: m.welcome_start() }).click()
  await expect.poll(hash).toBe('#/m/copper?seed=1')
  await expect.poll(() => save.mock.calls.length).toBe(0)
})
