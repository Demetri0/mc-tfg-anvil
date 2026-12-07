/** Earlier anvil stages above the card: the bloom is worked twice before it is an ingot. */
import { computeTarget } from '../../../src/lib/core/target'
import { bloomDataset } from '../../fixtures/datasets'
import { renderApp } from '../helpers'

// a floor entry, so a Back that finds nothing to undo stays on the test page
beforeEach(() => history.pushState(null, '', location.href))

const SEED = 12345n
const open = (id: string, locale: 'en' | 'ru' = 'en') =>
  renderApp({
    seeds: [{ input: String(SEED) }],
    dataset: bloomDataset(),
    hash: `#/r/${id}?seed=${SEED}`,
    locale,
  })
type App = Awaited<ReturnType<typeof open>>

const stages = (app: App) => app.getByTestId('chain-stage')
const text = (el: { element(): Element }) => el.element().textContent ?? ''

test('the wrought iron ingot shows the bloom stage above it, with its own target', async () => {
  const app = await open('tfc:anvil/wrought_iron_from_bloom')
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  expect(stages(app).all()).toHaveLength(1)
  const stage = stages(app).first()
  expect(text(stage)).toMatch(/Refined Iron Bloom/)
  expect(text(stage)).toMatch(/from: Raw Iron Bloom/)
  expect(Number(text(stage.getByTestId('chain-target')))).toBe(
    computeTarget(SEED, 'tfc:anvil/refined_iron_bloom'),
  )
  // the card below is the ingot itself
  expect(Number(text(app.getByTestId('target')))).toBe(
    computeTarget(SEED, 'tfc:anvil/wrought_iron_from_bloom'),
  )
})

test('a longer chain lists every stage, earliest first', async () => {
  const app = await open('tfc:anvil/wrought_iron_rod')
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  expect(
    stages(app)
      .all()
      .map((s) => (text(s).match(/Refined Iron Bloom|Wrought Iron Ingot/) ?? [''])[0]),
  ).toEqual(['Refined Iron Bloom', 'Wrought Iron Ingot'])
})

test('a recipe whose input is not made on the anvil has no stages', async () => {
  const app = await open('tfc:anvil/refined_iron_bloom')
  await expect.element(app.getByTestId('target')).toBeInTheDocument()
  await expect.element(app.getByTestId('chain')).not.toBeInTheDocument()
})

test('hits are marked on a stage without touching the card', async () => {
  const app = await open('tfc:anvil/wrought_iron_from_bloom')
  const chips = stages(app).first().getByTestId('chip')
  await expect.element(chips.first()).toBeInTheDocument()
  // a "×N" chip takes N taps: tap each until it shows as done
  for (const c of chips.all()) {
    while (!c.element().classList.contains('done')) await c.click()
  }
  await expect.poll(() => stages(app).first().element().classList.contains('finished')).toBe(true)
  expect(text(app.getByTestId('progress'))).not.toMatch(/^Done/)
})

test('tapping a stage opens it as the card, and Back returns', async () => {
  const app = await open('tfc:anvil/wrought_iron_from_bloom')
  await stages(app)
    .first()
    .getByRole('button', { name: /Refined Iron Bloom/ })
    .click()
  await expect.element(app.getByText('tfc:anvil/refined_iron_bloom', { exact: true })).toBeInTheDocument()
  await expect.element(app.getByTestId('chain')).not.toBeInTheDocument()
  history.back()
  await expect
    .element(app.getByText('tfc:anvil/wrought_iron_from_bloom', { exact: true }))
    .toBeInTheDocument()
})

test('in russian the stages use russian names', async () => {
  const app = await open('tfc:anvil/wrought_iron_from_bloom', 'ru')
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  expect(text(stages(app).first())).toMatch(/Очищенная крица/)
})

describe('in the compact sticky card', () => {
  async function scrolled() {
    const app = await open('tfc:anvil/wrought_iron_from_bloom')
    await expect.element(app.getByTestId('chain')).toBeInTheDocument()
    const pad = document.createElement('div')
    pad.style.height = '3000px'
    app.container.append(pad)
    window.scrollTo(0, 2000)
    const bar = app.getByTestId('card-compact')
    await expect.element(bar).toBeVisible()
    return { app, bar }
  }

  test('the earlier stages stay in view with their targets', async () => {
    const { bar } = await scrolled()
    const stage = bar.getByTestId('chain-stage')
    await expect.element(stage).toBeVisible()
    expect(text(stage)).toMatch(/Refined Iron Bloom/)
    expect(Number(text(stage.getByTestId('chain-target')))).toBe(
      computeTarget(SEED, 'tfc:anvil/refined_iron_bloom'),
    )
  })

  test('a hit marked on a stage in the bar is marked on the stage above the card too', async () => {
    const { app, bar } = await scrolled()
    await bar.getByTestId('chain-stage').getByTestId('chip').first().click()
    window.scrollTo(0, 0)
    // one tap marks one hit: a whole chip, or the first dot of a "×N" chip
    const full = app.getByTestId('chain').getByTestId('chip').first().element()
    const marked = () => full.classList.contains('done') || full.querySelector('.dot.on') !== null
    await expect.poll(marked).toBe(true)
  })
})
