import { computeTarget } from '../../../src/lib/core/target'
import { page, userEvent } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainBuilder, chainDataset, minimalDataset } from '../../fixtures/datasets'
import { renderApp, reopenApp, countHistoryEntries } from '../support/render'
import { onTestFinished } from 'vitest'
import { targetIn } from '../../fixtures/targets'
import targets from '../../fixtures/targets/seed_-7347267541319917241.txt?raw'
import { startingWith, containing, names, chips, chainCard } from '../support/queries'
import { anvilLabel, stepLabel } from '../../../src/lib/i18n/labels'

test('the chain card is named by the item it makes', async () => {
  const dataset = chainDataset()
  const shieldName = dataset.items['tfc:metal/shield/wrought_iron']!.name.en
  await renderApp({ dataset, hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345' })
  await expect.element(page.getByRole('article', { name: shieldName })).toBeVisible()
})

// Regression: the Russian chestplate output names lost their browser-level identity checks.
test.each([
  ['tfc:anvil/wrought_iron_unfinished_chestplate', 'tfc:metal/unfinished_chestplate/wrought_iron'],
  ['tfc:welding/wrought_iron_chestplate', 'tfc:metal/chestplate/wrought_iron'],
])('the chestplate card uses its Russian output name (%s)', async (goal, item) => {
  const dataset = chainDataset()
  const outputName = dataset.items[item]!.name.ru!
  await renderApp({ dataset, locale: 'ru', hash: `#/r/${goal}?seed=12345` })
  await expect
    .element(page.getByRole('article', { name: outputName, exact: true }), { message: goal })
    .toBeVisible()
})

test('variants are a group named Variants with one pressed', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_bolt_from_ingot?seed=12345' })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  await expect.poll(() => variants.getByRole('button', { pressed: true }).elements().length).toBe(1)
})

// Regression: a variant titled by its input repeated it below ("Слиток / из Слиток · 1 ковка · по 4")
test('a variant titled by its input names it once, then its runs', async () => {
  const dataset = chainDataset()
  const ingot = dataset.items['gtceu:wrought_iron_ingot']!.name.en
  await renderApp({ dataset, hash: '#/r/tfc:anvil/wrought_iron_bolt_from_ingot?seed=12345' })
  const pressed = page.getByRole('group', { name: m.chain_variants() }).getByRole('button', { pressed: true })
  const runs = m.chain_variant_runs({ forgings: 1, perRun: 8 })
  // the title and the line under it, whitespace aside: the input once, then the runs
  const bare = (s: string | null | undefined) => s?.replace(/\s+/g, '')
  await expect.poll(() => bare(pressed.element().textContent)).toBe(bare(ingot + runs))
})

const SEED = '-7347267541319917241'
const SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'
const step = (i: number) => page.getByTestId('chain-step').nth(i)
const pickaxe = `#/r/tfc:anvil/copper_pickaxe_head?seed=${SEED}`
const targetButton = (target: number) =>
  page.getByRole('button', { name: m.chain_target_details({ target }) })

test.each([
  [1, 'Wrought Iron sheet', 89],
  [3, 'Wrought Iron shield', 97],
])('step %i, %s, shows the game target %i', async (i, name, target) => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.element(step(i).getByText(name, { exact: true })).toBeVisible()
  await expect
    .element(step(i).getByRole('button', { name: m.chain_target_details({ target }) }))
    .toBeVisible()
})

test.each([
  [0, 'Wrought Iron double ingot'],
  [2, 'Wrought Iron double sheet'],
])('step %i, %s, is a weld without a target', async (i, name) => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.element(step(i).getByText(name, { exact: true })).toBeVisible()
  await expect.element(step(i).getByRole('group', { name: m.chain_weld_step() })).toBeVisible()
  await expect.element(step(i).getByRole('button', { name: startingWith('Target') })).not.toBeInTheDocument()
})

