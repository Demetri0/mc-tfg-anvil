import { page, userEvent } from 'vitest/browser'
import { computeTarget } from '../../../src/lib/core/target'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../helpers'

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
  await app.getByRole('button', { name: /Wrought Iron bolt.*from Wrought Iron Ingot/ }).click()
  await expect.poll(() => location.hash).toContain('tfc:anvil/wrought_iron_bolt_from_ingot')
})

test('an unsolvable step shows no-plan while the other steps still render', async () => {
  const d = chainDataset()
  d.recipes.find((r) => r.id.endsWith('_plate'))!.rules = ['hit_last', 'draw_last']
  const app = await open(undefined, d)
  await expect.element(app.getByText('No hit order meets these rules.')).toBeInTheDocument()
  expect(app.getByTestId('chain-step').elements()).toHaveLength(4)
  expect(app.getByTestId('hit-tiles').elements()).toHaveLength(1)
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
    for (const grid of app.getByTestId('hit-tiles').elements()) {
      expect((grid as HTMLElement).style.getPropertyValue('--cols')).toBe('6')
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
  expect(card.querySelector('.meta')?.textContent).toBe('Wrought Iron · T2')
  const steps = app.getByTestId('chain-step').elements()
  for (const step of steps.filter((s) => s.querySelector('.tile'))) {
    const untouched = [
      card.querySelector('header')!,
      app.getByTestId('chain-need').element(),
      ...steps.filter((s) => s !== step),
    ]
    const before = untouched.map((e) => e.outerHTML)
    const tiles = [...step.querySelectorAll<HTMLButtonElement>('.tile')]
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
  await app.getByTestId('hit-tiles').first().getByRole('button').first().click()
  await app.getByRole('button', { name: /from Wrought Iron Rod/ }).click()
  await expect.poll(() => app.getByTestId('chain-step').elements().length).toBe(3)
  expect(location.hash).toContain('via=')
  expect(app.getByTestId('chain').element().querySelector('.tile.done')).toBeNull()
  expect(app.getByTestId('chain-step').elements()[0]!.getAttribute('data-id')).toBe(
    'tfc:anvil/wrought_iron_rod',
  )
  await app.getByRole('button', { name: /from Wrought Iron Ingot/ }).click()
  await expect.poll(() => app.stores.appState.chain.via).toEqual([])
  expect(location.hash).not.toContain('via=')
})

test('quantity editing clamps to 999 and changing quantity clears marks', async () => {
  const app = await open()
  await app.getByTestId('hit-tiles').first().getByRole('button').first().click()
  await app.getByRole('button', { name: 'Quantity', exact: true }).click()
  const input = app.getByRole('spinbutton', { name: 'Quantity' })
  await input.fill('1200')
  await userEvent.keyboard('{Enter}')
  await expect.element(app.getByRole('button', { name: 'Increase quantity' })).toBeDisabled()
  expect(app.stores.appState.chain.quantity).toBe(999)
  expect(app.getByTestId('chain').element().querySelector('.tile.done')).toBeNull()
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
  const before = history.length
  await app.getByRole('button', { name: /Wrought Iron bolt.*from Wrought Iron Ingot/ }).click()
  await expect.poll(() => location.hash).toContain('bolt_from_ingot')
  expect(app.stores.appState.chain.quantity).toBe(20)
  await expect.element(app.getByRole('button', { name: 'Quantity', exact: true })).toHaveTextContent('20')
  expect(location.hash).toContain('n=20')
  expect(history.length).toBe(before + 1)
})

test('quantity keyboard changes preserve focus and details and clear marks', async () => {
  const app = await open()
  await app.getByTestId('hit-tiles').first().getByRole('button').first().click()
  await expect.element(app.getByTestId('target').first()).toBeInTheDocument()
  const target = app.getByTestId('target').first().element().closest('button')!
  await userEvent.click(target)
  const increase = app.getByRole('button', { name: 'Increase quantity' }).element() as HTMLButtonElement
  increase.focus()
  await userEvent.keyboard('{Enter}{Enter}')
  expect(document.activeElement).toBe(increase)
  expect(app.stores.appState.chain.quantity).toBe(3)
  expect(target.getAttribute('aria-expanded')).toBe('true')
  expect(app.getByTestId('chain').element().querySelector('.tile.done')).toBeNull()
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

test('chain cost and spare messages pluralize in both languages', async () => {
  const { m } = await import('../../../src/lib/paraglide/messages.js')
  expect(m.chain_variant({ input: 'Ingot', forgings: 1, perRun: 2 }, { locale: 'en' })).toContain('1 forging')
  expect(m.chain_variant({ input: 'Ingot', forgings: 8, perRun: 2 }, { locale: 'en' })).toContain(
    '8 forgings',
  )
  for (const [count, word] of [
    [1, 'ковка'],
    [2, 'ковки'],
    [8, 'ковок'],
    [21, 'ковка'],
  ] as const) {
    expect(m.chain_variant({ input: '', forgings: count, perRun: 1 }, { locale: 'ru' })).toContain(
      `${count} ${word}`,
    )
  }
})

test('spare messages pluralize in both languages', async () => {
  const { m } = await import('../../../src/lib/paraglide/messages.js')
  expect(m.chain_spare({ count: 1, item: 'Bolt' }, { locale: 'en' })).toBe('1 spare: Bolt')
  expect(m.chain_spare({ count: 2, item: 'Bolt' }, { locale: 'en' })).toBe('2 spares: Bolt')
  for (const [count, word] of [
    [1, 'Лишняя'],
    [2, 'Лишние'],
    [5, 'Лишних'],
    [21, 'Лишняя'],
  ] as const) {
    expect(m.chain_spare({ count, item: '' }, { locale: 'ru' })).toBe(`${word}: ${count} шт. `)
  }
})
