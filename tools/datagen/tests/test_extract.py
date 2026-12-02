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
RU = {'item.afc.tree_tap': 'Кран', 'material.gtceu.copper': 'Медь', 'material.gtceu.bronze': 'Бронза'}


def build(overrides=None, ru=None):
    recipes = X.load_anvil_recipes(EXPORT)
    names = X.Names(EN, ru if ru is not None else RU, MATERIALS)
    return X.build_dataset(recipes, names, MATERIALS, lambda item: 0, overrides or {}, pack_version='0.13.19',
                           generated_at='2026-12-02T00:00:00Z', tags=X.load_item_tags(EXPORT))


class ExtractTests(unittest.TestCase):
    def test_only_anvil_recipes_are_loaded(self):
        self.assertEqual(sorted(X.load_anvil_recipes(EXPORT)),
                         ['afc:anvil/tree_tap', 'tfc:anvil/bronze_pickaxe_head', 'tfc:anvil/copper_pickaxe_head'])

    def test_standalone_recipe_gets_the_metal_of_its_input(self):
        # "Other" recipes made from a metal belong on that metal's page (tree tap from a copper ingot).
        d = build()
        tap = next(r for r in d['recipes'] if r['id'] == 'afc:anvil/tree_tap')
        self.assertEqual(tap['metal'], 'copper')
        self.assertEqual(tap['group'], 'other')
        self.assertNotIn('family', tap)

    def test_bloom_recipes_go_to_iron(self):
        # The bloom is iron in TFC: refining it and drawing wrought iron from it belong on the Iron page.
        recipes = {
            'tfc:anvil/refined_iron_bloom': {'type': 'tfc:anvil', 'input': {'item': 'tfc:raw_iron_bloom'},
                                             'result': {'item': 'tfc:refined_iron_bloom'}, 'tier': 2, 'rules': []},
            'tfc:anvil/wrought_iron_from_bloom': {'type': 'tfc:anvil', 'input': {'item': 'tfc:refined_iron_bloom'},
                                                  'result': {'item': 'tfc:metal/ingot/wrought_iron'}, 'tier': 2,
                                                  'rules': []},
        }
        d = X.build_dataset(recipes, X.Names(EN, RU, MATERIALS), MATERIALS, lambda item: None, {}, '0.13.19', 'x')
        self.assertEqual([r.get('metal') for r in d['recipes']], ['iron', 'iron'])
        self.assertIn('iron', [m['key'] for m in d['metals']])

    def test_a_standalone_recipe_does_not_lower_a_metal_tier(self):
        # Regression: the tier-2 cannon barrel made wrought iron (tier 3) show as T2 and moved it in the list.
        d = build()
        tap = next(r for r in d['recipes'] if r['id'] == 'afc:anvil/tree_tap')
        self.assertEqual(tap['metal'], 'copper')
        recipes = X.load_anvil_recipes(EXPORT)
        recipes['afc:anvil/cheap_copper_thing'] = {**recipes['afc:anvil/tree_tap'], 'tier': 0}
        d = X.build_dataset(recipes, X.Names(EN, RU, MATERIALS), MATERIALS, lambda item: None, {}, '0.13.19', 'x',
                            tags=X.load_item_tags(EXPORT))
        self.assertEqual(next(m for m in d['metals'] if m['key'] == 'copper')['tier'], 1)

    def test_iron_comes_right_before_wrought_iron(self):
        mats = {**MATERIALS, 'wrought_iron': {'c': 4}, 'steel': {'c': 5}}
        mk = lambda rid, item, tier: (rid, {'type': 'tfc:anvil', 'input': {'item': item}, 'result': {'item': 'x:y'},
                                            'tier': tier, 'rules': []})
        recipes = dict([
            mk('tfc:anvil/wrought_iron_a', 'tfc:metal/ingot/wrought_iron', 3),
            mk('tfc:anvil/steel_a', 'tfc:metal/ingot/steel', 3),
            mk('tfc:anvil/steel_b', 'tfc:metal/ingot/steel', 3),
            mk('tfc:anvil/bloom', 'tfc:raw_iron_bloom', 4),
        ])
        d = X.build_dataset(recipes, X.Names(EN, RU, mats), mats, lambda item: None, {}, '0.13.19', 'x')
        keys = [m['key'] for m in d['metals']]
        self.assertEqual(keys.index('iron') + 1, keys.index('wrought_iron'), keys)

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

    def test_tag_input_is_named_after_the_item_the_game_shows(self):
        # Regression: a tag input got a made-up name ("Медь (Слиток)") while the game shows "Медный слиток".
        d = build(ru={**RU, 'item.minecraft.copper_ingot': 'Медный слиток'})
        r = next(r for r in d['recipes'] if r['id'] == 'tfc:anvil/copper_pickaxe_head')
        self.assertEqual(r['input']['item'], '#forge:ingots/copper')
        self.assertEqual(r['input']['name'], {'en': 'Copper Ingot', 'ru': 'Медный слиток'})

    def test_inputs_carry_their_form_and_icon(self):
        # For short group headings in the browser: "Ingot" with the material's icon, not "Copper Ingot".
        d = build()
        r = next(r for r in d['recipes'] if r['id'] == 'tfc:anvil/copper_pickaxe_head')
        self.assertEqual(r['input']['kind'], {'en': 'Ingot', 'ru': 'Слиток'})
        self.assertEqual(r['input']['icon'], 0)
        tap = next(r for r in d['recipes'] if r['id'] == 'afc:anvil/tree_tap')
        self.assertEqual(tap['input']['kind'], {'en': 'Ingot', 'ru': 'Слиток'})  # minecraft:copper_ingot

    def test_tag_input_without_a_named_item_falls_back_to_kind_and_metal(self):
        d = build()
        r = next(r for r in d['recipes'] if r['id'] == 'tfc:anvil/bronze_pickaxe_head')
        self.assertEqual(r['input']['item'], '#forge:ingots/bronze')
        self.assertEqual(r['input']['name'], {'en': 'Bronze Ingot', 'ru': 'Бронза (Слиток)'})

    def test_overrides_win_over_lang(self):
        fam_key = build()['families'][0]['key']
        d = build({'ru': {f'family:{fam_key}': 'оголовье кирки', 'recipe:afc:anvil/tree_tap': 'краник для сока',
                          'metal:bronze': 'бронза'}})
        self.assertEqual(d['families'][0]['name']['ru'], 'Оголовье кирки')
        self.assertEqual(next(r for r in d['recipes'] if r['id'] == 'afc:anvil/tree_tap')['output']['name']['ru'],
                         'Краник для сока')
        self.assertEqual(next(m for m in d['metals'] if m['key'] == 'bronze')['name']['ru'], 'Бронза')

    def test_russian_names_start_with_a_capital(self):
        # Regression: names copied from the legacy page were all lowercase ("медь", "топор").
        d = build({'ru': {'metal:copper': 'медь'}})
        for m in d['metals']:
            if 'ru' in m['name']:
                self.assertTrue(m['name']['ru'][0].isupper(), m['name'])
        for r in d['recipes']:
            for n in (r['output']['name'], r['input']['name']):
                if 'ru' in n:
                    self.assertTrue(n['ru'][0].isupper(), n)

    def test_material_item_without_russian_lang_uses_the_prefix_and_metal_override(self):
        # Regression: boron carbide items had no Russian name at all.
        names = X.Names(EN, {**RU, 'tagprefix.ingot': '%s (Слиток)'}, {**MATERIALS, 'boron_carbide': {'c': 3}})
        recipes = {'tfc:anvil/boron_carbide_ingot_x': {'type': 'tfc:anvil', 'input': {'item': 'tfg:boron_carbide_ingot'},
                                                       'result': {'item': 'afc:tree_tap'}, 'tier': 8, 'rules': []}}
        d = X.build_dataset(recipes, names, MATERIALS, lambda item: None, {'ru': {'metal:boron_carbide': 'карбид бора'}},
                            '0.13.19', 'x', gt_parse=lambda item: ('boron_carbide', 'ingot') if 'boron' in item else None)
        self.assertEqual(d['recipes'][0]['input']['name']['ru'], 'Карбид бора (Слиток)')

    def test_anvils_by_tier_have_a_name_and_icon(self):
        names = X.Names({**EN, 'block.tfc.metal.anvil.copper': 'Copper Anvil'}, {**RU, 'block.tfc.metal.anvil.copper': 'Медная наковальня'},
                        MATERIALS)
        anvils = X.anvils_by_tier(names, lambda item: 5, {1: 'tfc:metal/anvil/copper'})
        self.assertEqual(anvils, {'1': {'item': 'tfc:metal/anvil/copper', 'name': {'en': 'Copper Anvil', 'ru': 'Медная наковальня'},
                                        'icon': 5}})

    def test_vanilla_lang_is_read_from_the_launcher_assets(self):
        import tempfile, hashlib
        with tempfile.TemporaryDirectory() as root:
            body = json.dumps({'item.minecraft.copper_ingot': 'Медный слиток'}).encode()
            h = hashlib.sha1(body).hexdigest()
            os.makedirs(os.path.join(root, 'objects', h[:2]))
            open(os.path.join(root, 'objects', h[:2], h), 'wb').write(body)
            os.makedirs(os.path.join(root, 'indexes'))
            json.dump({'objects': {'minecraft/lang/ru_ru.json': {'hash': h, 'size': len(body)}}},
                      open(os.path.join(root, 'indexes', '5.json'), 'w'))
            self.assertEqual(X.vanilla_lang(root, '5', 'ru_ru'), {'item.minecraft.copper_ingot': 'Медный слиток'})
            self.assertEqual(X.vanilla_lang(root, '5', 'de_de'), {})
            self.assertEqual(X.vanilla_lang(os.path.join(root, 'missing'), '5', 'ru_ru'), {})

    def test_output_is_deterministic(self):
        self.assertEqual(json.dumps(build(), sort_keys=True), json.dumps(build(), sort_keys=True))


if __name__ == '__main__':
    unittest.main()