test.each([
  [
    'a single forging',
    minimalDataset,
    '#/r/tfc:anvil/copper_pickaxe_head?seed=-7347267541319917241',
    66,
    '+16x2 +13x2 +7x3 -15 +2',
  ],
  ['the first forging of a chain', chainDataset, SHIELD, 89, '+16x6 +2 -3x3'],
] as const)('copying %s gives the hits the card shows', async (_what, data, hash, target, copied) => {
  const writeText = vi.fn(async (_: string) => {})
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  await renderApp({ dataset: data(), hash })
  await page.getByRole('button', { name: m.chain_target_details({ target }) }).click()
  await page.getByRole('button', { name: m.copy_hits() }).click()
  await expect.poll(() => writeText.mock.calls).toEqual([[copied]])
})

test('the copy button says Copied, then offers to copy again', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(async () => {}) },
  })
  await renderApp({ dataset: minimalDataset(), hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1' })
  await page.getByRole('button', { name: m.chain_target_details({ target: 102 }) }).click()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  await page.getByRole('button', { name: m.copy_hits() }).click()
  await expect.element(page.getByRole('button', { name: m.copied() })).toBeVisible()
  vi.advanceTimersByTime(1200)
  await expect.element(page.getByRole('button', { name: m.copy_hits() })).toBeVisible()
})

test('a material opens the chain that makes it, for the count shown', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:welding/wrought_iron_double_ingot?seed=12345&n=3',
  })
  const material = page.getByRole('button', { name: m.chain_open_material({ name: 'Wrought Iron Ingot' }) })
  await expect.element(material).toHaveTextContent('6 Wrought Iron Ingot')
  const entries = countHistoryEntries()
  await material.click()
  await expect.poll(() => location.hash).toBe('#/r/tfc:anvil/wrought_iron_from_bloom?seed=12345&n=6')
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('6')
  expect(entries()).toBe(1)
  history.back()
  await expect.element(material).toBeVisible()
})

test('a material count above the address limit opens at 999 and stays on Favourites', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: '#/r/tfc:welding/wrought_iron_double_ingot?seed=12345&n=600&at=fav',
  })
  const material = page.getByRole('button', { name: m.chain_open_material({ name: 'Wrought Iron Ingot' }) })
  await expect.element(material).toHaveTextContent('1200 Wrought Iron Ingot')
  await material.click()
  await expect.poll(() => location.hash).toBe('#/r/tfc:anvil/wrought_iron_from_bloom?seed=12345&at=fav&n=999')
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('999')
})

test('the card says how many of each step are left over', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345' })
  await expect
    .element(page.getByText(m.chain_spare({ count: 1, item: 'Wrought Iron Rod' }), { exact: true }))
    .toBeVisible()
  await expect
    .element(page.getByText(m.chain_spare({ count: 3, item: 'Wrought Iron bolt' }), { exact: true }))
    .toBeVisible()
})

test('the target matches the game for the chosen recipe and seed', async () => {
  await renderApp({ hash: pickaxe })
  await expect.element(targetButton(targetIn(targets, 'tfc:anvil/copper_pickaxe_head'))).toBeVisible()
})

test('a custom recipe whose rules cannot be met says so instead of crashing', async () => {
  await renderApp({ hash: pickaxe })
  await page.getByText(m.custom_title(), { exact: true }).click()
  await page.getByLabelText(m.custom_id_label()).fill('tfc:anvil/test')
  await page.getByLabelText(m.custom_rule_type({ n: 1 })).selectOptions('hit')
  await page.getByLabelText(m.custom_rule_order({ n: 1 })).selectOptions('last')
  await page.getByLabelText(m.custom_rule_type({ n: 2 })).selectOptions('draw')
  await page.getByLabelText(m.custom_rule_order({ n: 2 })).selectOptions('last')
  await page.getByRole('button', { name: m.custom_calc() }).click()
  await expect.element(page.getByText(m.no_plan(), { exact: true })).toBeVisible()
})

