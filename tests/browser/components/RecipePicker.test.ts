import { dataset } from '../../fixtures/dataset-builder'
import { nameIn, withAlt } from '../../../src/lib/data/schema'
import RecipePicker from '../../../src/lib/components/RecipePicker.svelte'
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { blockStorage } from '../support/block-storage'
import { favGrouped } from '../../../src/lib/prefs'
import { renderWith, type Setup } from '../support/render'
import { names, nameStarting, startingWith } from '../support/queries'
import { chainDataset, chainBuilder, minimalDataset, pickerDataset } from '../../fixtures/datasets'

async function renderPicker(opts: Setup & { metal?: string; group?: string } = {}) {
  const onselect = vi.fn()
  const { metal, group, ...setup } = opts
  const screen = await renderWith(
    RecipePicker,
    { dataset: setup.dataset ?? pickerDataset(), locale: setup.locale ?? 'en', onselect },
    {
      ...setup,
      stored: {
        ...setup.stored,
        ui: { ...setup.stored?.ui, ...(metal ? { metal } : {}), ...(group ? { group } : {}) },
      },
    },
  )
  return { screen, onselect }
}

const copperPick = 'tfc:anvil/copper_pickaxe_head'
const bronzePick = 'tfc:anvil/bronze_pickaxe_head'
const copperSword = 'tfc:anvil/copper_sword_blade'
const treeTap = 'afc:anvil/tree_tap'
const from = (input: string) => m.picker_from_group({ input })
const inputGroups = () => page.getByRole('group', { name: new RegExp(`^${from('')}`) })
const favourites = () => page.getByRole('group', { name: m.fav_title(), exact: true })
const toggle = () => page.getByRole('button', { name: m.fav_group_by_metal() })

function standaloneDataset() {
  return dataset(pickerDataset())
    .withoutGoals(treeTap)
    .recipe(treeTap, { input: 'minecraft:copper_ingot', output: 'afc:tree_tap', metal: 'copper' })
    .item('test:paper', { en: 'Paper' })
    .recipe('tfc:anvil/paper', { input: 'minecraft:copper_ingot', output: 'test:paper' })
    .build()
}

test.each(['copper', 'bronze'])(
  'the chosen metal filters the grid to recipes in that metal (%s)',
  async (metal) => {
    const d = pickerDataset()
    await renderPicker({ dataset: d, metal })
    const expected = d.families
      .filter((f) => d.recipes.some((r) => r.family === f.key && r.metal === metal))
      .map((f) => f.name.en)
    await expect.poll(() => names(inputGroups().getByRole('button'))).toEqual(expected)
  },
)

test('clicking an item selects it', async () => {
  const d = pickerDataset()
  const { screen, onselect } = await renderPicker({ dataset: d })
  await screen.getByRole('button', { name: d.families[0]!.name.en, exact: true }).click()
  await expect.poll(() => onselect.mock.calls).toEqual([['family:pickaxe_head']])
})

test('russian names show in russian with the english name on a line below, falling back to english', async () => {
  const d = pickerDataset()
  await renderPicker({ dataset: d, locale: 'ru' })
  await expect
    .poll(() => names(inputGroups().getByRole('button')))
    .toEqual(['оголовье кирки Pickaxe Head', 'Sword Blade'])
})

test('english shows no brackets', async () => {
  const d = pickerDataset()
  await renderPicker({ dataset: d, locale: 'en' })
  await expect.poll(() => names(inputGroups().getByRole('button'))).toEqual(d.families.map((f) => f.name.en))
})

test('the other group lists standalone recipes by output name', async () => {
  const d = pickerDataset()
  await renderPicker({ dataset: d, group: 'other' })
  await expect
    .poll(() => names(inputGroups().getByRole('button')))
    .toEqual([d.recipes.find((r) => r.id === treeTap)!.output.name.en])
})

test('the grid is grouped by input material, each group with its own heading', async () => {
  const family = { key: 'mace_head', name: { en: 'Mace Head' }, group: 'tool' as const }
  const input = { item: '#forge:double_ingots/copper', name: { en: 'Copper Double Ingot' } }
  const d = dataset(pickerDataset())
    .family(family.key, { en: family.name.en, group: family.group })
    .item(input.item, { en: input.name.en })
    .item('test:copper_mace_head', { en: 'Copper Mace Head' })
    .recipe('tfc:anvil/copper_mace_head', {
      input: input.item,
      output: 'test:copper_mace_head',
      family: family.key,
      metal: 'copper',
    })
    .build()
  const { screen } = await renderPicker({ dataset: d })
  const ingot = d.recipes[0]!.input.name.en
  await expect.poll(() => names(inputGroups())).toEqual([from(ingot), from(input.name.en)])
  await expect
    .poll(() => names(screen.getByRole('group', { name: from(ingot), exact: true }).getByRole('button')))
    .toEqual(d.families.slice(0, 2).map((f) => f.name.en))
  await expect
    .poll(() =>
      names(screen.getByRole('group', { name: from(input.name.en), exact: true }).getByRole('button')),
    )
    .toEqual([family.name.en])
  await expect.poll(() => names(screen.getByRole('heading', { level: 3 }))).toEqual([ingot, input.name.en])
})

