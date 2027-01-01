import { sizesOf } from '../support/matchers'
import { m } from '../../../src/lib/paraglide/messages.js'
import { page } from 'vitest/browser'
import { chainBuilder, chainDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { chainCard, containing, pageRoot, touchTargets } from '../support/queries'

beforeEach(() => page.viewport(360, 740))

test.each([
  [1, 'the plate'],
  [3, 'the shield'],
])('step %i (%s): the work bar and both arrows fit at 360 px', async (i) => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
  const step = page.getByTestId('chain-step').nth(i)
  const meter = step.getByRole('meter')
  await expect.element(meter).toLieInside(pageRoot())
  // the bar keeps a readable width at 360 px: 150 work units over more than 150 px
  await expect.element(meter).toBeWiderThan(150)
  await expect.element(step.getByTestId('ruler-target')).toLieInside(meter)
  await expect.element(step.getByTestId('ruler-current')).toLieInside(meter)
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})

test('Russian chestplate at 360 px has no horizontal overflow', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:welding/wrought_iron_chestplate?seed=12345',
    locale: 'ru',
  })
  await expect.element(chainCard()).toBeVisible()
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
  await expect.poll(() => touchTargets(chainCard())).toBeTouchSized()
})

test.each(['tfc:anvil/wrought_iron_shield', 'tfc:welding/wrought_iron_chestplate'])(
  'the header favourite toggle is touch sized for %s',
  async (goal) => {
    await renderApp({ dataset: chainDataset(), hash: `#/r/${goal}?seed=12345` })
    await expect.element(page.getByRole('button', { name: m.fav_add(), exact: true })).toBeTouchSized()
  },
)

test('goal variants keep equal geometry when the selection changes', async () => {
  const dataset = chainDataset()
  // the goal variants are titled by their inputs
  const ingot = containing(dataset.items['gtceu:wrought_iron_ingot']!.name.en)
  await renderApp({ dataset, hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345' })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  await expect.element(variants).toBeVisible()
  await expect.poll(() => touchTargets(variants)).toBeTouchSized()
  let before: ReturnType<typeof sizesOf> = []
  await expect.poll(() => (before = sizesOf(variants.getByRole('button')))).toHaveLength(2)
  await variants.getByRole('button', { name: ingot }).click()
  await expect.poll(() => touchTargets(variants)).toBeTouchSized()
  // Firefox rounds the same box to 58.39999 or 58.40001 between layouts
  await expect.poll(() => variants.getByRole('button')).toHaveSameSize(before, 0.01)
  await expect.element(pageRoot()).toHaveNoHorizontalOverflow()
})

test('wrapped material buttons have separate tap areas at 360 px', async () => {
  const d = chainBuilder(chainDataset())
    .item('test:second_ingot', { en: 'Second Wrought Iron Ingot', metal: 'wrought_iron', form: 'ingot' })
    .item('test:pair', { en: 'Pair' })
    .recipe('test:second_producer', {
      input: 'tfc:refined_iron_bloom',
      output: 'test:second_ingot',
      metal: 'wrought_iron',
    })
    .weld('test:pair', {
      inputs: ['gtceu:wrought_iron_ingot', 'test:second_ingot'],
      output: 'test:pair',
      metal: 'wrought_iron',
    })
    .build()
  await renderApp({ dataset: d, hash: '#/r/test:pair?seed=12345' })
  const first = page.getByRole('button', {
    name: m.chain_open_material({ name: d.items['gtceu:wrought_iron_ingot']!.name.en }),
    exact: true,
  })
  const second = page.getByRole('button', {
    name: m.chain_open_material({ name: d.items['test:second_ingot']!.name.en }),
    exact: true,
  })
  await expect.element(first).toBeVisible()
  await expect.element(second).toBeVisible()
  await expect.element(second).not.toOverlap(first)
  await expect.element(second).toStartBelow(first, 20)
})
