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
    const tiles = app.getByTestId('hit-tiles').first()
    expect((tiles.element() as HTMLElement).style.getPropertyValue('--cols')).toBe('6')
    for (const tile of tiles.getByRole('button').elements()) {
      expect(tile.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
      expect(tile.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    }
  } finally {
    await page.viewport(1280, 720)
  }
})

test('marking a tile changes no other element classes', async () => {
  const app = await open()
  await expect.element(app.getByTestId('chain')).toBeInTheDocument()
  const elements = [...app.getByTestId('chain').element().querySelectorAll('*')]
  const before = elements.map((e) => e.className)
  const tile = app.getByTestId('hit-tiles').first().getByRole('button').first()
  await tile.click()
  expect(elements.filter((e, i) => e.className !== before[i])).toEqual([tile.element()])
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
