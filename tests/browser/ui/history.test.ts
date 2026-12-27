/** The address is the screen's state: every change is a history entry, and Back / Forward walk through them. */
import { page } from 'vitest/browser'
import type { Dataset } from '../../../src/lib/data/schema'
import { chainDataset, minimalDataset } from '../../fixtures/datasets'
import { renderApp, type Setup } from '../support/render'

// A floor entry: if the app ever stops adding history entries, Back lands here (a plain failure) instead of
// leaving the test page and taking the whole run down.
beforeEach(() => history.pushState(null, '', location.href))

/** copper and bronze pickaxe heads, a bronze-only helmet, and a recipe that makes the copper ingot */
function dataset(): Dataset {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze' }, tier: 2 })
  d.families.push({ key: 'helmet', name: { en: 'Helmet' }, group: 'armor' })
  const base = d.recipes[0]!
  d.recipes.push(
    { ...base, id: 'tfc:anvil/bronze_pickaxe_head', metal: 'bronze', tier: 2 },
    { ...base, id: 'tfc:anvil/bronze_helmet', family: 'helmet', metal: 'bronze', group: 'armor' },
    {
      id: 'tfc:anvil/copper_ingot',
      rules: ['hit_last'],
      tier: 1,
      input: { item: 'tfc:metal/double_ingot/copper', name: { en: 'Copper Double Ingot' } },
      output: { item: 'tfc:metal/ingot/copper', name: { en: 'Copper Ingot' }, count: 2 },
      metal: 'copper',
      group: 'other',
    },
  )
  d.items['tfc:metal/double_ingot/copper'] = {
    name: { en: 'Copper Double Ingot' },
    metal: 'copper',
    form: 'double_ingot',
  }
  return d
}

const start = (more: Setup = {}) =>
  renderApp({
    seeds: [
      { input: '1', name: 'A' },
      { input: '2', name: 'B' },
    ],
    dataset: dataset(),
    ...more,
  })

type App = Awaited<ReturnType<typeof start>>

const hash = () => location.hash
const recipeShown = (app: App, id: string) =>
  expect.element(app.getByTestId('chain-step').last()).toHaveAttribute('data-id', id)
const nav = (app: App) => app.getByRole('navigation', { name: 'Metals' })
const pick = async (app: App, name: RegExp) => {
  await expect.element(app.getByTestId('recipe-item').first()).toBeInTheDocument()
  const item = app
    .getByTestId('recipe-item')
    .all()
    .find((x) => name.test(x.element().textContent ?? ''))
  await item!.click()
}

async function openIngot(app: App) {
  await app.getByRole('combobox').fill('Copper Ingot')
  await expect.poll(() => app.getByTestId('search-result').elements().length).toBeGreaterThan(0)
  const result = app
    .getByTestId('search-result')
    .all()
    .find((r) => r.element().getAttribute('data-recipe') === 'tfc:anvil/copper_ingot')
  await result!.click()
}

test('Back after searching for another goal returns to the item', async () => {
  const app = await start()
  await pick(app, /Pickaxe Head/)
  await recipeShown(app, 'tfc:anvil/copper_pickaxe_head')
  await openIngot(app)
  await recipeShown(app, 'tfc:anvil/copper_ingot')

  history.back()
  await recipeShown(app, 'tfc:anvil/copper_pickaxe_head')
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')

  history.forward()
  await recipeShown(app, 'tfc:anvil/copper_ingot')
})

test('the metal page is in the address, and Back undoes a metal switch', async () => {
  const app = await start()
  await expect.poll(hash).toBe('#/m/copper?seed=1')
  await nav(app)
    .getByRole('button', { name: /^Bronze/ })
    .click()
  await expect.poll(hash).toBe('#/m/bronze?seed=1')
  await nav(app).getByRole('button', { name: /Other/ }).click()
  await expect.poll(hash).toBe('#/other?seed=1')

  history.back()
  await expect.poll(hash).toBe('#/m/bronze?seed=1')
  await expect
    .element(nav(app).getByRole('button', { name: /^Bronze/ }))
    .toHaveAttribute('aria-current', 'true')
})

test('an item kept on a metal that does not make it has an address, and Back brings it back', async () => {
  const app = await start()
  await nav(app)
    .getByRole('button', { name: /^Bronze/ })
    .click()
  await pick(app, /Helmet/)
  await recipeShown(app, 'tfc:anvil/bronze_helmet')
  await nav(app)
    .getByRole('button', { name: /^Copper/ })
    .click()
  await expect.element(app.getByTestId('not-in-metal')).toBeInTheDocument()
  await expect.poll(hash).toBe('#/m/copper?seed=1&item=helmet')

  history.back()
  await recipeShown(app, 'tfc:anvil/bronze_helmet')
})

test('Back undoes a seed switch', async () => {
  const app = await start()
  await pick(app, /Pickaxe Head/)
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  await app.getByRole('button', { name: 'Menu' }).click()
  await page
    .getByRole('dialog', { name: 'Menu' })
    .getByRole('button', { name: /^Use B/ })
    .click()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=2')

  history.back()
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  await expect.element(app.getByRole('button', { name: 'A', exact: true })).toBeInTheDocument()
})

