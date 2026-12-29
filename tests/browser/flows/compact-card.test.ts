import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { dataset, manyRecipes } from '../../fixtures/dataset-builder'
import { chainBuilder, chainDataset, minimalDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { containing, chainCard, chips, isMarked, names } from '../support/queries'
import { scrollToEnd } from '../support/actions'

function longChain() {
  return manyRecipes(chainBuilder(chainDataset()), 'batch', 65, {
    metal: 'wrought_iron',
    input: 'gtceu:wrought_iron_ingot',
  }).build()
}

const PICKAXE = '#/r/tfc:anvil/copper_pickaxe_head?seed=1'
const bar = () => page.getByTestId('card-compact')
const open = () =>
  renderApp({ dataset: manyRecipes(dataset(minimalDataset()), 'batch', 65).build(), hash: PICKAXE })

test('a compact tap opens the cards correction panel', async () => {
  await open()
  await expect.element(chips(chainCard()).first()).toBeVisible()
  scrollToEnd()
  await expect.element(bar()).toBeVisible()
  await chips(bar()).nth(1).click()
  await expect
    .element(page.getByRole('region', { name: containing(m.fix_title({ hit: '' }).trim()) }))
    .toBeVisible()
  await expect
    .element(
      page.getByRole('region', { name: containing(m.fix_title({ hit: '' }).trim()) }).getByRole('heading'),
    )
    .toHaveFocus()
  await expect.element(bar()).not.toBeInTheDocument()
  await expect.poll(() => chips(chainCard()).all().some(isMarked)).toBe(false)
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).nth(0))).toBe(true)
  await expect.poll(() => isMarked(chips(chainCard()).nth(1))).toBe(true)
  await expect.poll(() => isMarked(chips(chainCard()).nth(2))).toBe(false)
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
    .toEqual(
      ['Shrink +16 ×5', 'Punch +2', 'Upset +13 ×2', 'Draw −15', 'Bend +7', 'Punch +2'].map((hit) =>
        m.fix_chip_label({ hit }),
      ),
    )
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
    .toEqual(
      [
        'Shrink +16 ×6',
        'Punch +2',
        'Light Hit −3 ×3',
        'Shrink +16 ×5',
        'Upset +13 ×2',
        'Light Hit −3 ×3',
      ].map((hit) => m.fix_chip_label({ hit })),
    )
  await expect.poll(() => bar().element().textContent).not.toMatch(/Wrought|shield|plate|Need|Flux/)
  await expect.element(bar().getByRole('meter')).not.toBeInTheDocument()
  await expect.poll(() => bar().element().textContent).toContain('×2')
})

test('marks set in the card appear on the matching compact chips', async () => {
  await renderApp({ dataset: longChain(), hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
  await chips(chainCard()).nth(1).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  scrollToEnd()
  await expect.element(bar()).toBeVisible()
  await expect.poll(() => isMarked(chips(bar()).first())).toBe(true)
  await expect.poll(() => isMarked(chips(bar()).nth(2))).toBe(false)
  await expect.poll(() => chips(page.getByTestId('compact-step').last()).all().some(isMarked)).toBe(false)
  await chips(bar()).last().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).last())).toBe(true)
})

// Regression: the compact plan omitted the unknown-history mark after setting work.
test('the compact plan marks a forging with a set origin', async () => {
  await open()
  await page.getByRole('button', { name: m.work_open() }).click()
  await page.getByRole('button', { name: m.work_apply() }).click()
  scrollToEnd()
  await expect.element(bar().getByRole('img', { name: m.work_unknown_before() })).toBeVisible()
})
