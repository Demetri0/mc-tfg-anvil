import { DatasetSchema } from '../../../src/lib/data/schema'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp } from '../helpers'

const raw = await (await fetch(`${import.meta.env.BASE_URL}data/0.13.19/dataset.json`)).json()
const dataset = () => DatasetSchema.parse(raw)
const goal = 'tfc:welding/wrought_iron_doubleingot'

test('tab title follows the goal, locale reload and pages without a goal', async () => {
  for (const locale of ['en', 'ru'] as const) {
    const app = await renderApp({ dataset: dataset(), hash: `#/r/${goal}?seed=12345`, locale })
    await expect.element(app.getByTestId('card-title')).toBeInTheDocument()
    const title = app.getByTestId('card-title').element().textContent!
    const metal = app.container.querySelector('.meta')!.textContent!.split('·')[0]!.trim()
    await expect.poll(() => document.title).toBe(`${title} · ${metal} — ${m.app_title()}`)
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
  const before = history.length
  await button.click()
  await expect.poll(() => location.hash).toContain('tfc:anvil/wrought_iron_from_bloom')
  await expect.poll(() => app.stores.appState.chain.quantity).toBe(6)
  expect(location.hash).toContain('n=6')
  expect(location.hash).not.toContain('via=')
  expect(history.length).toBe(before + 1)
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
  d.families.find((f) => f.key === weld.family)!.name = { en: 'Wrought Iron Double Ingot' }
  const app = await renderApp({ dataset: d, hash: `#/r/${goal}?seed=12345`, locale: 'en' })
  await expect.poll(() => document.title).toBe(`Wrought Iron Double Ingot — ${m.app_title()}`)
  const updated = structuredClone(d)
  updated.families.find((f) => f.key === weld.family)!.name = { en: 'Renamed Double Ingot' }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(updated))),
  )
  await app.stores.datasetState.reload()
  await expect.poll(() => document.title).toBe(`Renamed Double Ingot · Wrought Iron — ${m.app_title()}`)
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
