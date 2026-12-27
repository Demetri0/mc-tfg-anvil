import { page, userEvent } from 'vitest/browser'
import { parseRule } from '../../../src/lib/core/rules'
import { formatPlan, solve } from '../../../src/lib/core/solver'
import { computeTarget } from '../../../src/lib/core/target'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp, countHistoryEntries } from '../support/render'

const open = (goal = 'tfc:anvil/wrought_iron_shield', dataset = chainDataset(), locale: 'en' | 'ru' = 'en') =>
  renderApp({ dataset, hash: `#/r/${goal}?seed=12345`, locale })

test('the shield goal renders 4 step cards in order, with targets only on forgings', async () => {
  const app = await open()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const steps = app.getByTestId('chain-step').elements()
  expect(steps.map((s) => s.getAttribute('data-id'))).toEqual([
    'tfc:welding/wrought_iron_double_ingot',
    'tfc:anvil/wrought_iron_plate',
    'tfc:welding/wrought_iron_double_plate',
    'tfc:anvil/wrought_iron_shield',
  ])
  for (const step of steps) {
    const target = step.querySelector('[data-testid="target"]')
    if (step.getAttribute('data-id')!.includes('welding')) expect(target).toBeNull()
    else expect(target?.textContent).toBe(String(computeTarget(12345n, step.getAttribute('data-id')!)))
  }
})

test('quantity + twice gives six plate runs and twelve ingots', async () => {
  const app = await open()
  await app.getByRole('button', { name: 'Increase quantity' }).click()
  await app.getByRole('button', { name: 'Increase quantity' }).click()
  await expect.poll(() => app.getByTestId('chain-need').element().textContent).toContain('12')
  expect(app.container.querySelector('[data-id="tfc:anvil/wrought_iron_plate"]')?.textContent).toContain('×6')
  expect(location.hash).toContain('n=3')
})

test('bolt from rod has no rod switch and the goal sibling opens another address', async () => {
  const app = await open('tfc:anvil/wrought_iron_bolt_from_rod')
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  expect(app.container.querySelector('[data-id="tfc:anvil/wrought_iron_rod"] .variants')).toBeNull()
  await app.getByRole('button', { name: /^Wrought Iron Ingot.*from Wrought Iron Ingot/ }).click()
  await expect.poll(() => location.hash).toContain('tfc:anvil/wrought_iron_bolt_from_ingot')
})

test('an unsolvable step shows no-plan while the other steps still render', async () => {
  const d = chainDataset()
  d.recipes.find((r) => r.id.endsWith('_plate'))!.rules = ['hit_last', 'draw_last']
  const app = await open(undefined, d)
  await expect.element(app.getByText('No hit order meets these rules.')).toBeInTheDocument()
  expect(app.getByTestId('chain-step').elements()).toHaveLength(4)
  expect(app.container.querySelectorAll('.seq')).toHaveLength(1)
})