// Regression: a tag and an item with the same input name made two groups.
test('inputs with the same name form one group even when one is a tag and one an item', async () => {
  const base = pickerDataset()
  const d = dataset(base)
    .withoutGoals(copperSword)
    .recipe(copperSword, {
      input: 'minecraft:copper_ingot',
      inputName: base.recipes[0]!.input.name,
      output: 'tfc:metal/sword_blade/copper',
      family: 'sword_blade',
      metal: 'copper',
    })
    .build()
  await renderPicker({ dataset: d })
  await expect.poll(() => names(inputGroups())).toEqual([from(d.recipes[0]!.input.name.en)])
})

test('with a known form the group heading is short: the form with the material icon', async () => {
  const base = pickerDataset()
  const kind = { en: 'Ingot', ru: 'слиток' }
  const b = dataset(base).withoutGoals(...base.recipes.map((r) => r.id))
  for (const r of base.recipes)
    b.recipe(r.id, {
      input: r.input.item,
      inputName: r.input.name,
      inputKind: kind,
      inputIcon: 1,
      output: r.output.item,
      family: r.family,
      metal: r.metal,
      group: r.group,
    })
  const d = b.build()
  const { screen } = await renderPicker({ dataset: d, locale: 'ru' })
  const label = 'слиток (Ingot)'
  await expect
    .element(
      screen
        .getByRole('group', { name: from(label), exact: true })
        .getByRole('heading', { name: label, exact: true }),
    )
    .toBeInTheDocument()
})

test('a metal page groups recipes by input first, then into faint Tools / Armor / Parts subgroups', async () => {
  const helmet = { key: 'helmet', name: { en: 'Helmet' }, group: 'armor' as const }
  const chestplate = { key: 'chestplate', name: { en: 'Chestplate' }, group: 'armor' as const }
  const plate = { item: '#forge:plates/bronze', name: { en: 'Bronze Plate' } }
  const d = dataset(pickerDataset())
    .family(helmet.key, { en: helmet.name.en, group: helmet.group })
    .family(chestplate.key, { en: chestplate.name.en, group: chestplate.group })
    .item('test:bronze_helmet', { en: 'Bronze Helmet' })
    .item('test:bronze_chestplate', { en: 'Bronze Chestplate' })
    .item(plate.item, { en: plate.name.en })
    .recipe('tfc:anvil/bronze_helmet', {
      input: 'tfc:metal/ingot/copper',
      inputName: { en: 'Copper Ingot', ru: 'Медный слиток' },
      output: 'test:bronze_helmet',
      family: helmet.key,
      metal: 'bronze',
      group: 'armor',
    })
    .recipe('tfc:anvil/bronze_chestplate', {
      input: plate.item,
      output: 'test:bronze_chestplate',
      family: chestplate.key,
      metal: 'bronze',
      group: 'armor',
    })
    .build()
  const { screen } = await renderPicker({ dataset: d, metal: 'bronze', group: 'tool' })
  await expect.poll(() => names(screen.getByRole('region'))).toEqual([])
  await expect
    .poll(() => names(inputGroups()))
    .toEqual([from(d.recipes[0]!.input.name.en), from(plate.name.en)])
  const ingot = screen.getByRole('group', { name: from(d.recipes[0]!.input.name.en), exact: true })
  const sheet = screen.getByRole('group', { name: from(plate.name.en), exact: true })
  await expect.poll(() => names(ingot.getByRole('group'))).toEqual([m.group_tool(), m.group_armor()])
  await expect
    .poll(() => names(ingot.getByRole('group', { name: m.group_tool(), exact: true }).getByRole('button')))
    .toEqual([d.families[0]!.name.en])
  await expect
    .poll(() => names(ingot.getByRole('group', { name: m.group_armor(), exact: true }).getByRole('button')))
    .toEqual([helmet.name.en])
  await expect.poll(() => names(sheet.getByRole('group'))).toEqual([m.group_armor()])
  await expect.poll(() => names(sheet.getByRole('button'))).toEqual([chestplate.name.en])
  await expect
    .poll(() => names(screen.getByRole('heading')))
    .toEqual([
      d.metals[1]!.name.en,
      d.recipes[0]!.input.name.en,
      `${m.group_tool()} 1`,
      `${m.group_armor()} 1`,
      plate.name.en,
      `${m.group_armor()} 1`,
    ])
})

