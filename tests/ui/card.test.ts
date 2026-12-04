import { readFileSync } from 'node:fs'
import { computeTarget } from '../../src/lib/core/target'
import { freshApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const SEED = '-7347267541319917241'
const fixtureTarget = (id: string) =>
  Number(
    readFileSync(`tests/fixtures/targets/seed_${SEED}.txt`, 'utf8')
      .split('\n')
      .find((l) => l.startsWith(id + ' '))!
      .split(' ')[1],
  )

async function openPickaxe(seeds = [{ input: SEED, name: 'TFGM1' }]) {
  const app = await freshApp({ seeds })
  app.render(app.App)
  await app.fireEvent.click((await app.screen.findAllByTestId('recipe-item'))[0]!)
  return app
}

test('the target matches the game for the chosen recipe and seed', async () => {
  const { screen } = await openPickaxe()
  expect(Number(screen.getByTestId('target').textContent)).toBe(
    fixtureTarget('tfc:anvil/copper_pickaxe_head'),
  )
})

test('tapping chips marks hits in order and shows the work', async () => {
  const { screen, fireEvent } = await openPickaxe()
  const chips = screen.getAllByTestId('chip')
  await fireEvent.click(chips[0]!)
  expect(screen.getByTestId('progress').textContent).toMatch(/^Done 1 of \d+, work \d+$/)
})

test('tapping a finished chip undoes it and every hit after it', async () => {
  const { screen, fireEvent } = await openPickaxe()
  const chips = screen.getAllByTestId('chip')
  for (const c of chips) await fireEvent.click(c)
  const total = Number(screen.getByTestId('progress').textContent!.match(/of (\d+)/)![1])
  await fireEvent.click(screen.getAllByTestId('chip')[0]!)
  expect(total).toBeGreaterThan(0)
  expect(screen.queryByTestId('progress')!.textContent).not.toMatch(/^Done/)
})

test('a custom recipe whose rules cannot be met says so instead of crashing', async () => {
  const { screen, fireEvent } = await openPickaxe()
  await fireEvent.input(screen.getByLabelText('Recipe id'), { target: { value: 'tfc:anvil/test' } })
  await fireEvent.change(screen.getByLabelText('Rule 1 type'), { target: { value: 'hit' } })
  await fireEvent.change(screen.getByLabelText('Rule 1 order'), { target: { value: 'last' } })
  await fireEvent.change(screen.getByLabelText('Rule 2 type'), { target: { value: 'draw' } })
  await fireEvent.change(screen.getByLabelText('Rule 2 order'), { target: { value: 'last' } })
  await fireEvent.click(screen.getByRole('button', { name: 'Calculate' }))
  expect(await screen.findByText('No hit order meets these rules.')).toBeInTheDocument()
})

test('a malformed custom recipe id is refused', async () => {
  const { screen, fireEvent } = await openPickaxe()
  await fireEvent.input(screen.getByLabelText('Recipe id'), { target: { value: 'not an id' } })
  await fireEvent.click(screen.getByRole('button', { name: 'Calculate' }))
  expect(screen.getByText(/A recipe id looks like/)).toBeInTheDocument()
})

test('switching the seed updates the target and resets progress', async () => {
  const { screen, fireEvent } = await openPickaxe([
    { input: SEED, name: 'A' },
    { input: '12345', name: 'B' },
  ])
  await fireEvent.click(screen.getAllByTestId('chip')[0]!)
  await fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
  const { within } = await import('@testing-library/svelte')
  const rows = within(screen.getByRole('dialog', { name: 'Menu' })).getAllByRole('listitem')
  await fireEvent.click(within(rows[1]!).getByRole('button', { name: /^Use/ }))
  await fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(Number(screen.getByTestId('target').textContent)).toBe(
    computeTarget(12345n, 'tfc:anvil/copper_pickaxe_head'),
  )
  expect(screen.getByTestId('progress').textContent).not.toMatch(/^Done/)
})

test('copy puts the hit plan on the clipboard as short text', async () => {
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  const { screen, fireEvent } = await openPickaxe()
  await fireEvent.click(screen.getByRole('button', { name: 'Copy hits' }))
  const text = (writeText.mock.calls[0] as unknown as [string])[0]
  expect(text).toMatch(/^[+-]\d+(x\d+)?( [+-]\d+(x\d+)?)*$/)
  const labels = screen
    .getAllByTestId('chip')
    .map((c) => c.getAttribute('aria-label')!.replace(/^\D+ /, '').replace(' ×', 'x').replace('−', '-'))
  expect(text).toBe(labels.join(' '))
  expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
})

test('the recipe id is shown but has no copy button', async () => {
  const { screen } = await openPickaxe()
  expect(screen.getByText('tfc:anvil/copper_pickaxe_head')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'copy' })).toBeNull()
})