// Regression: a known id typed as a custom recipe turned into the bundled one on reload.
test('the custom form refuses a recipe the list has and opens it instead', async () => {
  const dataset = minimalDataset()
  const known = dataset.recipes.find((r) => r.id === 'tfc:anvil/copper_pickaxe_head')!
  const previous = dataset.recipes.find((r) => r.id === 'afc:anvil/tree_tap')!
  await renderApp({ dataset, hash: `#/r/${previous.id}?seed=${SEED}` })
  await page.getByText(m.custom_title(), { exact: true }).click()
  await page.getByLabelText(m.custom_id_label()).fill(known.id)
  await page.getByRole('button', { name: m.custom_calc() }).click()
  await expect.element(page.getByRole('article', { name: previous.output.name.en })).toBeVisible()
  await expect.element(page.getByText(m.custom_id_known(), { exact: true })).toBeVisible()
  await page.getByRole('button', { name: m.custom_open_known() }).click()
  await expect.element(page.getByRole('article', { name: known.output.name.en })).toBeVisible()
  await expect.poll(() => location.hash).toBe(`#/r/${known.id}?seed=${SEED}`)
})

test('a malformed custom recipe id is refused', async () => {
  await renderApp({ hash: pickaxe })
  await page.getByText(m.custom_title(), { exact: true }).click()
  await page.getByLabelText(m.custom_id_label()).fill('not an id')
  await page.getByRole('button', { name: m.custom_calc() }).click()
  await expect.element(page.getByText(m.custom_id_invalid(), { exact: true })).toBeVisible()
})

test("switching the seed shows that seed's target", async () => {
  await renderApp({
    hash: pickaxe,
    seeds: [
      { input: SEED, name: 'Base' },
      { input: '12345', name: 'Mine' },
    ],
  })
  await page.getByRole('button', { name: m.nav_menu(), exact: true }).click()
  await page.getByRole('button', { name: m.seed_use_named({ name: 'Mine' }) }).click()
  await page.getByRole('button', { name: m.close(), exact: true }).click()
  await expect.element(targetButton(91)).toBeVisible()
})

test('the recipe id is shown but has no copy button', async () => {
  await renderApp({ hash: pickaxe })
  await targetButton(66).click()
  await expect.element(page.getByText('tfc:anvil/copper_pickaxe_head', { exact: true })).toBeVisible()
  // Exclude the target toggle, recovery entry and hit-plan buttons; every remaining step button belongs to the open details.
  const step = page.getByTestId('chain-step')
  await expect
    .poll(() =>
      names(step.getByRole('button')).filter(
        (name) =>
          name !== m.chain_target_details({ target: 66 }) &&
          name !== m.work_open() &&
          !names(chips(step)).includes(name),
      ),
    )
    .toEqual([m.copy_hits()])
})

test('target details name the input, anvil and recipe id in Russian', async () => {
  const d = minimalDataset()
  await renderApp({ dataset: d, hash: pickaxe, locale: 'ru' })
  await targetButton(66).click()
  await expect
    .element(chainCard().getByText(`${m.card_from()} ${d.recipes[0]!.input.name.ru!}`, { exact: true }))
    .toBeVisible()
  await expect.element(page.getByRole('img', { name: anvilLabel(1, d.anvils!['1']!.name.ru) })).toBeVisible()
  await expect.element(page.getByText('tfc:anvil/copper_pickaxe_head', { exact: true })).toBeVisible()
})

test('Enter closes the target details', async () => {
  await renderApp({ hash: pickaxe })
  await targetButton(66).click()
  await expect.element(targetButton(66)).toHaveAttribute('aria-expanded', 'true')
  await userEvent.keyboard('{Enter}')
  await expect.element(targetButton(66)).toHaveAttribute('aria-expanded', 'false')
  await expect
    .element(page.getByText('tfc:anvil/copper_pickaxe_head', { exact: true }))
    .not.toBeInTheDocument()
})

