import { page } from 'vitest/browser'
import { computeTarget } from '../../../src/lib/core/target'
import { minimalDataset } from '../../fixtures/datasets'
import targets from '../../fixtures/targets/seed_-7347267541319917241.txt?raw'
import { renderApp, type Setup } from '../helpers'

// the wake lock is the browser's: record what the card asks of it
const wake = vi.hoisted(() => ({ calls: [] as boolean[] }))
vi.mock('../../../src/lib/wake-lock', () => ({ holdWakeLock: (on: boolean) => wake.calls.push(on) }))

const SEED = '-7347267541319917241'
const fixtureTarget = (id: string) =>
  Number(
    targets
      .split('\n')
      .find((l) => l.startsWith(id + ' '))!
      .split(' ')[1],
  )

async function openPickaxe(seeds: Setup['seeds'] = [{ input: SEED, name: 'TFGM1' }], more: Setup = {}) {
  const app = await renderApp({ seeds, ...more })
  await app.getByTestId('recipe-item').first().click()
  await expect.element(app.getByTestId('target')).toBeInTheDocument()
  return app
}

const text = async (l: { element(): Element }) => l.element().textContent ?? ''
/** waits until the element's text matches (`toHaveTextContent(regex)` is unreliable with anchors) */
const textMatches = (l: { element(): Element }, re: RegExp) =>
  expect.poll(() => l.element().textContent ?? '').toMatch(re)

test('the target matches the game for the chosen recipe and seed', async () => {
  const app = await openPickaxe()
  expect(Number(await text(app.getByTestId('target')))).toBe(fixtureTarget('tfc:anvil/copper_pickaxe_head'))
})

test('tapping chips marks hits in order and shows the work', async () => {
  const app = await openPickaxe()
  await app.getByTestId('chip').first().click()
  await textMatches(app.getByTestId('progress'), /^Done 1 of \d+, work \d+$/)
})

test('tapping a finished chip undoes it and every hit after it', async () => {
  const app = await openPickaxe()
  for (const c of app.getByTestId('chip').all()) await c.click()
  const total = Number((await text(app.getByTestId('progress'))).match(/of (\d+)/)![1])
  await app.getByTestId('chip').first().click()
  expect(total).toBeGreaterThan(0)
  await expect.poll(() => app.getByTestId('progress').element().textContent ?? '').not.toMatch(/^Done/)
})

test('a custom recipe whose rules cannot be met says so instead of crashing', async () => {
  const app = await openPickaxe()
  await app.getByText('Custom recipe').click()
  await app.getByLabelText('Recipe id').fill('tfc:anvil/test')
  await app.getByLabelText('Rule 1 type').selectOptions('hit')
  await app.getByLabelText('Rule 1 order').selectOptions('last')
  await app.getByLabelText('Rule 2 type').selectOptions('draw')
  await app.getByLabelText('Rule 2 order').selectOptions('last')
  await app.getByRole('button', { name: 'Calculate' }).click()
  await expect.element(app.getByText('No hit order meets these rules.')).toBeInTheDocument()
})

test('a malformed custom recipe id is refused', async () => {
  const app = await openPickaxe()
  await app.getByText('Custom recipe').click()
  await app.getByLabelText('Recipe id').fill('not an id')
  await app.getByRole('button', { name: 'Calculate' }).click()
  await expect.element(app.getByText(/A recipe id looks like/)).toBeInTheDocument()
})