test('a family uses the metal the picker shows, even when another metal comes first in the data', async () => {
  // Regression: the card took the family's first recipe (bronze) while the picker showed copper.
  const { minimalDataset } = await import('../data/fixtures')
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze' }, tier: 2 })
  d.recipes.unshift({ ...d.recipes[0]!, id: 'tfc:anvil/bronze_pickaxe_head', metal: 'bronze', tier: 2 })
  const fetch = vi.fn(async () => new Response(JSON.stringify(d)))
  const app = await freshApp({ seeds: [{ input: SEED }], fetch })
  app.render(app.App)
  await app.fireEvent.click((await app.screen.findAllByTestId('recipe-item'))[0]!)
  expect(Number(app.screen.getByTestId('target').textContent)).toBe(
    fixtureTarget('tfc:anvil/copper_pickaxe_head'),
  )
})

test('the input material stands out in its own badge', async () => {
  const { screen } = await openPickaxe()
  const badge = screen.getByTestId('card-input')
  expect(badge.textContent).toMatch(/From\s*Copper Ingot/)
  expect(screen.getByTestId('card-title').parentElement!.querySelector('.sub')!.textContent).not.toMatch(
    /Copper Ingot/,
  )
})

test('in russian the card shows english names in brackets', async () => {
  const app = await freshApp({ seeds: [{ input: SEED }], locale: 'ru' })
  app.render(app.App)
  await app.fireEvent.click((await app.screen.findAllByTestId('recipe-item'))[0]!)
  expect(app.screen.getByTestId('card-title').textContent).toMatch(/оголовье кирки\s*\(Pickaxe Head\)/)
  const input = app.screen.getByTestId('card-input')
  // the English name is a grey second line, without brackets
  expect(input.querySelector('.alt')!.textContent!.trim()).toBe('Copper Ingot')
  expect(input.textContent).not.toMatch(/\(Copper Ingot\)/)
})

test('the wake lock is not released between hits', async () => {
  // Regression (review M-3): every chip tap released and re-requested the screen lock.
  const calls: boolean[] = []
  vi.doMock('../../src/lib/wake-lock', () => ({ holdWakeLock: (on: boolean) => calls.push(on) }))
  const { screen, fireEvent } = await openPickaxe()
  const chips = screen.getAllByTestId('chip')
  await fireEvent.click(chips[0]!)
  await fireEvent.click(chips[1] ?? chips[0]!)
  const afterFirstHit = calls.slice(calls.indexOf(true))
  expect(afterFirstHit).not.toContain(false)
  vi.doUnmock('../../src/lib/wake-lock')
})

test('the required anvil shows as a mini card with its icon and tier', async () => {
  const { screen } = await openPickaxe()
  const anvil = screen.getByTestId('card-anvil')
  expect(anvil.querySelector('b')!.textContent!.trim()).toBe('T1+')
  expect(anvil.querySelector('.legend')!.textContent!.trim()).toBe('Tier')
  expect(anvil.querySelector('.ico')).not.toBeNull()
  expect(anvil).toHaveAccessibleName(/Copper Anvil/)
  expect(screen.queryByText(/anvil tier 1\+/)).toBeNull()
})