test('three shields need six plate runs and twelve ingots', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await page.getByRole('button', { name: m.chain_quantity_more() }).click()
  await page.getByRole('button', { name: m.chain_quantity_more() }).click()
  await expect.poll(() => step(1).getByText('×6', { exact: true }).elements().length).toBe(2)
  await expect
    .element(page.getByRole('button', { name: m.chain_open_material({ name: 'Wrought Iron Ingot' }) }))
    .toHaveTextContent('12 Wrought Iron Ingot')
  await expect.poll(() => location.hash).toContain('n=3')
})

test('a bolt from rods offers no rod variant', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345' })
  await expect.element(step(0).getByText('Wrought Iron Rod', { exact: true })).toBeVisible()
  await expect.element(step(0).getByRole('group', { name: m.chain_variants() })).not.toBeInTheDocument()
})

test('an unsolvable step shows no-plan while the other steps still render', async () => {
  const base = chainDataset()
  const plate = base.recipes.find((r) => r.id.endsWith('_plate'))!
  const d = chainBuilder({ ...base, recipes: base.recipes.filter((r) => r.id !== plate.id) })
    .recipe(plate.id, {
      input: plate.input.item,
      output: plate.output.item,
      rules: ['hit_last', 'draw_last'],
      tier: plate.tier,
      family: plate.family,
      metal: plate.metal,
    })
    .build()
  await renderApp({ dataset: d, hash: SHIELD })
  await expect.element(step(1).getByText(m.no_plan(), { exact: true })).toBeVisible()
  await expect.poll(() => page.getByTestId('chain-step').elements().length).toBe(4)
  await expect.poll(() => page.getByRole('group', { name: m.chain_hit_plan() }).elements().length).toBe(1)
})

function variantDataset() {
  return chainBuilder(chainDataset())
    .item('test:goal', { en: 'Goal', metal: 'wrought_iron' })
    .recipe('test:goal', { input: 'tfc:metal/bolt/wrought_iron', output: 'test:goal', metal: 'wrought_iron' })
    .build()
}

test('choosing a variant rebuilds the earlier steps', async () => {
  await renderApp({ dataset: variantDataset(), hash: '#/r/test:goal?seed=12345' })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  let before: string[] = []
  await expect
    .poll(() => {
      before = names(variants.getByRole('button'))
      return before.length
    })
    .toBe(2)
  await variants.getByRole('button', { name: /from Wrought Iron Rod/ }).click()
  await expect.poll(() => page.getByTestId('chain-step').elements().length).toBe(3)
  await expect.element(step(0).getByText('Wrought Iron Rod', { exact: true })).toBeVisible()
  await expect.poll(() => names(variants.getByRole('button'))).toEqual(before)
  await expect
    .element(variants.getByRole('button', { name: /from Wrought Iron Rod/ }))
    .toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => location.hash).toContain('via=')
  await variants.getByRole('button', { name: /from Wrought Iron Ingot/ }).click()
  await expect.poll(() => location.hash).not.toContain('via=')
})

test('a quantity above 999 becomes 999', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await page.getByRole('button', { name: startingWith(m.chain_quantity()) }).click()
  await page.getByRole('spinbutton', { name: m.chain_quantity() }).fill('1200')
  await userEvent.keyboard('{Enter}')
  await expect.element(page.getByRole('button', { name: m.chain_quantity_more() })).toBeDisabled()
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('999')
})

test('quantity keyboard changes keep focus and open details', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await targetButton(89).click()
  const increase = page.getByRole('button', { name: m.chain_quantity_more() })
  await increase.click()
  await userEvent.keyboard('{Enter}')
  await expect.element(increase).toHaveFocus()
  await expect
    .element(page.getByRole('button', { name: startingWith(m.chain_quantity()) }))
    .toHaveTextContent('3')
  await expect.element(targetButton(89)).toHaveAttribute('aria-expanded', 'true')
})