test('Russian chestplate at 360 px has no horizontal overflow', async () => {
  await page.viewport(360, 740)
  try {
    const app = await open('tfc:welding/wrought_iron_chestplate', chainDataset(), 'ru')
    await expect.element(app.getByTestId('chain')).toBeInTheDocument()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
    const card = app.getByTestId('chain').element()
    for (const name of [
      'Кованый нагрудник',
      'Незаконченный кованый нагрудник',
      'Двойной лист кованого железа',
      'Лист кованого железа',
      'Двойной слиток из кованого железа',
      'Слиток кованого железа',
      'Кованое железо',
    ]) {
      expect(card.textContent).toContain(name)
    }
    for (const tile of card.querySelectorAll('button')) {
      expect(tile.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
      expect(tile.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    }
  } finally {
    await page.viewport(1280, 720)
  }
})

test('marking later tiles and undoing affect only their own step', async () => {
  const app = await open()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const card = app.getByTestId('chain').element()
  expect(card.querySelector('.meta')?.textContent).toBe('T2') // the title already names the metal
  const steps = app.getByTestId('chain-step').elements()
  for (const step of steps.filter((s) => s.querySelector('.chip'))) {
    const untouched = [
      card.querySelector('header')!,
      app.getByTestId('chain-need').element(),
      ...steps.filter((s) => s !== step),
    ]
    const before = untouched.map((e) => e.outerHTML)
    const tiles = [...step.querySelectorAll<HTMLButtonElement>('.chip')]
    expect(tiles.length).toBeGreaterThan(1)
    const later = tiles[1]!
    for (let n = 0; n < 30 && !later.classList.contains('done'); n++) {
      await userEvent.click(later)
      expect(untouched.map((e) => e.outerHTML)).toEqual(before)
    }
    expect(later.classList.contains('done')).toBe(true)
    expect(tiles[0]!.classList.contains('done')).toBe(true)
    await userEvent.click(tiles[0]!)
    expect(tiles.every((tile) => !tile.classList.contains('done'))).toBe(true)
    expect(untouched.map((e) => e.outerHTML)).toEqual(before)
  }
})

test('a variant rebuilds the earlier steps and clears marks', async () => {
  const d = chainDataset()
  const bolt = d.recipes.find((r) => r.id.endsWith('_bolt_from_ingot'))!
  d.recipes.push({
    ...bolt,
    id: 'test:goal',
    input: { ...bolt.output },
    output: { item: 'test:goal', count: 1, name: { en: 'Goal' } },
  })
  d.items['test:goal'] = { name: { en: 'Goal' }, metal: 'wrought_iron' }
  const app = await open('test:goal', d)
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  await app.getByTestId('chip').first().click()
  const variants = () => [...app.container.querySelectorAll<HTMLButtonElement>('.variants button')]
  const order = variants().map((b) => b.textContent)
  expect(variants().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
  await app.getByRole('button', { name: /from Wrought Iron Rod/ }).click()
  await expect.poll(() => app.getByTestId('chain-step').elements().length).toBe(3)
  expect(location.hash).toContain('via=')
  expect(variants().map((b) => b.textContent)).toEqual(order)
  expect(variants().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
  expect(app.getByTestId('chain').element().querySelector('.chip.done')).toBeNull()
  expect(app.getByTestId('chain-step').elements()[0]!.getAttribute('data-id')).toBe(
    'tfc:anvil/wrought_iron_rod',
  )
  await app.getByRole('button', { name: /from Wrought Iron Ingot/ }).click()
  await expect.poll(() => app.stores.appState.chain.via).toEqual([])
  expect(location.hash).not.toContain('via=')
})

test('quantity editing clamps to 999 and changing quantity clears marks', async () => {
  const app = await open()
  await app.getByTestId('chip').first().click()
  await app.getByRole('button', { name: 'Quantity', exact: true }).click()
  const input = app.getByRole('spinbutton', { name: 'Quantity' })
  await input.fill('1200')
  await userEvent.keyboard('{Enter}')
  await expect.element(app.getByRole('button', { name: 'Increase quantity' })).toBeDisabled()
  expect(app.stores.appState.chain.quantity).toBe(999)
  expect(app.getByTestId('chain').element().querySelector('.chip.done')).toBeNull()
})

test('search opens a weld goal as a full chain', async () => {
  const app = await renderApp({ dataset: chainDataset(), hash: '#/m/wrought_iron?seed=12345', locale: 'en' })
  await app.getByRole('combobox').fill('chestplate')
  await app.getByTestId('search-result').first().click()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  expect(app.getByTestId('chain-step').elements().at(-1)?.getAttribute('data-id')).toBe(
    'tfc:welding/wrought_iron_chestplate',
  )
})

test('sibling keeps twenty bolts in one history entry', async () => {
  const app = await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345&n=20',
    locale: 'en',
  })
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  await expect.poll(() => location.hash).toContain('n=20')
  const entries = countHistoryEntries()
  await app.getByRole('button', { name: /^Wrought Iron Ingot.*from Wrought Iron Ingot/ }).click()
  await expect.poll(() => location.hash).toContain('bolt_from_ingot')
  expect(app.stores.appState.chain.quantity).toBe(20)
  await expect.element(app.getByRole('button', { name: 'Quantity', exact: true })).toHaveTextContent('20')
  expect(location.hash).toContain('n=20')
  expect(entries()).toBe(1)
})

test('quantity keyboard changes preserve focus and details and clear marks', async () => {
  const app = await open()
  await app.getByTestId('chip').first().click()
  await expect.element(app.getByTestId('target').first()).toBeInTheDocument()
  const target = app.getByTestId('target').first().element().closest('button')!
  await userEvent.click(target)
  const increase = app.getByRole('button', { name: 'Increase quantity' }).element() as HTMLButtonElement
  increase.focus()
  await userEvent.keyboard('{Enter}{Enter}')
  expect(document.activeElement).toBe(increase)
  expect(app.stores.appState.chain.quantity).toBe(3)
  expect(target.getAttribute('aria-expanded')).toBe('true')
  expect(app.getByTestId('chain').element().querySelector('.chip.done')).toBeNull()
})

test('target accessible name includes its number', async () => {
  const app = await open()
  await expect.element(app.getByTestId('target').first()).toBeInTheDocument()
  const target = app.getByTestId('target').first().element()
  await expect
    .element(target.closest('button')!)
    .toHaveAccessibleName(`Target ${target.textContent}, step details`)
})

test('custom recipes omit the empty materials line', async () => {
  const app = await renderApp({
    dataset: chainDataset(),
    hash: '#/r/test:custom?seed=12345&rules=hit_last',
    locale: 'en',
  })
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  expect(app.container.querySelector('[data-testid="chain-need"]')).toBeNull()
})

test('long Russian weld titles reserve room for the badge at 360px', async () => {
  await page.viewport(360, 740)
  try {
    const d = chainDataset()
    const weld = d.welds.at(-1)!
    d.families.find((f) => f.key === weld.family)!.name.ru = 'Очень длинное название кованого нагрудника'
    const app = await renderApp({ dataset: d, hash: '#/m/wrought_iron?seed=12345', locale: 'ru' })
    await expect.element(app.getByTestId('recipe-item').first()).toBeInTheDocument()
    const tile = app.container.querySelector(`[data-recipe="${weld.id}"]`)!
    const title = tile.querySelector('.title')!.getBoundingClientRect()
    const badge = tile.querySelector('.weld-badge')!.getBoundingClientRect()
    expect(title.right).toBeLessThanOrEqual(badge.left)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
  } finally {
    await page.viewport(1280, 720)
  }
})

test.each(['light', 'dark'])(
  'weld outlines stay dashed and stronger than the divider in %s',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    try {
      const app = await open()
      await expect.element(app.getByTestId('chain')).toBeInTheDocument()
      const row = app.container.querySelector('.step.weld')!
      const probe = document.createElement('div')
      probe.style.border = '1px solid var(--line)'
      row.append(probe)
      expect(getComputedStyle(row).borderTopStyle).toBe('dashed')
      expect(getComputedStyle(row).borderTopColor).not.toBe(getComputedStyle(probe).borderTopColor)
      probe.remove()
    } finally {
      delete document.documentElement.dataset.theme
    }
  },
)

test('every forge meter follows marked hits through completion', async () => {
  const app = await open()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const rows = app
    .getByTestId('chain-step')
    .elements()
    .filter((row) => row.querySelector('.chip'))
  expect(rows).toHaveLength(2)
  for (const row of rows) {
    const meter = row.querySelector('[role="meter"]')!
    expect(meter.getAttribute('aria-valuemin')).toBe('0')
    expect(meter.getAttribute('aria-valuemax')).toBe('150')
    expect(meter.getAttribute('aria-valuenow')).toBe('0')
    const at = (id: string) =>
      parseFloat((meter.querySelector(`[data-testid="${id}"]`) as HTMLElement).style.left)
    expect(at('ruler-current')).toBeCloseTo((0.5 / 151) * 100)
    let work = 0
    for (const tile of row.querySelectorAll<HTMLButtonElement>('.chip')) {
      const value = Number(tile.querySelector('.v')!.textContent!.replace('−', '-'))
      const count = Number(tile.querySelector('.x')?.textContent?.replace('×', '') ?? 1)
      for (let i = 0; i < count; i++) {
        await userEvent.click(tile)
        work += value
        expect(meter.getAttribute('aria-valuenow')).toBe(String(work))
        expect(at('ruler-current')).toBeCloseTo(((work + 0.5) / 151) * 100)
        expect(meter.getAttribute('aria-valuetext')).toBe(
          `Work ${work} of target ${row.querySelector('[data-testid="target"]')!.textContent}`,
        )
      }
    }
    expect(work).toBe(Number(row.querySelector('[data-testid="target"]')!.textContent))
    expect(meter.classList.contains('complete')).toBe(true)
    expect(at('ruler-current')).toBeCloseTo(at('ruler-target'))
  }
})

test('chip tooltips and tap-open details share the hit legend', async () => {
  const app = await open()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const card = app.getByTestId('chain').element()
  expect(card.querySelector('.legend')).toBeNull()
  const row = card.querySelector('.step:not(.weld)')!
  const button = row.querySelector<HTMLButtonElement>('.target')!
  expect(button.getAttribute('aria-expanded')).toBe('false')
  expect(button.querySelector('.chevron')?.textContent).toBe('▾')
  await userEvent.click(button)
  expect(button.getAttribute('aria-expanded')).toBe('true')
  expect(button.querySelector('.chevron')?.classList.contains('open')).toBe(true)
  const legend = row.querySelectorAll('.details .legend li')
  expect(legend.length).toBe(
    new Set([...row.querySelectorAll('.chip')].map((c) => c.getAttribute('title')!.replace(/ ×\d+$/, '')))
      .size,
  )
  for (const chip of row.querySelectorAll('.chip')) {
    expect(chip.getAttribute('title')).toBe(chip.getAttribute('aria-label'))
    const name = chip.getAttribute('title')!.split(/ [＋+−]/)[0]!
    expect([...legend].some((li) => li.textContent!.includes(name) && li.querySelector('b'))).toBe(true)
  }
  await userEvent.click(button)
  expect(button.getAttribute('aria-expanded')).toBe('false')
  expect(row.querySelector('.legend')).toBeNull()
})

test('goal variants keep dataset order, equal geometry and exclusive selection', async () => {
  const app = await open('tfc:anvil/wrought_iron_bolt_from_rod')
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const options = () => [...app.container.querySelectorAll<HTMLButtonElement>('.variants button')]
  const before = options().map((b) => b.textContent)
  const geometry = options().map((b) => [b.getBoundingClientRect().width, b.getBoundingClientRect().height])
  const selected = options().findIndex((b) => b.getAttribute('aria-pressed') === 'true')
  const next = options().findIndex((b) => b.getAttribute('aria-pressed') === 'false')
  expect(next).toBeGreaterThanOrEqual(0)
  await userEvent.click(options()[next]!)
  await expect.poll(() => options()[next]?.getAttribute('aria-pressed')).toBe('true')
  expect(options()[selected]!.getAttribute('aria-pressed')).toBe('false')
  expect(options().map((b) => b.textContent)).toEqual(before)
  expect(options().map((b) => [b.getBoundingClientRect().width, b.getBoundingClientRect().height])).toEqual(
    geometry,
  )
})

test('a weld row shows the anvil tier it needs, named for screen readers', async () => {
  const app = await open()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const row = app.container.querySelector('[data-id="tfc:welding/wrought_iron_double_plate"]')!
  const badge = row.querySelector('[data-testid="weld-anvil"]')!
  expect(badge.textContent).toBe('T2+')
  expect(badge.getAttribute('aria-label')).toBe('Needs an anvil of tier 2 or higher: Wrought Iron Anvil')
})

test.each(['tfc:anvil/wrought_iron_shield', 'tfc:welding/wrought_iron_chestplate'])(
  'the header star toggles the goal favourite for %s',
  async (goal) => {
    const app = await open(goal)
    await expect.element(app.getByTestId('chain')).toBeInTheDocument()
    const state = app.stores.appState
    const other = 'tfc:anvil/wrought_iron_plate'
    state.toggleFavourite(other)
    const add = app.getByRole('button', { name: 'Add to favourites', exact: true })
    await expect.element(add).toHaveAttribute('aria-pressed', 'false')
    await expect.element(add).toHaveTextContent('☆')
    const button = add.element()
    expect(button.closest('header')).not.toBeNull()
    expect(button.previousElementSibling?.classList.contains('quantity')).toBe(true)
    expect(button.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
    expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    await add.click()
    const remove = app.getByRole('button', { name: 'Remove from favourites', exact: true })
    await expect.element(remove).toHaveAttribute('aria-pressed', 'true')
    await expect.element(remove).toHaveTextContent('★')
    expect(state.favourites).toEqual([goal, other])
    await remove.click()
    await expect.element(add).toHaveAttribute('aria-pressed', 'false')
    expect(state.favourites).toEqual([other])
  },
)

test('goal siblings that make the same item are labelled by their input', async () => {
  // Regression: bolts from an ingot and from a rod (bars from an ingot or a double ingot) shared one name.
  const app = await open('tfc:anvil/wrought_iron_bolt_from_rod')
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const labels = [...app.container.querySelectorAll<HTMLButtonElement>('.variants button')].map((b) =>
    b.childNodes[0]?.textContent?.trim(),
  )
  expect(labels.length).toBeGreaterThan(1)
  expect(new Set(labels).size).toBe(labels.length)
  expect(labels.some((l) => /bolt/i.test(l ?? ''))).toBe(false)
})

test.each(['en', 'ru'] as const)('a plate step says machines make plates cheaper (%s)', async (locale) => {
  const app = await open('tfc:anvil/wrought_iron_plate', chainDataset(), locale)
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const hints = app.getByTestId('plate-hint').elements()
  expect(hints).toHaveLength(1)
  expect(hints[0]!.closest('[data-testid="chain-step"]')?.getAttribute('data-id')).toBe(
    'tfc:anvil/wrought_iron_plate',
  )
  expect(hints[0]!.textContent).toMatch(
    locale === 'en' ? /Rolling Mill.*1 ingot/ : /прокатный стан.*1 слитка/,
  )
})

test('the card title is the item it makes; the metal shows under it only when the title does not name it', async () => {
  const d = chainDataset()
  d.families.push({ key: 'ingot', name: { en: 'Ingot from Bloom' }, group: 'part' })
  Object.assign(
    d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_from_bloom')!,
    { family: 'ingot', group: 'part' },
  )
  const app = await open('tfc:anvil/wrought_iron_from_bloom', d)
  await expect.element(app.getByTestId('card-title')).toHaveTextContent('Wrought Iron Ingot')
  expect(app.getByTestId('chain').element().querySelector('.meta')?.textContent).toBe('T2')
  await app.unmount()

  const bloom = await open('tfc:anvil/refined_iron_bloom')
  await expect.element(bloom.getByTestId('card-title')).toHaveTextContent('Refined Iron Bloom')
  expect(bloom.getByTestId('chain').element().querySelector('.meta')?.textContent).toBe('Wrought Iron · T2')
})

test('SVG rulers fit the chain at 360 px', async () => {
  await page.viewport(360, 740)
  try {
    const app = await open()
    await expect.element(app.getByTestId('chain')).toBeInTheDocument()
    const meters = app.getByRole('meter').elements()
    expect(meters).toHaveLength(2)
    for (const meter of meters) {
      const ruler = meter.querySelector('svg')!.getBoundingClientRect()
      expect(ruler.width).toBeGreaterThan(150)
      expect(ruler.left).toBeGreaterThanOrEqual(0)
      expect(ruler.right).toBeLessThanOrEqual(360)
      for (const arrow of meter.querySelectorAll('[data-testid^="ruler-"]')) {
        const bounds = arrow.getBoundingClientRect()
        expect(bounds.left).toBeGreaterThanOrEqual(meter.getBoundingClientRect().left)
        expect(bounds.right).toBeLessThanOrEqual(meter.getBoundingClientRect().right)
      }
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
  } finally {
    await page.viewport(1280, 720)
  }
})

test('the menu switches the work bar between its looks, and the choice is remembered', async () => {
  const app = await open()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  expect(app.container.querySelector('[role="meter"]')!.getAttribute('data-look')).toBe('standard')
  await userEvent.click(page.getByRole('button', { name: 'Menu' }))
  const radios = page.getByTestId('ruler-look').getByRole('radio')
  for (const [k, look] of [
    [1, 'simple'],
    [0, 'standard'],
  ] as const) {
    await userEvent.click(radios.nth(k))
    for (const meter of app.container.querySelectorAll('[role="meter"]')) {
      expect(meter.getAttribute('data-look')).toBe(look)
      expect(meter.querySelector('[data-testid="ruler-current"]')).not.toBeNull()
      expect(meter.querySelector('[data-testid="ruler-target"]')).not.toBeNull()
    }
    expect(localStorage.getItem('mc-tfg-anvil:ruler')).toBe(look)
  }
})

test('the menu switches the hit order: every plan follows, marks start over, the choice is remembered', async () => {
  const dataset = chainDataset()
  const app = await open('tfc:anvil/wrought_iron_shield', dataset)
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  // each forging's chips as formatPlan writes a plan: "+2 +13x4 -3"
  const shown = () =>
    Object.fromEntries(
      app
        .getByTestId('chain-step')
        .elements()
        .filter((row) => row.querySelector('.chip'))
        .map((row) => [
          row.getAttribute('data-id'),
          [...row.querySelectorAll('.chip')]
            .map(
              (c) =>
                c.querySelector('.v')!.textContent!.replace('−', '-') +
                (c.querySelector('.x')?.textContent?.replace('×', 'x') ?? ''),
            )
            .join(' '),
        ]),
    )
  const expected = (order: 'runs' | 'pairs') =>
    Object.fromEntries(
      Object.keys(shown()).map((id) => {
        const recipe = dataset.recipes.find((r) => r.id === id)!
        const rules = recipe.rules.map(parseRule).filter((r) => r !== null)
        return [id, formatPlan(solve(computeTarget(12345n, id), rules, 0, [], order)!)]
      }),
    )
  expect(shown()).toEqual(expected('runs'))
  expect(expected('pairs')).not.toEqual(expected('runs')) // the switch has something to change
  const chip = app
    .getByTestId('chain')
    .element()
    .querySelector<HTMLButtonElement>('[data-testid="chain-step"] .chip')!
  await userEvent.click(chip)
  await expect
    .poll(() => app.getByTestId('chain').element().querySelectorAll('.chip.done, .dot.on').length)
    .toBeGreaterThan(0)

  await userEvent.click(page.getByRole('button', { name: 'Menu' }))
  await userEvent.click(page.getByTestId('hit-order').getByRole('radio').nth(1))
  expect(localStorage.getItem('mc-tfg-anvil:order')).toBe('pairs')
  await expect.poll(shown).toEqual(expected('pairs'))
  expect(app.getByTestId('chain').element().querySelectorAll('.chip.done, .dot.on').length).toBe(0)
})
