import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { dataset, manyRecipes } from '../../fixtures/dataset-builder'
import { chainDataset, minimalDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { chainCard, chips, isMarked, names } from '../support/queries'
import { scrollToEnd } from '../support/actions'

function chainBuilder(base: ReturnType<typeof chainDataset>) {
  const rod = base.recipes.find((r) => r.id.endsWith('_bolt_from_rod'))!
  return dataset({ ...base, recipes: base.recipes.filter((r) => r.id !== rod.id) }).recipe(rod.id, {
    input: rod.input.item,
    output: rod.output.item,
    count: rod.output.count,
    rules: rod.rules,
    tier: rod.tier,
    metal: rod.metal,
    sameOutputAs: 'tfc:anvil/wrought_iron_bolt_from_ingot',
  })
}

function longChain() {
  const b = chainBuilder(chainDataset())
  for (let i = 0; i < 65; i++) {
    const key = `batch_${i}`
    b.family(key, { en: `Batch ${i}`, group: 'tool' })
      .item(`test:${key}`, { en: `Batch ${i}` })
      .recipe(`test:${key}`, {
        input: 'gtceu:wrought_iron_ingot',
        output: `test:${key}`,
        family: key,
        metal: 'wrought_iron',
        group: 'tool',
        rules: ['hit_last'],
        tier: 1,
      })
  }
  return b.build()
}

const PICKAXE = '#/r/tfc:anvil/copper_pickaxe_head?seed=1'
const bar = () => page.getByTestId('card-compact')
const open = () =>
  renderApp({ dataset: manyRecipes(dataset(minimalDataset()), 'batch', 65).build(), hash: PICKAXE })

test('marking a chip in the compact bar marks the same chip on the card', async () => {
  await open()
  await expect.element(chips(chainCard()).first()).toBeVisible()
  scrollToEnd()
  await expect.element(bar()).toBeVisible()
  await chips(bar()).nth(1).click()
  await expect.poll(() => isMarked(chips(chainCard()).nth(0))).toBe(true)
  await expect.poll(() => isMarked(chips(chainCard()).nth(1))).toBe(true)
  await expect.poll(() => isMarked(chips(chainCard()).nth(2))).toBe(false)
  await chips(bar()).nth(0).click()
  await expect
    .poll(() =>
      chips(chainCard())
        .all()
        .some((c) => isMarked(c)),
    )
    .toBe(false)
})

test('scrolling the hit plan off screen shows a compact bar with the main info only', async () => {
  await open()
  await expect.element(chips(chainCard()).first()).toBeVisible()
  await expect.element(bar()).not.toBeInTheDocument()
  scrollToEnd()
  await expect.element(bar()).toBeVisible()
  await expect.element(page.getByTestId('compact-target')).toHaveTextContent('102')
  await expect
    .poll(() => names(chips(bar())))
    .toEqual(['Shrink +16 ×5', 'Punch +2', 'Upset +13 ×2', 'Draw −15', 'Bend +7', 'Punch +2'])
  await expect.element(bar().getByRole('meter')).not.toBeInTheDocument()
  await expect.poll(() => bar().element().textContent).not.toMatch(/Copper|Pickaxe|Need|Flux/)
  window.scrollTo(0, 0)
  await expect.element(bar()).not.toBeInTheDocument()
})

test('compact chain preserves all steps with tappable chips and no names', async () => {
  await renderApp({
    dataset: longChain(),
    hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345',
  })
  await expect.element(chips(chainCard()).first()).toBeVisible()
  scrollToEnd()
  await expect.element(bar()).toBeVisible()
  await expect.poll(() => page.getByTestId('compact-step').all().length).toBe(4)
  await expect.poll(() => names(bar().getByRole('group', { name: m.chain_weld_step() })).length).toBe(2)
  await expect
    .poll(() =>
      page
        .getByTestId('compact-target')
        .elements()
        .map((e) => e.textContent?.trim()),
    )
    .toEqual(['89', '97'])
  await expect
    .poll(() => names(chips(bar())))
    .toEqual([
      'Shrink +16 ×6',
      'Punch +2',
      'Light Hit −3 ×3',
      'Shrink +16 ×5',
      'Upset +13 ×2',
      'Light Hit −3 ×3',
    ])
  await expect.poll(() => bar().element().textContent).not.toMatch(/Wrought|shield|plate|Need|Flux/)
  await expect.element(bar().getByRole('meter')).not.toBeInTheDocument()
  await expect.poll(() => bar().element().textContent).toContain('×2')
})

test('marking a full-view chip dims the same compact chip only', async () => {
  await renderApp({ dataset: longChain(), hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
  await expect.element(chips(chainCard()).first()).toBeVisible()
  await chips(chainCard()).nth(1).click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  scrollToEnd()
  await expect.element(bar()).toBeVisible()
  await expect.poll(() => isMarked(chips(bar()).first())).toBe(true)
  await expect.poll(() => isMarked(chips(bar()).nth(2))).toBe(false)
  await expect
    .poll(() =>
      chips(page.getByTestId('compact-step').last())
        .all()
        .some((c) => isMarked(c)),
    )
    .toBe(false)
  await chips(bar()).first().click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(false)
  await chips(bar()).last().click()
  await chips(bar()).last().click()
  await chips(bar()).last().click()
  await expect.poll(() => isMarked(chips(chainCard()).last())).toBe(true)
})
