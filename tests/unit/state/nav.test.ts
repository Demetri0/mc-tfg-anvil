import { applyLink, linkOf } from '../../../src/lib/state/links'
import { createAppState } from '../../../src/lib/state/app-state.svelte'
import { createNav, type LoadedData } from '../../../src/lib/state/nav.svelte'
import { chainBuilder, chainDataset, twoMetalsDataset, minimalDataset } from '../../fixtures/datasets'

const fresh = () => {
  const app = createAppState()
  onTestFinished(() => app.dispose())
  return app
}

test('nav has no page metal or card until data loads, then reads the current dataset', () => {
  const app = fresh()
  const data: { dataset: LoadedData['dataset']; source: LoadedData['source'] } = {
    dataset: null,
    source: null,
  }
  const nav = createNav(app, data, { addRecent: vi.fn() })
  app.setUi({ group: 'fav', selected: 'family:pickaxe_head', metal: 'copper' })
  expect(nav.page).toEqual({ kind: 'metal', metal: undefined })
  expect(nav.card).toEqual({ kind: 'none' })
  expect(nav.selection).toEqual({ kind: 'family', key: 'pickaxe_head' })
  data.dataset = minimalDataset()
  expect(nav.page).toEqual({ kind: 'fav', metal: 'copper' })
  expect(nav.card).toEqual({ kind: 'goal', goal: data.dataset.recipes[0] })
  data.dataset = null
  expect(nav.card).toEqual({ kind: 'none' })
})

test('nav follows page, selection and custom draft changes without writing state', () => {
  const app = fresh()
  const data = { dataset: minimalDataset(), source: { id: 'test' } }
  const nav = createNav(app, data, { addRecent: vi.fn() })
  const custom = { id: 'test:custom', rules: ['hit_last'] }
  app.setUi({ selected: 'custom', custom })
  expect(nav.customDraft).toEqual(custom)
  expect(nav.selection).toEqual({ kind: 'custom', ...custom })
  expect(nav.card).toEqual({ kind: 'custom', ...custom })
  app.setUi({ selected: 'family:pickaxe_head', group: 'other' })
  expect(nav.page.kind).toBe('other')
  expect(nav.card.kind).toBe('made-from')
  expect(nav.customDraft).toEqual(custom)
  expect(app.ui.selected).toBe('family:pickaxe_head')
})

// Regression: RecipePicker encoded Nav's selection itself over a frozen data import edge.
test('nav compares encoded selections as the place and custom recipe change', () => {
  const app = fresh()
  const nav = createNav(app, { dataset: minimalDataset(), source: { id: 'test' } }, { addRecent: vi.fn() })
  expect(nav.isSelected('family:pickaxe_head')).toBe(false)
  app.setUi({ selected: 'family:pickaxe_head' })
  expect(nav.isSelected('family:pickaxe_head')).toBe(true)
  expect(nav.isSelected('recipe:pickaxe_head')).toBe(false)
  app.setUi({ selected: 'recipe:test:pickaxe' })
  expect(nav.isSelected('recipe:test:pickaxe')).toBe(true)
  expect(nav.isSelected('family:pickaxe_head')).toBe(false)
  app.setUi({ selected: 'custom', custom: { id: 'test:custom', rules: ['hit_last'] } })
  expect(nav.isSelected('custom')).toBe(true)
})