test('custom recipes omit the empty materials line', async () => {
  await renderApp({ hash: '#/r/test:custom?seed=12345&rules=hit_last' })
  await expect.element(chainCard()).toBeVisible()
  await expect.element(chainCard().getByText(m.chain_need(), { exact: true })).not.toBeInTheDocument()
})

test("a chip's name is the same hit the details legend lists", async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await expect.element(targetButton(89)).toHaveAttribute('aria-expanded', 'false')
  await targetButton(89).click()
  await expect.element(targetButton(89)).toHaveAttribute('aria-expanded', 'true')
  for (const [i, name, value, label] of [
    [0, 'Shrink +16 ×6', '+16', stepLabel.shrink],
    [1, 'Punch +2', '+2', stepLabel.punch],
    [2, 'Light Hit −3 ×3', '−3', stepLabel.hit_light],
  ] as const) {
    const chip = chips(step(1)).nth(i)
    await expect.element(chip, { message: name }).toHaveAttribute('title', m.fix_chip_label({ hit: name }))
    await expect.element(chip, { message: name }).toHaveAccessibleName(m.fix_chip_label({ hit: name }))
    await expect
      .element(
        step(1)
          .getByRole('listitem')
          .filter({ hasText: `${value} ${label()}` }),
        { message: name },
      )
      .toBeVisible()
  }
  await targetButton(89).click()
  await expect.element(targetButton(89)).toHaveAttribute('aria-expanded', 'false')
  await expect
    .element(step(1).getByRole('listitem').filter({ hasText: stepLabel.shrink() }))
    .not.toBeInTheDocument()
})

test("goal variants keep the data's order and exactly one is pressed", async () => {
  const dataset = chainDataset()
  // the goal variants are titled by their inputs
  const ingot = containing(dataset.items['gtceu:wrought_iron_ingot']!.name.en)
  await renderApp({ dataset, hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345' })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  let before: string[] = []
  await expect
    .poll(() => {
      before = names(variants.getByRole('button'))
      return before.length
    })
    .toBe(2)
  await expect.poll(() => variants.getByRole('button', { pressed: true }).elements().length).toBe(1)
  await variants.getByRole('button', { name: ingot }).click()
  await expect.poll(() => names(variants.getByRole('button'))).toEqual(before)
  await expect.poll(() => variants.getByRole('button', { pressed: true }).elements().length).toBe(1)
  await expect.element(variants.getByRole('button', { name: ingot })).toHaveAttribute('aria-pressed', 'true')
})

test('a weld row shows the anvil tier it needs, named for screen readers', async () => {
  const d = chainDataset()
  await renderApp({ dataset: d, hash: SHIELD })
  await expect
    .element(step(2).getByRole('img', { name: anvilLabel(2, d.anvils!['2']!.name.en) }))
    .toBeVisible()
})

test.each(['tfc:anvil/wrought_iron_shield', 'tfc:welding/wrought_iron_chestplate'])(
  'the star adds and removes the goal from favourites (%s)',
  async (goal) => {
    const hash = `#/r/${goal}?seed=12345`
    await renderApp({ dataset: chainDataset(), hash })
    await page.getByRole('button', { name: m.fav_add() }).click()
    await expect
      .element(page.getByRole('button', { name: m.fav_remove() }))
      .toHaveAttribute('aria-pressed', 'true')
    await reopenApp({ dataset: chainDataset(), hash })
    await expect
      .element(page.getByRole('button', { name: m.fav_remove() }))
      .toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: m.fav_remove() }).click()
    await expect
      .element(page.getByRole('button', { name: m.fav_add() }))
      .toHaveAttribute('aria-pressed', 'false')
  },
)

