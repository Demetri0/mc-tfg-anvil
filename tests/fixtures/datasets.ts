import type { Dataset } from '../../src/lib/data/schema'

/** The smallest valid dataset: one metal, one family, one family recipe and one standalone recipe. */
export function minimalDataset(): Dataset {
  return {
    schema: 2,
    packVersion: '0.13.19',
    generatedAt: '2026-12-02T00:00:00Z',
    icons: { atlas: 'icons.png', cell: 32, cols: 4, rows: 2 },
    steps: { hit_light: { icon: 0 } },
    anvils: {
      '1': { item: 'tfc:metal/anvil/copper', name: { en: 'Copper Anvil', ru: 'Медная наковальня' }, icon: 3 },
    },
    metals: [{ key: 'copper', name: { en: 'Copper', ru: 'медь' }, tier: 1, icon: 1 }],
    families: [{ key: 'pickaxe_head', name: { en: 'Pickaxe Head', ru: 'оголовье кирки' }, group: 'tool' }],
    recipes: [
      {
        id: 'tfc:anvil/copper_pickaxe_head',
        rules: ['punch_last', 'bend_not_last', 'draw_not_last'],
        tier: 1,
        input: { item: 'tfc:metal/ingot/copper', name: { en: 'Copper Ingot', ru: 'Медный слиток' } },
        output: {
          item: 'tfc:metal/pickaxe_head/copper',
          name: { en: 'Copper Pickaxe Head' },
          count: 1,
          icon: 2,
        },
        family: 'pickaxe_head',
        metal: 'copper',
        group: 'tool',
      },
      {
        id: 'afc:anvil/tree_tap',
        rules: ['hit_last', 'upset_second_last', 'upset_third_last'],
        tier: 1,
        input: { item: 'minecraft:copper_ingot', name: { en: 'Copper Ingot' } },
        output: { item: 'afc:tree_tap', name: { en: 'Tree Tap' }, count: 1 },
        group: 'other',
      },
    ],
    welds: [],
    items: {
      'tfc:metal/ingot/copper': { name: { en: 'Copper Ingot' }, metal: 'copper', form: 'ingot' },
      'minecraft:copper_ingot': { name: { en: 'Copper Ingot' }, metal: 'copper', form: 'ingot' },
      'tfc:metal/pickaxe_head/copper': { name: { en: 'Copper Pickaxe Head' } },
      'afc:tree_tap': { name: { en: 'Tree Tap' } },
    },
  }
}

/** The minimal dataset plus the bloom chain: raw bloom → refined bloom → wrought iron ingot → rod (×2). */
function bloomDataset(): Dataset {
  const d = minimalDataset()
  d.metals.push({ key: 'wrought_iron', name: { en: 'Wrought Iron' }, tier: 2 })
  const hits = ['hit_last', 'hit_second_last', 'hit_third_last']
  const item = (id: string, en: string, ru?: string) => ({ item: id, name: ru ? { en, ru } : { en } })
  d.recipes.push(
    {
      id: 'tfc:anvil/refined_iron_bloom',
      rules: hits,
      tier: 2,
      input: item('tfc:raw_iron_bloom', 'Raw Iron Bloom', 'Сырая крица'),
      output: { ...item('tfc:refined_iron_bloom', 'Refined Iron Bloom', 'Очищенная крица'), count: 1 },
      group: 'other',
    },
    {
      id: 'tfc:anvil/wrought_iron_from_bloom',
      rules: hits,
      tier: 2,
      input: item('tfc:refined_iron_bloom', 'Refined Iron Bloom', 'Очищенная крица'),
      output: {
        ...item('gtceu:wrought_iron_ingot', 'Wrought Iron Ingot', 'Слиток кованого железа'),
        count: 1,
      },
      group: 'other',
    },
    {
      id: 'tfc:anvil/wrought_iron_rod',
      rules: ['draw_last'],
      tier: 2,
      input: item('gtceu:wrought_iron_ingot', 'Wrought Iron Ingot', 'Слиток кованого железа'),
      output: { ...item('gtceu:wrought_iron_rod', 'Wrought Iron Rod'), count: 2 },
      group: 'other',
    },
  )
  d.items['tfc:raw_iron_bloom'] = { name: { en: 'Raw Iron Bloom' } }
  d.items['tfc:refined_iron_bloom'] = { name: { en: 'Refined Iron Bloom' } }
  d.items['gtceu:wrought_iron_ingot'] = {
    name: { en: 'Wrought Iron Ingot' },
    metal: 'wrought_iron',
    form: 'ingot',
  }
  d.items['gtceu:wrought_iron_rod'] = { name: { en: 'Wrought Iron Rod' } }
  return d
}

