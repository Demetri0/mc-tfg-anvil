import { page, userEvent } from 'vitest/browser'
import { computeTarget } from '../../../src/lib/core/target'
import { chainDataset, minimalDataset } from '../../fixtures/datasets'
import targets from '../../fixtures/targets/seed_-7347267541319917241.txt?raw'
import { renderApp, type Setup } from '../helpers'
import pkg from '../../../package.json'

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

test('the target matches the game for the chosen recipe and seed', async () => {
  const app = await openPickaxe()
  expect(Number(await text(app.getByTestId('target')))).toBe(fixtureTarget('tfc:anvil/copper_pickaxe_head'))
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
  expect(app.getByTestId('chain').element().querySelector('.done')).toBeNull()
})

test.each(['single', 'intermediate'] as const)(
  'copy matches the displayed %s step and success resets',
  async (kind) => {
    const writeText = vi.fn(async (_: string) => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const app =
      kind === 'single'
        ? await openPickaxe()
        : await renderApp({
            dataset: chainDataset(),
            hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345',
            locale: 'en',
          })
    await expect.element(app.getByTestId('chain')).toBeInTheDocument()
    const step = app
      .getByTestId('chain-step')
      .elements()
      .find((s) => s.querySelector('.chip'))!
    const displayed = [...step.querySelectorAll('.chip')]
      .map((tile) => {
        const value = tile.querySelector('.v')!.textContent!.replace('−', '-')
        const count = (tile.querySelector('.x')?.textContent ?? '').trim().replace('×', 'x')
        return value + count
      })
      .join(' ')
    await userEvent.click(step.querySelector<HTMLButtonElement>('.target')!)
    await app.getByRole('button', { name: 'Copy hits' }).click()
    await expect.poll(() => writeText.mock.calls.length).toBe(1)
    expect(writeText.mock.calls[0]![0]).toMatch(/^[+-]\d+(x\d+)?( [+-]\d+(x\d+)?)*$/)
    expect(writeText.mock.calls[0]![0]).toBe(displayed)
    await expect.element(app.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
    await expect.element(app.getByRole('button', { name: 'Copy hits' })).toBeInTheDocument()
  },
)

test('the recipe id is shown but has no copy button', async () => {
  const app = await openPickaxe()
  await app.getByRole('button', { name: /Target \d+, step details/ }).click()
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

describe('compact sticky card', () => {
  test('marking a chip in the compact bar marks the same chip on the card', async () => {
    const app = await scrollable()
    window.scrollTo(0, 2000)
    const bar = app.getByTestId('card-compact')
    await expect.element(bar).toBeVisible()
    const compactChip = bar.getByTestId('chip').last()
    await compactChip.click()
    await expect.element(app.getByTestId('chain').getByTestId('chip').last()).toHaveClass(/done/)
    await compactChip.click()
    await expect.element(app.getByTestId('chain').getByTestId('chip').last()).not.toHaveClass(/done/)
    window.scrollTo(0, 0)
  })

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
    expect(bar.element().textContent).not.toContain('Pickaxe Head')
    await expect
      .element(bar.getByTestId('compact-target'))
      .toHaveTextContent(await text(app.getByTestId('target')))
    expect(bar.element().querySelectorAll('.chip').length).toBeGreaterThan(0)
    // only the main info: no rules, no badges, no legend
    await expect.element(bar.getByTestId('card-input')).not.toBeInTheDocument()
    expect(bar.element().querySelector('.legend')).toBeNull()
    // right under the sticky search bar
    await expect.poll(() => Math.round(bar.element().getBoundingClientRect().top)).toBe(58)
    window.scrollTo(0, 0)
    await expect.element(app.getByTestId('card-compact')).not.toBeInTheDocument()
  })
})

test('target details contain the localized input, anvil and recipe id and close by keyboard', async () => {
  const app = await openPickaxe([{ input: SEED }], { locale: 'ru' })
  const details = app.getByRole('button', { name: /Цель \d+, подробности шага/ })
  await details.click()
  await expect.element(app.getByTestId('card-input')).toBeInTheDocument()
  expect(app.getByTestId('card-input').element().textContent).toContain('Медный слиток')
  expect(app.getByTestId('card-anvil').element().querySelector('.ico')).not.toBeNull()
  await expect.element(app.getByText('tfc:anvil/copper_pickaxe_head')).toBeInTheDocument()
  await userEvent.keyboard('{Enter}')
  await expect.element(app.getByTestId('card-input')).not.toBeInTheDocument()
})

test('tapping a marked chip undoes it', async () => {
  const app = await openPickaxe()
  const tile = app.getByTestId('chip').last()
  for (let i = 0; i < 4 && !tile.element().classList.contains('done'); i++) await tile.click()
  expect(tile.element().classList.contains('done')).toBe(true)
  await tile.click()
  expect(tile.element().classList.contains('done')).toBe(false)
})

test('the collapsed custom recipe shows a marker that it opens', async () => {
  // Regression: display: flex on <summary> dropped the disclosure marker, so the heading looked like an empty section
  const app = await openPickaxe()
  const summary = app.getByText('Custom recipe').element()
  const marker = getComputedStyle(summary, '::before').content
  expect(marker).not.toMatch(/^(none|normal|"")$/)
  const closed = getComputedStyle(summary, '::before').transform
  await app.getByText('Custom recipe').click()
  expect(getComputedStyle(summary, '::before').transform).not.toBe(closed)
})

test('the footer names the version from package.json and links to the changes', async () => {
  const app = await openPickaxe()
  const link = app.getByRole('link', { name: 'What changed' })
  await expect
    .element(link)
    .toHaveAttribute('href', 'https://github.com/Demetri0/mc-tfg-anvil/blob/main/CHANGELOG.md')
  expect(link.element().parentElement?.textContent).toContain(`Version ${pkg.version}`)
})
