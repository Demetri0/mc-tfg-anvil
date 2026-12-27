import { dataset } from './dataset-builder'

export function minimalDataset() {
  return dataset()
    .metal('copper', { en: 'Copper', ru: 'медь', tier: 1, icon: 1 })
    .family('pickaxe_head', { en: 'Pickaxe Head', ru: 'оголовье кирки', group: 'tool' })
    .item('tfc:metal/ingot/copper', { en: 'Copper Ingot', metal: 'copper', form: 'ingot' })
    .item('minecraft:copper_ingot', { en: 'Copper Ingot', metal: 'copper', form: 'ingot' })
    .item('tfc:metal/pickaxe_head/copper', { en: 'Copper Pickaxe Head' })
    .item('afc:tree_tap', { en: 'Tree Tap' })
    .anvil('1', { en: 'Copper Anvil', ru: 'Медная наковальня', item: 'tfc:metal/anvil/copper', icon: 3 })
    .recipe('tfc:anvil/copper_pickaxe_head', {
      rules: ['punch_last', 'bend_not_last', 'draw_not_last'],
      tier: 1,
      family: 'pickaxe_head',
      metal: 'copper',
      group: 'tool',
      input: 'tfc:metal/ingot/copper',
      output: 'tfc:metal/pickaxe_head/copper',
      count: 1,
      inputName: { en: 'Copper Ingot', ru: 'Медный слиток' },
      outputIcon: 2,
    })
    .recipe('afc:anvil/tree_tap', {
      rules: ['hit_last', 'upset_second_last', 'upset_third_last'],
      tier: 1,
      group: 'other',
      input: 'minecraft:copper_ingot',
      output: 'afc:tree_tap',
      count: 1,
    })
    .build()
}

