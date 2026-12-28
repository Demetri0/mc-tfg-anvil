import { createAppState } from '../../../src/lib/state/app-state.svelte'
import { createNav, type LoadedData } from '../../../src/lib/state/nav.svelte'
import { minimalDataset } from '../../fixtures/datasets'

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
  const nav = createNav(app, data)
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
  const nav = createNav(app, data)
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
  const nav = createNav(app, { dataset: minimalDataset(), source: { id: 'test' } })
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
