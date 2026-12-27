import { page, userEvent } from 'vitest/browser'
import { parseRule } from '../../../src/lib/core/rules'
import { formatPlan, solve } from '../../../src/lib/core/solver'
import { computeTarget } from '../../../src/lib/core/target'
import { dataset } from '../../fixtures/dataset-builder'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp, countHistoryEntries } from '../support/render'

function variantDataset() {
  const base = chainDataset()
  const rod = base.recipes.find((r) => r.id.endsWith('_bolt_from_rod'))!
  return dataset({ ...base, recipes: base.recipes.filter((r) => r.id !== rod.id) })
    .recipe(rod.id, {
      input: rod.input.item,
      output: rod.output.item,
      count: rod.output.count,
      rules: rod.rules,
      tier: rod.tier,
      metal: rod.metal,
      sameOutputAs: 'tfc:anvil/wrought_iron_bolt_from_ingot',
    })
    .item('test:goal', { en: 'Goal', metal: 'wrought_iron' })
    .recipe('test:goal', { input: 'tfc:metal/bolt/wrought_iron', output: 'test:goal', metal: 'wrought_iron' })
    .build()
}

const open = (goal = 'tfc:anvil/wrought_iron_shield', dataset = chainDataset(), locale: 'en' | 'ru' = 'en') =>
  renderApp({ dataset, hash: `#/r/${goal}?seed=12345`, locale })

test('the goal sibling opens another address', async () => {
  const app = await open('tfc:anvil/wrought_iron_bolt_from_rod')
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  await app.getByRole('button', { name: /^Wrought Iron Ingot.*from Wrought Iron Ingot/ }).click()
  await expect.poll(() => location.hash).toContain('tfc:anvil/wrought_iron_bolt_from_ingot')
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

test('choosing a variant clears marks', async () => {
  const d = variantDataset()
  const app = await open('test:goal', d)
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  await app.getByTestId('chip').first().click()
  await app.getByRole('button', { name: /from Wrought Iron Rod/ }).click()
  await expect.poll(() => app.getByTestId('chain').element().querySelector('.chip.done')).toBeNull()
})

test('changing quantity clears marks', async () => {
  const app = await open()
  await app.getByTestId('chip').first().click()
  await app.getByRole('button', { name: 'Increase quantity' }).click()
  await expect.poll(() => app.getByTestId('chain').element().querySelector('.chip.done')).toBeNull()
})

test('search opens a weld goal as a full chain', async () => {
  const app = await renderApp({ dataset: chainDataset(), hash: '#/m/wrought_iron?seed=12345', locale: 'en' })
  await app.getByRole('combobox').fill('chestplate')
  await app.getByTestId('search-result').first().click()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  await expect
    .element(app.getByRole('article', { name: 'Wrought Iron chestplate', exact: true }))
    .toBeVisible()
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

test('goal variants keep equal geometry when the selection changes', async () => {
  const app = await open('tfc:anvil/wrought_iron_bolt_from_rod')
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const options = () => [...app.container.querySelectorAll<HTMLButtonElement>('.variants button')]
  const geometry = options().map((b) => [b.getBoundingClientRect().width, b.getBoundingClientRect().height])
  await app.getByRole('button', { name: /from Wrought Iron Ingot/ }).click()
  await expect
    .poll(() => options().map((b) => [b.getBoundingClientRect().width, b.getBoundingClientRect().height]))
    .toEqual(geometry)
})

test.each(['tfc:anvil/wrought_iron_shield', 'tfc:welding/wrought_iron_chestplate'])(
  'the header favourite toggle is touch sized for %s',
  async (goal) => {
    const app = await open(goal)
    const add = app.getByRole('button', { name: 'Add to favourites', exact: true })
    await expect.element(add).toBeInTheDocument()
    expect(add.element().getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
    expect(add.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
  },
)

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
        .map((row, i) => [
          ['tfc:anvil/wrought_iron_plate', 'tfc:anvil/wrought_iron_shield'][i]!,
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