test('goal siblings that make the same item are labelled by their input', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_bolt_from_rod?seed=12345' })
  const variants = page.getByRole('group', { name: m.chain_variants() })
  await expect
    .element(variants.getByRole('button', { name: startingWith('Wrought Iron Ingot') }))
    .toBeVisible()
  await expect.element(variants.getByRole('button', { name: startingWith('Wrought Iron Rod') })).toBeVisible()
})

// The hint names GregTech machines by the owner's decision (AGENTS.md rule 2): the wording itself is the contract.
test.each([
  ['en', /Rolling\sMill.*LV\sBender.*1\singot.*Steam\sForge\sHammer.*2\splates\sfrom\s3\singots/],
  [
    'ru',
    /прокатный\sстан.*гибочный\sстанок\sLV.*1\sслитка.*паровой\sковочный\sмолот.*2\sпластины\sиз\s3\sслитков/,
  ],
] as const)(
  'the plate hint names the machines that make a plate from fewer ingots (%s)',
  async (locale, wording) => {
    await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/wrought_iron_plate?seed=12345', locale })
    const hint = step(1).getByText(m.chain_plate_hint(), { exact: true })
    await expect.poll(() => hint.element().textContent).toMatch(wording)
  },
)

test('the card is titled by the item it makes', async () => {
  const base = chainDataset()
  const ingot = base.recipes.find((r) => r.id.endsWith('from_bloom'))!
  const d = chainBuilder({ ...base, recipes: base.recipes.filter((r) => r.id !== ingot.id) })
    .family('ingot', { en: 'Ingot from Bloom', group: 'part' })
    .recipe(ingot.id, {
      input: ingot.input.item,
      output: ingot.output.item,
      rules: ingot.rules,
      tier: ingot.tier,
      family: 'ingot',
      metal: ingot.metal,
      group: 'part',
    })
    .build()
  await renderApp({ dataset: d, hash: '#/r/tfc:anvil/wrought_iron_from_bloom?seed=12345' })
  await expect
    .element(
      page.getByRole('article', { name: d.recipes.find((r) => r.id.endsWith('from_bloom'))!.output.name.en }),
    )
    .toBeVisible()
  await expect.element(chainCard().getByText('T2', { exact: true })).toBeVisible()
})

test('the metal shows under the title only when the title does not name it', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/tfc:anvil/refined_iron_bloom?seed=12345' })
  const title = chainDataset().items['tfc:refined_iron_bloom']!.name.en
  await expect.element(page.getByRole('article', { name: title })).toBeVisible()
  await expect.element(chainCard().getByText('Wrought Iron · T2', { exact: true })).toBeVisible()
})

test('custom recipe card has no favourite toggle', async () => {
  await renderApp({ dataset: chainDataset(), hash: '#/r/test:custom?seed=12345&rules=hit_last' })
  await expect.element(chainCard()).toBeVisible()
  await expect.element(page.getByRole('button', { name: m.fav_add(), exact: true })).not.toBeInTheDocument()
})

// Regression: step details hid the number of items consumed by a counted input.
test('a counted input shows its count in the step', async () => {
  const d = chainBuilder(chainDataset())
    .item('test:counted', { en: 'Counted' })
    .recipe('test:counted', {
      input: 'gtceu:wrought_iron_ingot',
      inputCount: 2,
      output: 'test:counted',
      metal: 'wrought_iron',
    })
    .build()
  const inputName = d.items['gtceu:wrought_iron_ingot']!.name.en
  await renderApp({ dataset: d, hash: '#/r/test:counted?seed=12345' })
  const goalStep = page.getByTestId('chain-step').last()
  await goalStep
    .getByRole('button', { name: m.chain_target_details({ target: computeTarget(12345n, 'test:counted') }) })
    .click()
  const input = goalStep.getByText(`${m.card_from()} ${inputName}`, { exact: false })
  await expect.element(input).toHaveTextContent(`${m.card_from()} ${inputName} ×2`)
})