test('switching the seed updates the target and resets progress', async () => {
  const app = await openPickaxe([
    { input: SEED, name: 'A' },
    { input: '12345', name: 'B' },
  ])
  await app.getByTestId('chip').first().click()
  await app.getByRole('button', { name: 'Menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await menu.getByRole('listitem').nth(1).getByRole('button', { name: /^Use/ }).click()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect
    .element(app.getByTestId('target'))
    .toHaveTextContent(String(computeTarget(12345n, 'tfc:anvil/copper_pickaxe_head')))
  await expect.poll(() => app.getByTestId('progress').element().textContent ?? '').not.toMatch(/^Done/)
})

test('copy puts the hit plan on the clipboard as short text', async () => {
  const writeText = vi.fn(async (_: string) => {})
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  const app = await openPickaxe()
  await app.getByRole('button', { name: 'Copy hits' }).click()
  await expect.poll(() => writeText.mock.calls.length).toBe(1)
  const copied = writeText.mock.calls[0]![0]
  expect(copied).toMatch(/^[+-]\d+(x\d+)?( [+-]\d+(x\d+)?)*$/)
  const labels = app
    .getByTestId('chip')
    .elements()
    .map((c) => c.getAttribute('aria-label')!.replace(/^\D+ /, '').replace(' ×', 'x').replace('−', '-'))
  expect(copied).toBe(labels.join(' '))
  await expect.element(app.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
})

test('the recipe id is shown but has no copy button', async () => {
  const app = await openPickaxe()
  await expect.element(app.getByText('tfc:anvil/copper_pickaxe_head')).toBeInTheDocument()
  await expect.element(app.getByRole('button', { name: 'copy' })).not.toBeInTheDocument()
})

test('a family uses the metal the picker shows, even when another metal comes first in the data', async () => {
  // Regression: the card took the family's first recipe (bronze) while the picker showed copper.
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze' }, tier: 2 })
  d.recipes.unshift({ ...d.recipes[0]!, id: 'tfc:anvil/bronze_pickaxe_head', metal: 'bronze', tier: 2 })
  const app = await openPickaxe([{ input: SEED }], { dataset: d })
  expect(Number(await text(app.getByTestId('target')))).toBe(fixtureTarget('tfc:anvil/copper_pickaxe_head'))
})

test('the input material stands out in its own badge', async () => {
  const app = await openPickaxe()
  await textMatches(app.getByTestId('card-input'), /From\s*Copper Ingot/)
  const sub = app.getByTestId('card-title').element().parentElement!.querySelector('.sub')!
  expect(sub.textContent).not.toMatch(/Copper Ingot/)
})

test('in russian the card shows english names in brackets', async () => {
  const app = await openPickaxe([{ input: SEED }], { locale: 'ru' })
  await textMatches(app.getByTestId('card-title'), /оголовье кирки\s*\(Pickaxe Head\)/)
  const input = app.getByTestId('card-input').element()
  // the English name is a grey second line, without brackets
  expect(input.querySelector('.alt')!.textContent!.trim()).toBe('Copper Ingot')
  expect(input.textContent).not.toMatch(/\(Copper Ingot\)/)
})

test('the wake lock is not released between hits', async () => {
  // Regression (review M-3): every chip tap released and re-requested the screen lock.
  const app = await openPickaxe()
  wake.calls.length = 0
  const chips = app.getByTestId('chip')
  await chips.first().click()
  await chips.nth(1).click()
  const afterFirstHit = wake.calls.slice(wake.calls.indexOf(true))
  expect(afterFirstHit.length).toBeGreaterThan(0)
  expect(afterFirstHit).not.toContain(false)
})

test('the required anvil shows as a mini card with its icon and tier', async () => {
  const app = await openPickaxe()
  const anvil = app.getByTestId('card-anvil')
  expect(anvil.element().querySelector('b')!.textContent!.trim()).toBe('T1+')
  expect(anvil.element().querySelector('.legend')!.textContent!.trim()).toBe('Tier')
  expect(anvil.element().querySelector('.ico')).not.toBeNull()
  await expect.element(anvil).toHaveAccessibleName(/Copper Anvil/)
  await expect.element(app.getByText(/anvil tier 1\+/)).not.toBeInTheDocument()
})

test('the input badge has the material icon and sits next to the anvil badge', async () => {
  const app = await openPickaxe()
  const input = app.getByTestId('card-input').element()
  expect(input.querySelector('.ico')).not.toBeNull()
  expect(input.parentElement).toBe(app.getByTestId('card-anvil').element().parentElement)
})

/** The minimal dataset plus a recipe that makes the pickaxe head's input (copper ingot). */
function withIngotRecipe() {
  const d = minimalDataset()
  d.recipes.push({
    id: 'tfc:anvil/copper_ingot',
    rules: ['hit_last'],
    tier: 1,
    input: { item: 'tfc:metal/double_ingot/copper', name: { en: 'Copper Double Ingot' } },
    output: { item: 'tfc:metal/ingot/copper', name: { en: 'Copper Ingot' }, count: 2 },
    metal: 'copper',
    group: 'other',
  })
  return openPickaxe([{ input: SEED }], { dataset: d })
}

test('an input that another recipe makes opens that recipe when tapped', async () => {
  const app = await withIngotRecipe()
  const badge = app.getByRole('button', { name: /From\s*Copper Ingot/ })
  expect(badge.element()).toBe(app.getByTestId('card-input').element())
  await badge.click()
  await expect.element(app.getByText('tfc:anvil/copper_ingot')).toBeInTheDocument()
  await textMatches(app.getByTestId('card-input'), /Copper Double Ingot/)
})

test('an input that no recipe makes is not a button', async () => {
  const app = await openPickaxe()
  expect(app.getByTestId('card-input').element().tagName).not.toBe('BUTTON')
  await expect.element(app.getByRole('button', { name: /From\s*Copper Ingot/ })).not.toBeInTheDocument()
})

describe('compact sticky card', () => {
  /** room to scroll the card away: the fixture's page is short */
  async function scrollable() {
    const app = await openPickaxe()
    const pad = document.createElement('div')
    pad.style.height = '3000px'
    app.container.append(pad)
    return app
  }

  test('scrolling the hit plan off screen shows a compact bar with the main info only', async () => {
    const app = await scrollable()
    await expect.element(app.getByTestId('card-compact')).not.toBeInTheDocument()
    window.scrollTo(0, 2000)
    const bar = app.getByTestId('card-compact')
    await expect.element(bar).toBeVisible()
    await textMatches(bar, /Pickaxe Head/)
    await expect
      .element(bar.getByTestId('compact-target'))
      .toHaveTextContent(await text(app.getByTestId('target')))
    expect(bar.getByTestId('chip').elements().length).toBeGreaterThan(0)
    // only the main info: no rules, no badges, no legend
    await expect.element(bar.getByTestId('card-input')).not.toBeInTheDocument()
    expect(bar.element().querySelector('.legend')).toBeNull()
    // right under the sticky search bar
    await expect.poll(() => Math.round(bar.element().getBoundingClientRect().top)).toBe(58)
    window.scrollTo(0, 0)
    await expect.element(app.getByTestId('card-compact')).not.toBeInTheDocument()
  })

  test('marking a hit in the compact bar marks it on the card too', async () => {
    const app = await scrollable()
    window.scrollTo(0, 2000)
    const bar = app.getByTestId('card-compact')
    await expect.element(bar).toBeVisible()
    await bar.getByTestId('chip').first().click()
    await textMatches(app.getByTestId('progress'), /^Done 1 of \d+/)
  })
})
