import { page } from 'vitest/browser'
import { chainDataset } from '../../fixtures/datasets'
import { DatasetSchema, nameIn } from '../../../src/lib/data/schema'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp, countHistoryEntries } from '../helpers'

const raw = await (await fetch(`${import.meta.env.BASE_URL}data/0.13.19/dataset.json`)).json()
const dataset = () => DatasetSchema.parse(raw)
const goal = 'tfc:welding/wrought_iron_doubleingot'

test('tab title follows the goal, locale reload and pages without a goal', async () => {
  for (const locale of ['en', 'ru'] as const) {
    const app = await renderApp({ dataset: dataset(), hash: `#/r/${goal}?seed=12345`, locale })
    await expect.element(app.getByTestId('card-title')).toBeInTheDocument()
    const title = nameIn(dataset().welds.find((g) => g.id === goal)!.output.name, locale)
    await expect.poll(() => document.title).toBe(`${title} — ${m.app_title()}`)
    location.hash = '#/fav?seed=12345'
    await expect.poll(() => document.title).toBe(m.app_title())
    await app.unmount()
  }
})

test('base material opens its producer with the shown count and default route', async () => {
  const app = await renderApp({ dataset: dataset(), hash: `#/r/${goal}?seed=12345&n=3`, locale: 'en' })
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const button = app.getByRole('button', { name: 'Open the chain for Wrought Iron Ingot' })
  await expect.element(button).toBeInTheDocument()
  expect(button.element().textContent).toContain('6')
  expect(button.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
  const entries = countHistoryEntries()
  await button.click()
  await expect.poll(() => location.hash).toContain('tfc:anvil/wrought_iron_from_bloom')
  await expect.poll(() => app.stores.appState.chain.quantity).toBe(6)
  expect(location.hash).toContain('n=6')
  expect(location.hash).not.toContain('via=')
  expect(entries()).toBe(1)
  const need = app.getByTestId('chain-need').element()
  expect(need.querySelector('button')).toBeNull()
  expect(need.textContent).toContain('Bloom')
  history.back()
  await expect.poll(() => location.hash).toContain(goal)
  await expect
    .element(app.getByRole('button', { name: 'Open the chain for Wrought Iron Ingot' }))
    .toBeInTheDocument()
})

test('tab title follows dataset reloads without repeating metal names', async () => {
  const d = dataset()
  const weld = d.welds.find((g) => g.id === goal)!
  weld.output.name = { en: 'Wrought Iron Double Ingot' }
  const app = await renderApp({ dataset: d, hash: `#/r/${goal}?seed=12345`, locale: 'en' })
  await expect.poll(() => document.title).toBe(`Wrought Iron Double Ingot — ${m.app_title()}`)
  const updated = structuredClone(d)
  updated.welds.find((g) => g.id === goal)!.output.name = { en: 'Renamed Double Ingot' }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(updated))),
  )
  await app.stores.datasetState.reload()
  await expect.poll(() => document.title).toBe(`Renamed Double Ingot — ${m.app_title()}`)
  location.hash = '#/welcome'
  await expect.poll(() => document.title).toBe(m.app_title())
})

test('custom recipe uses its card title in the tab', async () => {
  const app = await renderApp({
    dataset: dataset(),
    hash: '#/r/test:custom?seed=12345&rules=hit_last',
    locale: 'en',
  })
  await expect.element(app.getByTestId('card-title')).toBeInTheDocument()
  await expect
    .poll(() => document.title)
    .toBe(`${app.getByTestId('card-title').element().textContent} — ${m.app_title()}`)
})

test('custom recipe card has no favourite toggle', async () => {
  const app = await renderApp({ dataset: dataset(), hash: '#/r/test:custom?seed=12345&rules=hit_last' })
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  await expect
    .element(app.getByRole('button', { name: 'Add to favourites', exact: true }))
    .not.toBeInTheDocument()
})

test('material counts above the address limit open at 999 and stay on Favourites', async () => {
  const app = await renderApp({ dataset: dataset(), hash: `#/r/${goal}?seed=12345&n=600&at=fav` })
  const button = app.getByRole('button', { name: 'Open the chain for Wrought Iron Ingot' })
  await expect.element(button).toBeInTheDocument()
  expect(button.element().textContent).toContain('1200')
  await button.click()
  await expect.poll(() => app.stores.appState.chain.quantity).toBe(999)
  expect(location.hash).toContain('n=999')
  expect(location.hash).toContain('at=fav')
  expect(app.stores.appState.ui.group).toBe('fav')
})

test('sibling navigation stays on Favourites', async () => {
  const app = await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345&at=fav',
  })
  await app.getByRole('button', { name: /^Wrought Iron Ingot.*from Wrought Iron Ingot/ }).click()
  await expect.poll(() => location.hash).toContain('tfc:anvil/wrought_iron_bolt_from_ingot')
  expect(location.hash).toContain('at=fav')
  expect(app.stores.appState.ui.group).toBe('fav')
})

test('Russian inflected output name is the complete tab title', async () => {
  const d = chainDataset()
  const app = await renderApp({
    dataset: d,
    hash: '#/r/tfc:anvil/wrought_iron_from_bloom?seed=12345',
    locale: 'ru',
  })
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  await expect
    .poll(() => document.title)
    .toBe(`${d.recipes.find((r) => r.id.endsWith('from_bloom'))!.output.name.ru} — ${m.app_title()}`)
})

test('wrapped material buttons have separate tap areas at 360 px', async () => {
  await page.viewport(360, 740)
  try {
    const d = dataset()
    const weld = d.welds.find((g) => g.id === goal)!
    const producer = d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_from_bloom')!
    const item = 'test:second_ingot'
    d.items[item] = { ...d.items[producer.output.item]!, name: { en: 'Second Wrought Iron Ingot' } }
    d.recipes.push({
      ...producer,
      id: 'test:second_producer',
      output: { ...producer.output, item, name: d.items[item]!.name },
    })
    weld.inputs[1] = { ...weld.inputs[1], item, name: d.items[item]!.name }
    const app = await renderApp({ dataset: d, hash: `#/r/${goal}?seed=12345` })
    await expect.element(app.getByTestId('chain-need')).toBeInTheDocument()
    const boxes = [...app.getByTestId('chain-need').element().querySelectorAll('button')].map((b) =>
      b.getBoundingClientRect(),
    )
    expect(boxes).toHaveLength(2)
    expect(boxes[1]!.top).toBeGreaterThan(boxes[0]!.top)
    expect(boxes[1]!.top).toBeGreaterThanOrEqual(boxes[0]!.bottom)
  } finally {
    await page.viewport(1280, 720)
  }
})
