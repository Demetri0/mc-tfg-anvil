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