test('the input badge has the material icon and sits next to the anvil badge', async () => {
  const { screen } = await openPickaxe()
  const input = screen.getByTestId('card-input')
  expect(input.querySelector('.ico')).not.toBeNull()
  expect(input.parentElement).toBe(screen.getByTestId('card-anvil').parentElement)
})

/** The minimal dataset plus a recipe that makes the pickaxe head's input (copper ingot). */
async function withIngotRecipe() {
  const { minimalDataset } = await import('../data/fixtures')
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
  const app = await freshApp({
    seeds: [{ input: SEED }],
    fetch: vi.fn(async () => new Response(JSON.stringify(d))),
  })
  app.render(app.App)
  await app.fireEvent.click((await app.screen.findAllByTestId('recipe-item'))[0]!)
  return app
}

test('an input that another recipe makes opens that recipe when tapped', async () => {
  const { screen, fireEvent } = await withIngotRecipe()
  const badge = screen.getByRole('button', { name: /From\s*Copper Ingot/ })
  expect(badge).toBe(screen.getByTestId('card-input'))
  await fireEvent.click(badge)
  expect(screen.getByText('tfc:anvil/copper_ingot')).toBeInTheDocument()
  expect(screen.getByTestId('card-input').textContent).toMatch(/Copper Double Ingot/)
})

test('an input that no recipe makes is not a button', async () => {
  const { screen } = await openPickaxe()
  expect(screen.getByTestId('card-input').tagName).not.toBe('BUTTON')
  expect(screen.queryByRole('button', { name: /From\s*Copper Ingot/ })).toBeNull()
})

describe('compact sticky card', () => {
  /** A stand-in IntersectionObserver: the test says when the hit plan leaves or re-enters the screen. */
  function stubObserver() {
    const observers: { cb: IntersectionObserverCallback; el?: Element }[] = []
    class IO {
      private o: { cb: IntersectionObserverCallback; el?: Element }
      constructor(cb: IntersectionObserverCallback) {
        this.o = { cb }
        observers.push(this.o)
      }
      observe(el: Element) {
        this.o.el = el
      }
      disconnect() {}
      unobserve() {}
    }
    vi.stubGlobal('IntersectionObserver', IO)
    return (visible: boolean) => {
      for (const o of observers)
        o.cb(
          [
            {
              isIntersecting: visible,
              boundingClientRect: { top: visible ? 100 : -400 },
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        )
    }
  }

  test('scrolling the hit plan off screen shows a compact bar with the main info only', async () => {
    const setVisible = stubObserver()
    const { screen } = await openPickaxe()
    expect(screen.queryByTestId('card-compact')).toBeNull()
    setVisible(false)
    await new Promise((r) => setTimeout(r))
    const bar = await screen.findByTestId('card-compact')
    const { within } = await import('@testing-library/svelte')
    expect(bar.textContent).toMatch(/Pickaxe Head/)
    expect(within(bar).getByTestId('compact-target').textContent).toBe(
      screen.getByTestId('target').textContent,
    )
    expect(within(bar).getAllByTestId('chip').length).toBeGreaterThan(0)
    // only the main info: no rules, no badges, no legend
    expect(within(bar).queryByTestId('card-input')).toBeNull()
    expect(bar.querySelector('.legend')).toBeNull()
    setVisible(true)
    await vi.waitFor(() => expect(screen.queryByTestId('card-compact')).toBeNull())
  })

  test('marking a hit in the compact bar marks it on the card too', async () => {
    const setVisible = stubObserver()
    const { screen, fireEvent, within } = await openPickaxe()
    setVisible(false)
    const bar = await screen.findByTestId('card-compact')
    await fireEvent.click(within(bar).getAllByTestId('chip')[0]!)
    expect(screen.getByTestId('progress').textContent).toMatch(/^Done 1 of \d+/)
  })
})