export function chainDataset() {
  return dataset()
    .metal('wrought_iron', { en: 'Wrought Iron', ru: 'Кованое железо', tier: 2 })
    .family('double_ingot', { en: 'double_ingot', ru: 'Двойной слиток', group: 'part' })
    .family('double_plate', { en: 'double_plate', ru: 'Двойной лист', group: 'part' })
    .family('chestplate', { en: 'chestplate', ru: 'Нагрудник', group: 'armor' })
    .item('tfc:raw_iron_bloom', { en: 'Raw Iron Bloom', ru: 'Сырая железная крица' })
    .item('tfc:refined_iron_bloom', { en: 'Refined Iron Bloom', ru: 'Очищенная железная крица' })
    .item('gtceu:wrought_iron_ingot', {
      en: 'Wrought Iron Ingot',
      ru: 'Слиток кованого железа',
      metal: 'wrought_iron',
      form: 'ingot',
    })
    .item('gtceu:wrought_iron_rod', { en: 'Wrought Iron Rod', ru: 'Стержень из кованого железа' })
    .item('tfc:metal/double_ingot/wrought_iron', {
      en: 'Wrought Iron double ingot',
      ru: 'Двойной слиток из кованого железа',
      metal: 'wrought_iron',
      form: 'double_ingot',
    })
    .item('tfc:metal/sheet/wrought_iron', {
      en: 'Wrought Iron sheet',
      ru: 'Лист кованого железа',
      metal: 'wrought_iron',
      form: 'sheet',
    })
    .item('tfc:metal/double_sheet/wrought_iron', {
      en: 'Wrought Iron double sheet',
      ru: 'Двойной лист кованого железа',
      metal: 'wrought_iron',
      form: 'double_sheet',
    })
    .item('tfc:metal/unfinished_chestplate/wrought_iron', {
      en: 'Wrought Iron unfinished chestplate',
      ru: 'Незаконченный кованый нагрудник',
      metal: 'wrought_iron',
      form: 'unfinished_chestplate',
    })
    .item('tfc:metal/shield/wrought_iron', {
      en: 'Wrought Iron shield',
      ru: 'Щит из кованого железа',
      metal: 'wrought_iron',
      form: 'shield',
    })
    .item('tfc:metal/chestplate/wrought_iron', {
      en: 'Wrought Iron chestplate',
      ru: 'Кованый нагрудник',
      metal: 'wrought_iron',
      form: 'chestplate',
    })
    .item('tfc:metal/bolt/wrought_iron', {
      en: 'Wrought Iron bolt',
      ru: 'Болт из кованого железа',
      metal: 'wrought_iron',
      form: 'bolt',
    })
    .anvil('2', {
      en: 'Wrought Iron Anvil',
      ru: 'Наковальня из кованого железа',
      item: 'tfc:metal/anvil/wrought_iron',
    })
    .recipe('tfc:anvil/refined_iron_bloom', {
      rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
      tier: 2,
      group: 'other',
      metal: 'wrought_iron',
      input: 'tfc:raw_iron_bloom',
      output: 'tfc:refined_iron_bloom',
      count: 1,
    })
    .recipe('tfc:anvil/wrought_iron_from_bloom', {
      rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
      tier: 2,
      group: 'other',
      metal: 'wrought_iron',
      input: 'tfc:refined_iron_bloom',
      output: 'gtceu:wrought_iron_ingot',
      count: 1,
    })
    .recipe('tfc:anvil/wrought_iron_rod', {
      rules: ['draw_last'],
      tier: 2,
      group: 'other',
      metal: 'wrought_iron',
      input: 'gtceu:wrought_iron_ingot',
      output: 'gtceu:wrought_iron_rod',
      count: 2,
    })
    .recipe('tfc:anvil/wrought_iron_plate', {
      rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
      tier: 2,
      metal: 'wrought_iron',
      group: 'part',
      input: 'tfc:metal/double_ingot/wrought_iron',
      output: 'tfc:metal/sheet/wrought_iron',
      count: 1,
    })
    .recipe('tfc:anvil/wrought_iron_shield', {
      rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
      tier: 2,
      metal: 'wrought_iron',
      group: 'armor',
      input: 'tfc:metal/double_sheet/wrought_iron',
      output: 'tfc:metal/shield/wrought_iron',
      count: 1,
    })
    .recipe('tfc:anvil/wrought_iron_unfinished_chestplate', {
      rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
      tier: 2,
      metal: 'wrought_iron',
      group: 'armor',
      input: 'tfc:metal/double_sheet/wrought_iron',
      output: 'tfc:metal/unfinished_chestplate/wrought_iron',
      count: 1,
    })
    .recipe('tfc:anvil/wrought_iron_bolt_from_ingot', {
      rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
      tier: 2,
      metal: 'wrought_iron',
      group: 'part',
      input: 'gtceu:wrought_iron_ingot',
      output: 'tfc:metal/bolt/wrought_iron',
      count: 8,
    })
    .recipe('tfc:anvil/wrought_iron_bolt_from_rod', {
      rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
      tier: 2,
      metal: 'wrought_iron',
      group: 'part',
      input: 'gtceu:wrought_iron_rod',
      output: 'tfc:metal/bolt/wrought_iron',
      count: 4,
      sameOutputAs: 'tfc:anvil/wrought_iron_bolt_from_ingot',
    })
    .weld('tfc:welding/wrought_iron_double_ingot', {
      tier: 2,
      family: 'double_ingot',
      metal: 'wrought_iron',
      group: 'part',
      inputs: ['gtceu:wrought_iron_ingot', 'gtceu:wrought_iron_ingot'],
      output: 'tfc:metal/double_ingot/wrought_iron',
    })
    .weld('tfc:welding/wrought_iron_double_plate', {
      tier: 2,
      family: 'double_plate',
      metal: 'wrought_iron',
      group: 'part',
      inputs: ['tfc:metal/sheet/wrought_iron', 'tfc:metal/sheet/wrought_iron'],
      output: 'tfc:metal/double_sheet/wrought_iron',
    })
    .weld('tfc:welding/wrought_iron_chestplate', {
      tier: 2,
      family: 'chestplate',
      metal: 'wrought_iron',
      group: 'armor',
      inputs: ['tfc:metal/unfinished_chestplate/wrought_iron', 'tfc:metal/double_sheet/wrought_iron'],
      output: 'tfc:metal/chestplate/wrought_iron',
    })
    .build()
}

