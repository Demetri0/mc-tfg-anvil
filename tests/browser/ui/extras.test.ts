import { page } from 'vitest/browser'
import { DatasetSchema } from '../../../src/lib/data/schema'
import { renderApp } from '../support/render'

const raw = await (await fetch(`${import.meta.env.BASE_URL}data/0.13.19/dataset.json`)).json()
const dataset = () => DatasetSchema.parse(raw)
const goal = 'tfc:welding/wrought_iron_doubleingot'

test('wrapped material buttons have separate tap areas at 360 px', async () => {
  await page.viewport(360, 740)
  try {
    const d = dataset()
    const weld = d.welds.find((g) => g.id === goal)!
    const producer = d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_from_bloom')!
    const item = 'test:second_ingot'
    d.items[item] = { ...d.items[producer.output.item]!, name: { en: 'Second Wrought Iron Ingot' } }
    d.recipes.push({
      ...producer,
      id: 'test:second_producer',
      output: { ...producer.output, item, name: d.items[item]!.name },
    })
    weld.inputs[1] = { ...weld.inputs[1], item, name: d.items[item]!.name }
    const app = await renderApp({ dataset: d, hash: `#/r/${goal}?seed=12345` })
    await expect.element(app.getByTestId('chain-need')).toBeInTheDocument()
    const boxes = [...app.getByTestId('chain-need').element().querySelectorAll('button')].map((b) =>
      b.getBoundingClientRect(),
    )
    expect(boxes).toHaveLength(2)
    expect(boxes[1]!.top).toBeGreaterThan(boxes[0]!.top)
    expect(boxes[1]!.top).toBeGreaterThanOrEqual(boxes[0]!.bottom)
  } finally {
    await page.viewport(1280, 720)
  }
})