// Regression: changing a custom recipe's rules under the same id kept the previous output quantity.
test('a custom recipe starts with default options when its rules change', () => {
  const app = fresh()
  const nav = createNav(app, { dataset: minimalDataset(), source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openCustom({ id: 'test:custom', rules: ['hit_last'] })
  nav.setQuantity(7)
  const before = nav.cardKey
  nav.openCustom({ id: 'test:custom', rules: ['draw_last'] })
  expect(nav.cardKey).not.toBe(before)
  expect(nav.options).toEqual({ quantity: 1, via: [] })
})

test('opening a goal stores its home page in one save', () => {
  const app = fresh()
  const d = twoMetalsDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  const save = vi.spyOn(app, 'setUi')
  const goal = d.recipes.find((g) => g.id === 'tfc:anvil/bronze_helmet')!
  nav.openGoal(goal, { quantity: 4 })
  expect(app.ui).toMatchObject({ selected: 'family:helmet', metal: 'bronze', group: 'tool' })
  expect(nav.options).toEqual({ quantity: 4, via: [] })
  expect(linkOf(nav, '1')).toMatchObject({ recipeId: goal.id, seed: '1', quantity: 4, via: [] })
  expect(save).toHaveBeenCalledTimes(1)
  expect(nav.view?.title).toEqual(goal.output.name)
})

test('opening a favourite stores its own metal while keeping Favourites', () => {
  const app = fresh()
  const d = twoMetalsDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openGoal(d.recipes[0]!)
  nav.openPage({ kind: 'fav' })
  expect(nav.selection).toBeNull()
  expect(nav.openGoalById('tfc:anvil/bronze_helmet', { at: { kind: 'fav' }, quantity: 8 })).toBe(true)
  expect(app.ui).toMatchObject({ selected: 'family:helmet', metal: 'bronze', group: 'fav' })
  expect(nav.page).toEqual({ kind: 'fav', metal: 'bronze' })
  expect(nav.options).toEqual({ quantity: 8, via: [] })
  expect(linkOf(nav, undefined)).toMatchObject({
    recipeId: 'tfc:anvil/bronze_helmet',
    fav: true,
    quantity: 8,
  })
  const before = app.ui
  expect(nav.openGoalById('test:missing')).toBe(false)
  expect(app.ui).toEqual(before)
})

test('a metal switch within a family starts the new goal with default options', () => {
  const app = fresh()
  const d = twoMetalsDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openGoal(d.recipes[0]!, { quantity: 9 })
  nav.openPage({ kind: 'metal', metal: 'bronze' })
  expect(nav.card.kind === 'goal' && nav.card.goal.id).toBe('tfc:anvil/bronze_pickaxe_head')
  expect(nav.options).toEqual({ quantity: 1, via: [] })
  expect(linkOf(nav, undefined)).toMatchObject({ recipeId: 'tfc:anvil/bronze_pickaxe_head', quantity: 1 })
})

test('a goal that leaves the address starts with default options when it comes back', () => {
  const app = fresh()
  const d = twoMetalsDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openGoalById('tfc:anvil/bronze_helmet', { quantity: 6 })
  nav.openPage({ kind: 'metal', metal: 'copper' })
  expect(nav.card.kind).toBe('not-in')
  nav.openPage({ kind: 'metal', metal: 'bronze' })
  expect(nav.options).toEqual({ quantity: 1, via: [] })
})

test.each([
  [0, 1],
  [1000, 1],
  [3.9, 1],
])('quantity %s is clamped to %s', (input, expected) => {
  const app = fresh()
  const nav = createNav(app, { dataset: minimalDataset(), source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openCustom({ id: 'test:custom', rules: [] })
  nav.setQuantity(input)
  expect(nav.options.quantity, `quantity ${input}`).toBe(expected)
  expect(linkOf(nav, undefined).quantity, `link quantity ${input}`).toBe(expected)
})

test('producer choices are checked against the newly opened goal', () => {
  const app = fresh()
  const d = chainDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  const bolt = d.recipes.find((g) => g.id === 'tfc:anvil/wrought_iron_bolt_from_rod')!
  nav.openGoal(bolt, {
    quantity: 20,
    via: ['tfc:anvil/wrought_iron_rod', 'test:missing', 'tfc:anvil/wrought_iron_plate'],
  })
  expect(nav.options).toEqual({ quantity: 20, via: ['tfc:anvil/wrought_iron_rod'] })
  nav.openGoal(d.recipes[0]!, { via: ['tfc:anvil/wrought_iron_rod'] })
  expect(nav.options).toEqual({ quantity: 1, via: [] })
})

test('every applied bare address commits once and records the restored goal', () => {
  const app = fresh()
  const d = minimalDataset()
  const recent = { addRecent: vi.fn() }
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, recent)
  app.setUi({ selected: 'family:pickaxe_head', metal: 'copper' })
  const commit = vi.spyOn(nav, 'commit')
  const save = vi.spyOn(app, 'setUi')
  expect(applyLink(app, nav, { route: 'calculator' }, d)).toEqual({ kind: 'ok' })
  expect(commit).toHaveBeenCalledTimes(1)
  expect(save).not.toHaveBeenCalled()
  expect(recent.addRecent).toHaveBeenCalledWith(d.recipes[0]!.id)
})

test('choosing an intermediate producer updates the address options for the same goal', () => {
  const app = fresh()
  const d = chainBuilder(chainDataset())
    .item('test:goal', { en: 'Goal', metal: 'wrought_iron' })
    .recipe('test:goal', { input: 'tfc:metal/bolt/wrought_iron', output: 'test:goal', metal: 'wrought_iron' })
    .build()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openGoalById('test:goal', { quantity: 20 })
  const key = nav.cardKey
  nav.chooseVia('tfc:anvil/wrought_iron_bolt_from_rod')
  expect(nav.options).toEqual({ quantity: 20, via: ['tfc:anvil/wrought_iron_bolt_from_rod'] })
  expect(linkOf(nav, undefined).via).toEqual(['tfc:anvil/wrought_iron_bolt_from_rod'])
  expect(nav.cardKey).toBe(key)
  nav.chooseVia('tfc:anvil/wrought_iron_bolt_from_ingot')
  expect(nav.options).toEqual({ quantity: 20, via: [] })
})

test('a custom recipe keeps its options when reopened with the same rules', () => {
  const app = fresh()
  const nav = createNav(app, { dataset: minimalDataset(), source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openCustom({ id: 'test:custom', rules: ['hit_last'] })
  nav.setQuantity(7)
  nav.openCustom({ id: 'test:custom', rules: ['hit_last'] })
  expect(nav.options).toEqual({ quantity: 7, via: [] })
  expect(app.ui).toMatchObject({ selected: 'custom', custom: { id: 'test:custom', rules: ['hit_last'] } })
  expect(linkOf(nav, '5')).toMatchObject({
    recipeId: 'test:custom',
    rules: ['hit_last'],
    seed: '5',
    quantity: 7,
  })
})

// Regression: quantity and producer picks saved the tab's place over another tab's stored place.
test('quantity and producer changes leave the stored document untouched', () => {
  const app = fresh()
  const d = chainBuilder(chainDataset())
    .item('test:goal', { en: 'Goal', metal: 'wrought_iron' })
    .recipe('test:goal', { input: 'tfc:metal/bolt/wrought_iron', output: 'test:goal', metal: 'wrought_iron' })
    .build()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openGoalById('test:goal')
  const before = JSON.parse(JSON.stringify(app.ui))
  const save = vi.spyOn(app, 'setUi')
  nav.setQuantity(3)
  nav.chooseVia('tfc:anvil/wrought_iron_bolt_from_rod')
  expect(nav.options).toEqual({ quantity: 3, via: ['tfc:anvil/wrought_iron_bolt_from_rod'] })
  expect(save).not.toHaveBeenCalled()
  expect(app.ui).toEqual(before)
})

// Regression: hiding the card on Other discarded its quantity and producer choices.
test('the address goal keeps its options while its card is hidden', () => {
  const app = fresh()
  const d = chainDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  const via = ['tfc:anvil/wrought_iron_rod']
  nav.openGoalById('tfc:anvil/wrought_iron_bolt_from_rod', { quantity: 3 })
  nav.commit({ page: 'keep', selection: 'keep', via })
  nav.openPage({ kind: 'other' })
  expect(nav.options).toEqual({ quantity: 3, via })
  expect(linkOf(nav, '1')).toMatchObject({ quantity: 3, via, other: true })
  nav.openPage({ kind: 'metal', metal: 'wrought_iron' })
  expect(nav.options).toEqual({ quantity: 3, via })
})

// Regression: reapplying a bare address saved an unchanged stored place.
test('a bare address leaves an unchanged stored place untouched', () => {
  const app = fresh()
  const d = minimalDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openGoalById('tfc:anvil/copper_pickaxe_head')
  const save = vi.spyOn(app, 'setUi')
  applyLink(app, nav, { route: 'calculator' }, d)
  expect(save).not.toHaveBeenCalled()
})

// Regression: reopening this tab's place left another tab's last place saved instead.
test('reopening the place the tab holds saves it again', () => {
  const app = fresh()
  const d = minimalDataset()
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, { addRecent: vi.fn() })
  nav.openGoal(d.recipes[0]!)
  const save = vi.spyOn(app, 'setUi')
  nav.openGoal(d.recipes[0]!)
  expect(save).toHaveBeenCalledTimes(1)
})

// The sink records goal cards only.
test('openGoal records the goal in Recent', () => {
  const app = fresh()
  const d = minimalDataset()
  const recent = { addRecent: vi.fn() }
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, recent)
  nav.openGoal(d.recipes[0]!)
  expect(recent.addRecent).toHaveBeenCalledExactlyOnceWith(d.recipes[0]!.id)
})

test('a custom card is not recorded in Recent', () => {
  const app = fresh()
  const recent = { addRecent: vi.fn() }
  const nav = createNav(app, { dataset: minimalDataset(), source: { id: 'test' } }, recent)
  nav.openCustom({ id: 'test:custom', rules: [] })
  expect(recent.addRecent).not.toHaveBeenCalled()
})

// The sink records a goal even while the custom recipe draft remains.
test('a goal after a custom card is recorded in Recent', () => {
  const app = fresh()
  const d = minimalDataset()
  const recent = { addRecent: vi.fn() }
  const nav = createNav(app, { dataset: d, source: { id: 'test' } }, recent)
  nav.openCustom({ id: 'test:custom', rules: ['hit_last'] })
  nav.openGoal(d.recipes[0]!)
  expect(recent.addRecent).toHaveBeenCalledExactlyOnceWith(d.recipes[0]!.id)
})