const pickaxeOptions = {
  input: 'tfc:metal/ingot/copper',
  inputName: { en: 'Copper Ingot', ru: 'Медный слиток' },
  output: 'tfc:metal/pickaxe_head/copper',
  outputIcon: 2,
  rules: ['punch_last', 'bend_not_last', 'draw_not_last'],
  family: 'pickaxe_head',
  tier: 1,
}

/** Copper and bronze pickaxe heads and a copper sword blade. */
export function pickerDataset() {
  return dataset(minimalDataset())
    .metal('bronze', { en: 'Bronze', ru: 'бронза', tier: 2 })
    .family('sword_blade', { en: 'Sword Blade', group: 'tool' })
    .item('tfc:metal/pickaxe_head/bronze', { en: 'Bronze Pickaxe Head' })
    .item('tfc:metal/sword_blade/copper', { en: 'Copper Sword Blade' })
    .recipe('tfc:anvil/bronze_pickaxe_head', {
      ...pickaxeOptions,
      output: 'tfc:metal/pickaxe_head/bronze',
      metal: 'bronze',
      tier: 2,
    })
    .recipe('tfc:anvil/copper_sword_blade', {
      ...pickaxeOptions,
      output: 'tfc:metal/sword_blade/copper',
      family: 'sword_blade',
      metal: 'copper',
    })
    .build()
}

export function twoMetalsDataset() {
  return dataset(minimalDataset())
    .metal('bronze', { en: 'Bronze', ru: 'бронза', tier: 2 })
    .family('helmet', { en: 'Helmet', group: 'armor' })
    .item('tfc:metal/pickaxe_head/bronze', { en: 'Bronze Pickaxe Head' })
    .item('tfc:metal/helmet/bronze', { en: 'Bronze Helmet' })
    .recipe('tfc:anvil/bronze_pickaxe_head', {
      ...pickaxeOptions,
      output: 'tfc:metal/pickaxe_head/bronze',
      metal: 'bronze',
      tier: 2,
    })
    .recipe('tfc:anvil/bronze_helmet', {
      ...pickaxeOptions,
      output: 'tfc:metal/helmet/bronze',
      family: 'helmet',
      metal: 'bronze',
      group: 'armor',
    })
    .build()
}
export function twoMetalsWithIngotDataset() {
  return dataset(twoMetalsDataset())
    .item('tfc:metal/double_ingot/copper', {
      en: 'Copper Double Ingot',
      metal: 'copper',
      form: 'double_ingot',
    })
    .recipe('tfc:anvil/copper_ingot', {
      input: 'tfc:metal/double_ingot/copper',
      output: 'tfc:metal/ingot/copper',
      count: 2,
      metal: 'copper',
    })
    .build()
}
export function mainMetalsDataset() {
  const base = twoMetalsDataset()
  base.metals = base.metals.map((m) => (m.key === 'bronze' ? m : { ...m, main: true }))
  return dataset(base)
    .metal('tin', { en: 'Tin', tier: 2, main: true })
    .item('tfc:metal/pickaxe_head/tin', { en: 'Tin Pickaxe Head' })
    .recipe('tfc:anvil/tin_pickaxe_head', {
      ...pickaxeOptions,
      output: 'tfc:metal/pickaxe_head/tin',
      metal: 'tin',
      tier: 2,
    })
    .build()
}

/** Reopens a chain dataset for edits while preserving its sibling bolt producers. */
export function chainBuilder(base: ReturnType<typeof chainDataset>) {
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