test('each change is one history entry', async () => {
  const app = await start()
  await expect.poll(hash).toBe('#/m/copper?seed=1')
  const push = vi.spyOn(history, 'pushState')
  await pick(app, /Pickaxe Head/)
  await expect.poll(() => push.mock.calls.length).toBe(1)
  // A search pick changes the page and the recipe at once: still one step.
  await openIngot(app)
  await recipeShown(app, 'tfc:anvil/copper_ingot')
  expect(push.mock.calls.length).toBe(2)
})

test('filling in a bare address adds no history entry', async () => {
  const push = vi.spyOn(history, 'pushState')
  const app = await start({ hash: '' })
  await expect.element(nav(app)).toBeInTheDocument()
  await expect.poll(hash).toBe('#/m/copper?seed=1')
  expect(push).not.toHaveBeenCalled()
})

test('a bare address opens where the user stopped', async () => {
  const app = await start({
    hash: '',
    stored: { ui: { selected: 'family:helmet', metal: 'bronze', group: 'armor' } },
  })
  await recipeShown(app, 'tfc:anvil/bronze_helmet')
  await expect.poll(hash).toBe('#/r/tfc:anvil/bronze_helmet?seed=1')
})

test('an address with a page opens that page', async () => {
  const app = await start({ hash: '#/m/bronze?seed=2' })
  await expect
    .element(nav(app).getByRole('button', { name: /^Bronze/ }))
    .toHaveAttribute('aria-current', 'true')
  await expect.element(app.getByRole('button', { name: 'B', exact: true })).toBeInTheDocument()
})

describe('no step that Back would bounce off', () => {
  /** label the current history entry, to tell later whether we are still on it */
  const mark = () => history.replaceState({ mark: 'here' }, '', location.href)
  const stillMarked = () => (history.state as { mark?: string } | null)?.mark

  test('starting from the welcome screen', async () => {
    const app = await renderApp({ dataset: dataset() })
    mark()
    await app.getByLabelText('World seed').fill('1')
    await app.getByRole('button', { name: 'Start forging' }).click()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    expect(stillMarked()).toBe('here')
  })

  test('About from the menu, then back to the calculator', async () => {
    const app = await start()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    mark()
    await app.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Home' }).click()
    await expect.element(app.getByTestId('welcome-screen')).toBeInTheDocument()
    await app.getByRole('button', { name: 'Back to the calculator' }).click()
    await expect.element(app.getByTestId('calculator-screen')).toBeInTheDocument()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    await expect.poll(stillMarked).toBe('here')
  })

  test('the title in the header', async () => {
    const app = await start()
    await expect.poll(hash).toBe('#/m/copper?seed=1')
    mark()
    await app.getByRole('link', { name: /Anvil/ }).first().click()
    await expect.element(app.getByTestId('calculator-screen')).toBeInTheDocument()
    expect(hash()).toBe('#/m/copper?seed=1')
    expect(stillMarked()).toBe('here')
  })
})

test('changing quantity pushes a history entry and Back restores the previous quantity', async () => {
  const app = await start({ hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1' })
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1')
  await recipeShown(app, 'tfc:anvil/copper_pickaxe_head')
  const push = vi.spyOn(history, 'pushState')
  app.stores.appState.setChain({ quantity: 20 })
  await expect.poll(hash).toBe('#/r/tfc:anvil/copper_pickaxe_head?seed=1&n=20')
  expect(push).toHaveBeenCalledTimes(1)
  history.back()
  await expect.poll(() => app.stores.appState.chain.quantity).toBe(1)
  history.forward()
  await expect.poll(() => app.stores.appState.chain.quantity).toBe(20)
})

test('changing via pushes a history entry and Back restores the previous variants', async () => {
  const app = await start({
    dataset: chainDataset(),
    hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=1',
  })
  await expect.element(app.getByTestId('calculator-screen')).toBeInTheDocument()
  const state = app.stores.appState
  const push = vi.spyOn(history, 'pushState')
  state.setChain({ via: ['tfc:anvil/wrought_iron_rod'] })
  await expect.poll(hash).toContain('&via=tfc%3Aanvil%2Fwrought_iron_rod')
  expect(push).toHaveBeenCalledTimes(1)
  history.back()
  await expect.poll(() => state.chain.via).toEqual([])
  history.forward()
  await expect.poll(() => state.chain.via).toEqual(['tfc:anvil/wrought_iron_rod'])
})

test('changing the metal of a family resets quantity and Back restores it', async () => {
  const app = await start({ hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1&n=20' })
  await recipeShown(app, 'tfc:anvil/copper_pickaxe_head')
  await nav(app)
    .getByRole('button', { name: /^Bronze/ })
    .click()
  await expect.poll(hash).toBe('#/r/tfc:anvil/bronze_pickaxe_head?seed=1')
  expect(app.stores.appState.chain).toEqual({ quantity: 1, via: [] })
  history.back()
  await expect.poll(() => app.stores.appState.chain.quantity).toBe(20)
})
