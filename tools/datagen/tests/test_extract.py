"""Tests for the pure extraction rules of the data generator. Run: python3 -m unittest discover -s tools/datagen/tests -v"""
import json, os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import extract as X  # noqa: E402

EXPORT = os.path.join(HERE, 'fixtures', 'export')
MATERIALS = {'copper': {'c': 1}, 'bronze': {'c': 2}}
EN = {
    'item.tfc.metal.pickaxe_head.copper': 'Copper Pickaxe Head',
    'item.tfc.metal.pickaxe_head.bronze': 'Bronze Pickaxe Head',
    'item.afc.tree_tap': 'Tree Tap',
    'item.minecraft.copper_ingot': 'Copper Ingot',
    'material.gtceu.copper': 'Copper',
    'material.gtceu.bronze': 'Bronze',
}
RU = {'item.afc.tree_tap': 'Кран', 'material.gtceu.copper': 'Медь'}


def build(overrides=None):
    recipes = X.load_anvil_recipes(EXPORT)
    names = X.Names(EN, RU, MATERIALS)
    return X.build_dataset(recipes, names, MATERIALS, lambda item: 0, overrides or {}, pack_version='0.13.19',
                           generated_at='2026-12-02T00:00:00Z')


class ExtractTests(unittest.TestCase):
    def test_only_anvil_recipes_are_loaded(self):
        self.assertEqual(sorted(X.load_anvil_recipes(EXPORT)),
                         ['afc:anvil/tree_tap', 'tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_pickaxe_head'])

    def test_recipe_fields(self):
        d = build()
        r = next(r for r in d['recipes'] if r['id'] == 'afc:anvil/tree_tap')
        self.assertEqual(r['rules'], ['hit_last', 'upset_second_last', 'upset_third_last'])
        self.assertEqual(r['tier'], 1)
        self.assertEqual(r['input']['item'], 'minecraft:copper_ingot')
        self.assertEqual(r['output'], {'item': 'afc:tree_tap', 'name': {'en': 'Tree Tap', 'ru': 'Кран'}, 'count': 2, 'icon': 0})
        self.assertEqual(r['group'], 'other')
        self.assertNotIn('family', r)

    def test_metal_variants_form_one_family(self):
        d = build()
        fams = d['families']
        self.assertEqual(len(fams), 1)
        self.assertEqual(fams[0]['name']['en'], 'Pickaxe Head')
        self.assertEqual(fams[0]['group'], 'tool')
        members = {r['metal']: r for r in d['recipes'] if r.get('family') == fams[0]['key']}
        self.assertEqual(sorted(members), ['bronze', 'copper'])
        self.assertEqual(members['bronze']['tier'], 2)
        self.assertEqual(sorted(m['key'] for m in d['metals']), ['bronze', 'copper'])

    def test_tag_input_is_named_from_kind_and_metal(self):
        d = build()
        r = next(r for r in d['recipes'] if r['id'] == 'tfc:anvil/copper_pickaxe_head')
        self.assertEqual(r['input']['item'], '#forge:ingots/copper')
        self.assertEqual(r['input']['name'], {'en': 'Copper Ingot', 'ru': 'слиток, медь'})

    def test_overrides_win_over_lang(self):
        fam_key = build()['families'][0]['key']
        d = build({'ru': {f'family:{fam_key}': 'оголовье кирки', 'recipe:afc:anvil/tree_tap': 'краник для сока',
                          'metal:bronze': 'бронза'}})
        self.assertEqual(d['families'][0]['name']['ru'], 'оголовье кирки')
        self.assertEqual(next(r for r in d['recipes'] if r['id'] == 'afc:anvil/tree_tap')['output']['name']['ru'],
                         'краник для сока')
        self.assertEqual(next(m for m in d['metals'] if m['key'] == 'bronze')['name']['ru'], 'бронза')

    def test_output_is_deterministic(self):
        self.assertEqual(json.dumps(build(), sort_keys=True), json.dumps(build(), sort_keys=True))


if __name__ == '__main__':
    unittest.main()
