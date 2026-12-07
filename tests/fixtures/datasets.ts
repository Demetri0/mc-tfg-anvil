import type { Dataset } from '../../src/lib/data/schema'

/** The smallest valid dataset: one metal, one family, one family recipe and one standalone recipe. */
export function minimalDataset(): Dataset {
  return {
    schema: 1,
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
  }
}

/** The minimal dataset plus the bloom chain: raw bloom → refined bloom → wrought iron ingot → rod (×2). */
export function bloomDataset(): Dataset {
  const d = minimalDataset()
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
  return d
}