describe('standalone recipes made from a metal', () => {
  test('show on their metal page in an Other section', async () => {
    const d = standaloneDataset()
    const { screen } = await renderPicker({ dataset: d, metal: 'copper', group: 'tool' })
    await expect
      .poll(() =>
        names(screen.getByRole('group', { name: m.group_other(), exact: true }).getByRole('button')),
      )
      .toEqual([d.recipes.find((r) => r.id === treeTap)!.output.name.en])
  })
  test('the Other page keeps only recipes without a metal', async () => {
    const d = standaloneDataset()
    await renderPicker({ dataset: d, metal: 'copper', group: 'other' })
    await expect
      .poll(() => names(inputGroups().getByRole('button')))
      .toEqual([d.recipes.at(-1)!.output.name.en])
  })
})

test('a weld uses its first input with a kind for the metal-page heading; welds without kinds share an unheaded bucket', async () => {
  const base = chainDataset()
  const chestplate = base.welds.find((w) => w.family === 'chestplate')!
  const kind = { en: 'Double Plate' }
  const d = chainBuilder(base)
    .withoutGoals(chestplate.id)
    .weld(chestplate.id, {
      inputs: [chestplate.inputs[0].item, chestplate.inputs[1].item],
      inputKinds: [undefined, kind],
      output: chestplate.output.item,
      family: 'chestplate',
      metal: 'wrought_iron',
    })
    .build()
  const { screen } = await renderPicker({ dataset: d })
  const group = screen.getByRole('group', { name: from(kind.en), exact: true })
  await expect
    .element(
      group.getByRole('button', {
        name: startingWith(
          `${m.chain_weld_step()} ${d.families.find((f) => f.key === 'chestplate')!.name.en}`,
        ),
      }),
    )
    .toBeInTheDocument()
  // An unheaded input group contains Parts, whose weld has no kind; Shield has its own input heading.
  const unheaded = screen.getByRole('group', { name: /^$/, exact: true })
  await expect.poll(() => names(unheaded)).toEqual([''])
  const double = d.families.find((f) => f.key === 'double_ingot')!.name.en
  await expect
    .element(unheaded.getByRole('button', { name: startingWith(`${m.chain_weld_step()} ${double}`) }))
    .toBeInTheDocument()
  await expect
    .element(
      unheaded.getByRole('button', {
        name: startingWith(d.recipes.find((r) => r.id.endsWith('_shield'))!.output.name.en),
      }),
    )
    .not.toBeInTheDocument()
  await expect.poll(() => names(screen.getByRole('heading', { level: 3 }))).not.toContain(double)
})

test('a recipe input without a kind keeps its input-name heading on a metal page', async () => {
  const d = minimalDataset()
  expect(d.recipes[0]!.input.kind).toBeUndefined()
  const { screen } = await renderPicker({ dataset: d })
  const label = d.recipes[0]!.input.name.en
  const group = screen.getByRole('group', { name: from(label), exact: true })
  await expect.element(group.getByRole('heading', { name: label, exact: true })).toBeInTheDocument()
  await expect
    .element(group.getByRole('button', { name: d.families[0]!.name.en, exact: true }))
    .toBeInTheDocument()
})

test.each(['en', 'ru'] as const)(
  'a weld tile is marked as a weld for screen readers (%s)',
  async (locale) => {
    const d = chainDataset()
    const { screen, onselect } = await renderPicker({ dataset: d, locale })
    const tile = screen.getByRole('group', { name: m.group_armor(), exact: true }).getByRole('button', {
      name: startingWith(
        `${m.chain_weld_step()} ${nameIn(d.families.find((f) => f.key === 'chestplate')!.name, locale)}`,
      ),
    })
    await expect
      .element(tile.getByRole('img', { name: m.chain_weld_step(), exact: true }))
      .toBeInTheDocument()
    await tile.click()
    await expect.poll(() => onselect.mock.calls).toEqual([['family:chestplate']])
  },
)

