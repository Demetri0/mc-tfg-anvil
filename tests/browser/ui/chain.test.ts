import { page } from 'vitest/browser'
import { chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'

const open = (goal = 'tfc:anvil/wrought_iron_shield', dataset = chainDataset(), locale: 'en' | 'ru' = 'en') =>
  renderApp({ dataset, hash: `#/r/${goal}?seed=12345`, locale })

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