/** Wrought iron producers for chain tests, including weld goals and alternate bolt routes. */
export function chainDataset(): Dataset {
  const d = bloomDataset()
  d.metals = d.metals.filter((m) => m.key === 'wrought_iron')
  d.anvils = { '2': { item: 'tfc:metal/anvil/wrought_iron', name: { en: 'Wrought Iron Anvil' } } }
  d.families = []
  d.recipes = d.recipes.filter((r) => r.id.includes('bloom') || r.id === 'tfc:anvil/wrought_iron_rod')
  d.items = Object.fromEntries(
    Object.entries(d.items).filter(([id]) => !id.includes('copper') && id !== 'afc:tree_tap'),
  )
  const item = (form: string) => {
    const id = `tfc:metal/${form}/wrought_iron`
    const name = { en: `Wrought Iron ${form.replaceAll('_', ' ')}` }
    d.items[id] = { name, metal: 'wrought_iron', form }
    return { item: id, name }
  }
  const ingot = { item: 'gtceu:wrought_iron_ingot', name: { en: 'Wrought Iron Ingot' } }
  const rod = { item: 'gtceu:wrought_iron_rod', name: { en: 'Wrought Iron Rod' } }
  const doubleIngot = item('double_ingot')
  const plate = item('sheet')
  const doublePlate = item('double_sheet')
  const unfinished = item('unfinished_chestplate')
  const weld = (
    form: string,
    inputs: [typeof ingot, typeof ingot],
    output: typeof ingot,
    group: 'part' | 'armor' = 'part',
  ) => {
    d.families.push({ key: form, name: { en: form }, group })
    d.welds.push({
      id: `tfc:welding/wrought_iron_${form}`,
      inputs: [{ ...inputs[0] }, { ...inputs[1] }],
      output: { ...output, count: 1 },
      tier: 2,
      family: form,
      metal: 'wrought_iron',
      group,
    })
  }
  const forge = (
    form: string,
    input: typeof ingot,
    output: typeof ingot,
    count = 1,
    group: 'part' | 'armor' = 'part',
  ) => {
    d.recipes.push({
      id: `tfc:anvil/wrought_iron_${form}`,
      input,
      output: { ...output, count },
      rules: ['hit_last', 'hit_second_last', 'hit_third_last'],
      tier: 2,
      metal: 'wrought_iron',
      group,
    })
  }
  weld('double_ingot', [ingot, ingot], doubleIngot)
  forge('plate', doubleIngot, plate)
  weld('double_plate', [plate, plate], doublePlate)
  forge('shield', doublePlate, item('shield'), 1, 'armor')
  forge('unfinished_chestplate', doublePlate, unfinished, 1, 'armor')
  weld('chestplate', [unfinished, doublePlate], item('chestplate'), 'armor')
  const bolt = item('bolt')
  forge('bolt_from_ingot', ingot, bolt, 8)
  forge('bolt_from_rod', rod, bolt, 4)
  for (const r of d.recipes) r.metal = 'wrought_iron'
  const russian: Record<string, string> = {
    'Wrought Iron': 'Кованое железо',
    'Wrought Iron Anvil': 'Наковальня из кованого железа',
    'Raw Iron Bloom': 'Сырая железная крица',
    'Refined Iron Bloom': 'Очищенная железная крица',
    'Wrought Iron Ingot': 'Слиток кованого железа',
    'Wrought Iron Rod': 'Стержень из кованого железа',
    'Wrought Iron double ingot': 'Двойной слиток из кованого железа',
    'Wrought Iron sheet': 'Лист кованого железа',
    'Wrought Iron double sheet': 'Двойной лист кованого железа',
    'Wrought Iron unfinished chestplate': 'Незаконченный кованый нагрудник',
    'Wrought Iron chestplate': 'Кованый нагрудник',
    'Wrought Iron shield': 'Щит из кованого железа',
    'Wrought Iron bolt': 'Болт из кованого железа',
    double_ingot: 'Двойной слиток',
    double_plate: 'Двойной лист',
    chestplate: 'Нагрудник',
  }
  function localize(value: unknown): void {
    if (!value || typeof value !== 'object') return
    const object = value as Record<string, unknown>
    if (typeof object.en === 'string') {
      if (!russian[object.en]) throw new Error(`Missing Russian chain name: ${object.en}`)
      object.ru = russian[object.en]
    } else for (const child of Object.values(object)) localize(child)
  }
  localize(d)
  return d
}

/** Copper and bronze pickaxe heads and a copper sword blade: two metals, two families. */
export function pickerDataset(): Dataset {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze', ru: 'бронза' }, tier: 2 })
  d.families.push({ key: 'sword_blade', name: { en: 'Sword Blade' }, group: 'tool' })
  const base = d.recipes[0]!
  d.recipes.push(
    {
      ...base,
      id: 'tfc:anvil/bronze_pickaxe_head',
      metal: 'bronze',
      tier: 2,
      output: { ...base.output, name: { en: 'Bronze Pickaxe Head' } },
    },
    {
      ...base,
      id: 'tfc:anvil/copper_sword_blade',
      family: 'sword_blade',
      metal: 'copper',
      output: { ...base.output, name: { en: 'Copper Sword Blade' } },
    },
  )
  return d
}