test('metal favourites come first, contain only this metal, and leave regular groups unchanged', async () => {
  const d = pickerDataset()
  const { screen } = await renderPicker({ dataset: d, stored: { favourites: [bronzePick, copperPick] } })
  const output = d.recipes[0]!.output.name.en
  await expect.poll(() => names(favourites().getByRole('button'))).toEqual([`${m.fav_marker()} ${output}`])
  await expect
    .poll(() => names(screen.getByRole('heading', { level: 3 })))
    .toEqual([m.fav_title(), d.recipes[0]!.input.name.en])
  await expect
    .poll(() => names(inputGroups().getByRole('button')))
    .toEqual([`${m.fav_marker()} ${d.families[0]!.name.en}`, d.families[1]!.name.en])
  await expect.poll(() => names(inputGroups().getByRole('group'))).toEqual([m.group_tool()])
})

test('Other favourites contain only recipes without a metal', async () => {
  const d = pickerDataset()
  await renderPicker({ dataset: d, group: 'other', stored: { favourites: [copperPick, treeTap] } })
  await expect
    .element(favourites().getByRole('heading', { name: m.fav_title(), exact: true }))
    .toBeInTheDocument()
  await expect
    .poll(() => names(favourites().getByRole('button')))
    .toEqual([`${m.fav_marker()} ${d.recipes.find((r) => r.id === treeTap)!.output.name.en}`])
})

test.each([{ ids: [] }, { ids: ['missing:recipe'] }])(
  'metal page has no favourites category for $ids',
  async ({ ids }) => {
    const d = pickerDataset()
    await renderPicker({ dataset: d, stored: { favourites: ids } })
    await expect.element(favourites()).not.toBeInTheDocument()
    await expect
      .poll(() => names(inputGroups().getByRole('button')))
      .toEqual(d.families.map((f) => f.name.en))
  },
)

test('an empty Favourites page says how to add one', async () => {
  const { screen } = await renderPicker({ group: 'fav' })
  await expect.element(screen.getByText(m.fav_empty(), { exact: true })).toBeInTheDocument()
  await expect.element(screen.getByText(m.picker_empty(), { exact: true })).not.toBeInTheDocument()
  await expect.element(toggle()).not.toBeInTheDocument()
  await expect.poll(() => names(screen.getByRole('heading', { level: 3 }))).toEqual([])
})

test('Favourites list newest first', async () => {
  const d = pickerDataset()
  const { screen } = await renderPicker({
    dataset: d,
    group: 'fav',
    stored: { favourites: [bronzePick, copperPick] },
  })
  await toggle().click()
  await expect
    .poll(() => names(favourites().getByRole('button')))
    .toEqual([d.recipes.find((r) => r.id === bronzePick)!.output.name.en, d.recipes[0]!.output.name.en])
  await expect.element(screen.getByText(m.fav_empty(), { exact: true })).not.toBeInTheDocument()
  await expect.element(screen.getByText(m.picker_empty(), { exact: true })).not.toBeInTheDocument()
  await expect.element(favourites().getByText(m.fav_marker(), { exact: true })).not.toBeInTheDocument()
})

test('ungrouped Favourites have no input headings', async () => {
  const { screen } = await renderPicker({ group: 'fav', stored: { favourites: [bronzePick, copperPick] } })
  await toggle().click()
  await expect.poll(() => names(screen.getByRole('heading', { level: 3 }))).toEqual([])
  await expect.poll(() => names(screen.getByRole('heading', { level: 4 }))).toEqual([])
  await expect.poll(() => names(favourites().getByRole('group'))).toEqual([])
  await expect.element(toggle()).toHaveAttribute('aria-pressed', 'false')
})

test('the grouping switch is pressed by default', async () => {
  const d = pickerDataset()
  const { screen } = await renderPicker({
    dataset: d,
    group: 'fav',
    stored: { favourites: [bronzePick, copperPick] },
  })
  await expect.element(toggle()).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(() => names(screen.getByRole('heading', { level: 3 })))
    .toEqual(d.metals.map((metal) => metal.name.en))
  await expect
    .poll(() => names(favourites().getByRole('button')))
    .toEqual([d.recipes[0]!.output.name.en, d.recipes.find((r) => r.id === bronzePick)!.output.name.en])
  await expect.element(favourites().getByText(m.fav_marker(), { exact: true })).not.toBeInTheDocument()
})

test('grouped favourites follow metal order, keep newest first within each, and put Other last', async () => {
  const d = pickerDataset()
  await renderPicker({
    dataset: d,
    locale: 'ru',
    group: 'fav',
    stored: { favourites: [copperSword, bronzePick, copperPick, treeTap] },
  })
  await expect
    .poll(() => names(page.getByRole('heading', { level: 3 })))
    .toEqual([...d.metals.map((metal) => withAlt(metal.name, 'ru')), m.group_other()])
  const ids = [copperSword, copperPick, bronzePick, treeTap]
  await expect
    .poll(() => names(favourites().getByRole('button')))
    .toEqual(ids.map((id) => nameStarting(nameIn(d.recipes.find((r) => r.id === id)!.output.name, 'ru'))))
})

test('grouping preference survives a new picker', async () => {
  const setup = { group: 'fav', stored: { favourites: [copperPick] } }
  const first = await renderPicker(setup)
  await toggle().click()
  await expect.element(toggle()).toHaveAttribute('aria-pressed', 'false')
  await first.screen.unmount()
  await renderPicker({ ...setup, keepStorage: true })
  await expect.element(toggle()).toHaveAttribute('aria-pressed', 'false')
})

test('blocked preference storage defaults on and allows toggling', async () => {
  await renderPicker({ group: 'fav', stored: { favourites: [copperPick] } })
  blockStorage()
  expect(favGrouped.get()).toBe(true)
  expect(() => favGrouped.set(false)).not.toThrow()
  await toggle().click()
  await expect.element(toggle()).toHaveAttribute('aria-pressed', 'false')
})

test('a favourite tile says Favourite to screen readers', async () => {
  const d = pickerDataset()
  await renderPicker({ dataset: d, stored: { favourites: [copperPick] } })
  await expect
    .element(
      inputGroups().getByRole('button', { name: `${m.fav_marker()} ${d.families[0]!.name.en}`, exact: true }),
    )
    .toBeInTheDocument()
})

test('a metal page starts with Making the metal: the bloom steps in working order, not repeated below', async () => {
  const d = chainDataset()
  const { screen } = await renderPicker({
    dataset: d,
    stored: { favourites: ['tfc:anvil/wrought_iron_plate'] },
  })
  const making = screen.getByRole('group', { name: m.picker_making(), exact: true })
  await expect
    .element(making.getByRole('heading', { name: m.picker_making(), exact: true }))
    .toBeInTheDocument()
  const outputs = ['tfc:anvil/refined_iron_bloom', 'tfc:anvil/wrought_iron_from_bloom'].map(
    (id) => d.recipes.find((r) => r.id === id)!.output.name.en,
  )
  await expect.poll(() => names(making.getByRole('button'))).toEqual(outputs)
  for (const output of outputs) {
    await expect
      .poll(() => names(screen.getByRole('button', { name: output, exact: true })), { message: output })
      .toEqual([output])
  }
  await expect
    .poll(() => names(screen.getByRole('heading', { level: 3 })))
    .toEqual([
      m.fav_title(),
      m.picker_making(),
      ...[
        'tfc:anvil/wrought_iron_unfinished_chestplate',
        'tfc:anvil/wrought_iron_plate',
        'tfc:anvil/wrought_iron_rod',
        'tfc:anvil/wrought_iron_bolt_from_rod',
      ].map((id) => d.recipes.find((r) => r.id === id)!.input.name.en),
    ])
})

test.each(['copper', 'bronze', 'other'])(
  'a metal without making steps and the Other page have no Making the metal section (%s)',
  async (metal) => {
    const d = pickerDataset()
    const { screen } = await renderPicker({ dataset: d, metal, group: metal === 'other' ? 'other' : 'tool' })
    await expect.poll(() => names(inputGroups().getByRole('button')).length).toBeGreaterThan(0)
    await expect
      .element(screen.getByRole('group', { name: m.picker_making(), exact: true }))
      .not.toBeInTheDocument()
  },
)

test('Making the metal names each step by what it makes, even a recipe of a family', async () => {
  const family = { key: 'ingot', name: { en: 'Ingot from Bloom' }, group: 'part' as const }
  const d = chainBuilder(chainDataset())
    .family(family.key, { en: family.name.en, group: family.group })
    .withoutGoals('tfc:anvil/wrought_iron_from_bloom')
    .recipe('tfc:anvil/wrought_iron_from_bloom', {
      input: 'tfc:refined_iron_bloom',
      output: 'gtceu:wrought_iron_ingot',
      family: family.key,
      metal: 'wrought_iron',
    })
    .build()
  const recipe = d.recipes.find((r) => r.id === 'tfc:anvil/wrought_iron_from_bloom')!
  const { screen } = await renderPicker({ dataset: d })
  await expect
    .element(
      screen
        .getByRole('group', { name: m.picker_making(), exact: true })
        .getByRole('button', { name: startingWith(recipe.output.name.en) }),
    )
    .toBeInTheDocument()
  await expect.element(screen.getByText(family.name.en, { exact: true })).not.toBeInTheDocument()
})
