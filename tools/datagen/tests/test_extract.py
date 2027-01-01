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


KIND_RU = {'kind:ingot': 'слиток'}  # what overrides/names.ru.json gives the fixture's forms


def build(overrides=None, ru=None):
    overrides = {**(overrides or {}), 'ru': {**KIND_RU, **(overrides or {}).get('ru', {})}}
    recipes = X.load_anvil_recipes(EXPORT)
    names = X.Names(EN, ru if ru is not None else RU, MATERIALS)
    return X.build_dataset(recipes, names, MATERIALS, lambda item: 0, overrides, pack_version='0.13.19',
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

    def test_bloom_under_wrought_iron(self):
        # Both bloom steps inherit the metal of the final wrought iron ingot.
        recipes = {
            'tfc:anvil/refined_iron_bloom': {'type': 'tfc:anvil', 'input': {'item': 'tfc:raw_iron_bloom'},
                                             'result': {'item': 'tfc:refined_iron_bloom'}, 'tier': 2, 'rules': []},
            'tfc:anvil/wrought_iron_from_bloom': {'type': 'tfc:anvil', 'input': {'item': 'tfc:refined_iron_bloom'},
                                                  'result': {'item': 'gtceu:wrought_iron_ingot'}, 'tier': 2,
                                                  'rules': []},
        }
        mats = {**MATERIALS, 'wrought_iron': {'c': 4}}
        d = X.build_dataset(recipes, X.Names(EN, RU, mats), mats, lambda item: None, {}, '0.13.19', 'x')
        self.assertEqual([r.get('metal') for r in d['recipes']], ['wrought_iron', 'wrought_iron'])
        self.assertEqual([m['key'] for m in d['metals']], ['wrought_iron'])

    def metal_family_data(self, template, id_metal, input_metal, kind):
        mats = {**MATERIALS, id_metal: {'c': 3}, input_metal: {'c': 4}}
        recipes = {}
        for named, actual in ((id_metal, input_metal), ('copper', 'copper')):
            recipes[template.format(m=named)] = {
                'input': {'tag': f'forge:{kind}/{actual}'},
                'result': {'item': f'test:{named}_part'}, 'rules': [], 'tier': 2}
        return X.build_dataset(recipes, X.Names(EN, RU, mats), mats, lambda item: None, {}, 'test', 'x')

    def test_flask_files_under_wrought_iron(self):
        d = self.metal_family_data('waterflasks:anvil/unfinished_{m}_flask', 'iron', 'wrought_iron', 'sheets')
        r = next(r for r in d['recipes'] if r['id'] == 'waterflasks:anvil/unfinished_iron_flask')
        self.assertEqual(r['metal'], 'wrought_iron')
        self.assertIn('family', r)

    def test_bars_overlay_under_wrought_iron(self):
        d = self.metal_family_data('tfg:anvil/createdeco_{m}_bars_overlay', 'iron', 'wrought_iron', 'ingots')
        r = next(r for r in d['recipes'] if r['id'] == 'tfg:anvil/createdeco_iron_bars_overlay')
        self.assertEqual(r['metal'], 'wrought_iron')

    def test_andesite_recipes_under_tin_alloy(self):
        d = self.metal_family_data('tfg:anvil/create_{m}_bars', 'andesite', 'tin_alloy', 'ingots')
        r = next(r for r in d['recipes'] if r['id'] == 'tfg:anvil/create_andesite_bars')
        self.assertEqual(r['metal'], 'tin_alloy')
        self.assertNotIn('andesite', [m['key'] for m in d['metals']])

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

    @staticmethod
    def tier_data(recipes, mats, welds=None, progression=None):
        mk = lambda item, tier: {'type': 'tfc:anvil', 'input': {'item': item}, 'result': {'item': 'x:y'},
                                 'tier': tier, 'rules': []}
        return X.build_dataset({rid: mk(item, tier) for rid, (item, tier) in recipes.items()}, X.Names(EN, RU, mats),
                               mats, lambda item: None, {}, '0.13.19', 'x', welds=welds, progression=progression)

    def test_a_metal_tier_is_the_anvil_most_of_its_forgings_need(self):
        # Regression: welds are one tier below their metal, so copper showed T0 (the stone anvil).
        weld = {'type': 'tfc:welding', 'tier': 0, 'first_input': {'item': 'tfc:metal/ingot/copper'},
                'second_input': {'item': 'tfc:metal/ingot/copper'}, 'result': {'stack': {'item': 'x:w'}}}
        mats = {**MATERIALS, 'steel': {'c': 5}}
        d = self.tier_data({'tfc:anvil/copper_a': ('tfc:metal/ingot/copper', 1),
                            'tfc:anvil/steel_ingot': ('tfc:metal/ingot/steel', 3),
                            'tfc:anvil/steel_a': ('tfc:metal/ingot/steel', 4),
                            'tfc:anvil/steel_b': ('tfc:metal/ingot/steel', 4)},
                           mats, welds={'tfc:welding/copper_w': weld})
        tiers = {m['key']: m['tier'] for m in d['metals']}
        self.assertEqual(tiers['copper'], 1)
        self.assertEqual(tiers['steel'], 4)

    def test_main_metals_follow_the_progression_inside_a_tier(self):
        mats = {**MATERIALS, 'black_bronze': {'c': 3}, 'potin': {'c': 4}}
        d = self.tier_data({'tfc:anvil/black_bronze_a': ('tfc:metal/ingot/black_bronze', 2),
                            'tfc:anvil/black_bronze_b': ('tfc:metal/ingot/black_bronze', 2),
                            'tfc:anvil/potin_a': ('tfc:metal/ingot/potin', 2),
                            'tfc:anvil/potin_b': ('tfc:metal/ingot/potin', 2),
                            'tfc:anvil/potin_c': ('tfc:metal/ingot/potin', 2),
                            'tfc:anvil/bronze_a': ('tfc:metal/ingot/bronze', 2)},
                           mats, progression=['copper', 'bronze', 'black_bronze'])
        self.assertEqual([m['key'] for m in d['metals']], ['bronze', 'black_bronze', 'potin'])
        self.assertEqual([m['key'] for m in d['metals'] if m.get('main')], ['bronze', 'black_bronze'])
        self.assertNotIn('main', d['metals'][2])

    def test_other_metals_inside_a_tier_are_in_name_order_not_by_recipe_count(self):
        # Regression: they were ordered by how many recipes they have, so a pack version that added recipes
        # (foil, 0.13.21) reshuffled the metal menu.
        mats = {**MATERIALS, 'zinc': {'c': 3}, 'lead': {'c': 4}}
        d = self.tier_data({'tfc:anvil/zinc_a': ('tfc:metal/ingot/zinc', 1),
                            'tfc:anvil/zinc_b': ('tfc:metal/ingot/zinc', 1),
                            'tfc:anvil/zinc_c': ('tfc:metal/ingot/zinc', 1),
                            'tfc:anvil/lead_a': ('tfc:metal/ingot/lead', 1)}, mats)
        names = [m['name']['en'] for m in d['metals']]
        self.assertEqual(names, sorted(names), names)

    def test_iron_comes_right_before_wrought_iron(self):
        mats = {**MATERIALS, 'iron': {'c': 3}, 'wrought_iron': {'c': 4}, 'steel': {'c': 5}}
        mk = lambda rid, item, tier: (rid, {'type': 'tfc:anvil', 'input': {'item': item}, 'result': {'item': 'x:y'},
                                            'tier': tier, 'rules': []})
        recipes = dict([
            mk('tfc:anvil/wrought_iron_a', 'tfc:metal/ingot/wrought_iron', 3),
            mk('tfc:anvil/steel_a', 'tfc:metal/ingot/steel', 3),
            mk('tfc:anvil/steel_b', 'tfc:metal/ingot/steel', 3),
            mk('tfc:anvil/iron_part', 'minecraft:iron_ingot', 4),
        ])
        d = X.build_dataset(recipes, X.Names(EN, RU, mats), mats, lambda item: None, {}, '0.13.19', 'x')
        keys = [m['key'] for m in d['metals']]
        self.assertEqual(keys.index('iron') + 1, keys.index('wrought_iron'), keys)

    def test_recipe_fields(self):
        d = build()
        r = next(r for r in d['recipes'] if r['id'] == 'afc:anvil/tree_tap')
        self.assertEqual(r['rules'], ['hit_last', 'upset_second_last', 'upset_third_last'])
        self.assertEqual(r['tier'], 1)
        self.assertEqual(r['input']['item'], 'tfc:metal/ingot/copper')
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
        self.assertEqual(r['input']['item'], 'tfc:metal/ingot/copper')
        self.assertEqual(r['input']['tag'], 'forge:ingots/copper')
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

    def test_tfc_metal_item_without_russian_lang_is_named_like_its_tag(self):
        # Regression: "Нужно 1 Cast Iron Ingot": TFG hides five TFC ingots, so the game has no Russian name for
        # them; the item list fell back to English while the recipe input (named from its tag) was Russian.
        recipes = {'tfc:anvil/copper_x': {'type': 'tfc:anvil', 'input': {'item': 'tfc:metal/ingot/copper'},
                                          'result': {'item': 'afc:tree_tap'}, 'tier': 1, 'rules': []}}
        d = X.build_dataset(recipes, X.Names(EN, RU, MATERIALS), MATERIALS, lambda item: None, {'ru': KIND_RU},
                            '0.13.19', 'x')
        self.assertEqual(d['items']['tfc:metal/ingot/copper']['name'].get('ru'), 'Медь (Слиток)')
        self.assertEqual(d['recipes'][0]['input']['name'].get('ru'), 'Медь (Слиток)')
        # with the forge tag, both take the name of the item the game shows for it, as the recipe input does
        tags = {'forge:ingots/copper': ['minecraft:copper_ingot', 'tfc:metal/ingot/copper']}
        d = X.build_dataset(recipes, X.Names(EN, {**RU, 'item.minecraft.copper_ingot': 'Медный слиток'}, MATERIALS),
                            MATERIALS, lambda item: None, {'ru': KIND_RU}, '0.13.19', 'x', tags=tags)
        self.assertEqual(d['items']['tfc:metal/ingot/copper']['name'].get('ru'), 'Медный слиток')

    def test_anvils_by_tier_have_a_name_and_icon(self):
        names = X.Names({**EN, 'block.tfc.metal.anvil.copper': 'Copper Anvil'}, {**RU, 'block.tfc.metal.anvil.copper': 'Медная наковальня'},
                        MATERIALS)
        anvils = X.anvils_by_tier(names, lambda item: 5, {1: 'tfc:metal/anvil/copper'})
        self.assertEqual(anvils, {'1': {'item': 'tfc:metal/anvil/copper', 'name': {'en': 'Copper Anvil', 'ru': 'Медная наковальня'},
                                        'icon': 5}})

    def test_anvil_names_take_item_overrides(self):
        names = X.Names(EN, {**RU, 'block.tfc.metal.anvil.red_steel': 'Наковальня (Красной сталь)'}, MATERIALS)
        anvils = X.anvils_by_tier(names, lambda item: None, {6: 'tfc:metal/anvil/red_steel'},
                                  {'ru': {'item:tfc:metal/anvil/red_steel': 'Наковальня (Красная сталь)'}})
        self.assertEqual(anvils['6']['name']['ru'], 'Наковальня (Красная сталь)')

    def test_vanilla_lang_is_read_from_the_launcher_assets(self):
        import tempfile, hashlib
        with tempfile.TemporaryDirectory() as root:
            body = json.dumps({'item.minecraft.copper_ingot': 'Медный слиток'}).encode()
            h = hashlib.sha1(body).hexdigest()
            os.makedirs(os.path.join(root, 'objects', h[:2]))
            with open(os.path.join(root, 'objects', h[:2], h), 'wb') as f:
                f.write(body)
            os.makedirs(os.path.join(root, 'indexes'))
            with open(os.path.join(root, 'indexes', '5.json'), 'w') as f:
                json.dump({'objects': {'minecraft/lang/ru_ru.json': {'hash': h, 'size': len(body)}}}, f)
            self.assertEqual(X.vanilla_lang(root, '5', 'ru_ru'), {'item.minecraft.copper_ingot': 'Медный слиток'})
            self.assertEqual(X.vanilla_lang(root, '5', 'de_de'), {})
            self.assertEqual(X.vanilla_lang(os.path.join(root, 'missing'), '5', 'ru_ru'), {})

    def test_output_is_deterministic(self):
        # separate processes with different hash seeds, so set and dict order cannot leak into the output
        import subprocess
        code = 'import json, test_extract as T; print(json.dumps(T.build()))'
        outs = [subprocess.run([sys.executable, '-c', code], cwd=HERE, check=True, capture_output=True, text=True,
                               env={**os.environ, 'PYTHONHASHSEED': seed}).stdout for seed in ('1', '2')]
        self.assertTrue(outs[0])
        self.assertEqual(outs[0], outs[1])



class ChainDataTests(unittest.TestCase):
    def chain_data(self, icon=lambda item: 7):
        mats = {**MATERIALS, 'wrought_iron': {'c': 3}}
        recipes = {
            'tfc:anvil/plate': {'input': {'item': 'tfc:metal/ingot/wrought_iron'},
                                'result': {'item': 'gtceu:wrought_iron_plate'}, 'rules': [], 'tier': 2},
            'tfc:anvil/part': {'input': {'tag': 'forge:sheets/wrought_iron'},
                               'result': {'item': 'test:part'}, 'rules': [], 'tier': 2},
        }
        tags = {'forge:sheets/wrought_iron': ['tfc:metal/sheet/wrought_iron', 'gtceu:wrought_iron_plate']}
        welds = X.load_weld_recipes(EXPORT)
        overrides = {'ru': {'kind:sheet': 'пластина'}}
        return X.build_dataset(recipes, X.Names({}, {}, mats), mats, icon, overrides, 'test', 'x', tags=tags,
                               welds=welds)

    def test_weld_recipes_loaded(self):
        welds = X.load_weld_recipes(EXPORT)
        self.assertEqual(list(welds), ['tfc:welding/wrought_iron_doubleplate'])
        self.assertEqual(welds['tfc:welding/wrought_iron_doubleplate']['result']['stack'],
                         {'item': 'gtceu:double_wrought_iron_plate'})

    def test_tag_input_links_to_producer(self):
        d = self.chain_data()
        b = next(r for r in d['recipes'] if r['id'] == 'tfc:anvil/part')
        self.assertEqual(b['input']['item'], 'gtceu:wrought_iron_plate')
        self.assertEqual(b['input']['tag'], 'forge:sheets/wrought_iron')

    def test_any_bronze_does_not_merge_metals(self):
        a, b = 'tfc:metal/ingot/bronze', 'tfc:metal/ingot/bismuth_bronze'
        tags = {'forge:ingots/any_bronze': [a, b], 'forge:ingots/bronze': [a],
                'forge:ingots/bismuth_bronze': [b]}
        items = X.Items(tags, {**MATERIALS, 'bismuth_bronze': {'c': 3}}, {b})
        self.assertEqual(items.canon(a), a)
        self.assertEqual(items.canon(b), b)
        self.assertEqual(items.metal(a), 'bronze')
        self.assertEqual(items.metal(b), 'bismuth_bronze')

    def test_long_rods_of_different_metals_stay_apart(self):
        # Regression: forge:rods/long holds every metal's long rod and has no narrower two-part tag, so all
        # long rods became one item and every long-rod weld showed the bismuth bronze one (green silver rod).
        s, b = 'gtceu:long_silver_rod', 'gtceu:long_bismuth_bronze_rod'
        tags = {'forge:rods/long': [b, s], 'forge:rods/long/silver': [s], 'forge:rods/long/bismuth_bronze': [b]}
        items = X.Items(tags, {**MATERIALS, 'silver': {'c': 3}, 'bismuth_bronze': {'c': 4}}, {s, b})
        self.assertEqual(items.canon(s), s)
        self.assertEqual(items.canon(b), b)
        self.assertEqual(items.metal(s), 'silver')
        self.assertEqual(items.form(s), 'long_rod')

    def test_an_item_has_one_icon_drawn_from_the_item_the_dataset_names(self):
        # Regression: icons were drawn from the raw id (a tag's first member, the TFC ingot) while the dataset
        # names the canonical GT item, so steel showed two ingot icons and the metal menu a third one.
        tfc, gt = 'tfc:metal/ingot/steel', 'gtceu:steel_ingot'
        tags = {'forge:ingots/steel': [tfc, gt]}
        mats = {**MATERIALS, 'steel': {'c': 5}}
        mk = lambda i: {'type': 'tfc:anvil', 'input': i, 'result': {'item': 'x:y'}, 'tier': 4, 'rules': []}
        recipes = {'tfc:anvil/steel_a': mk({'tag': 'forge:ingots/steel'}), 'tfc:anvil/steel_b': mk({'item': tfc}),
                   'tfc:anvil/steel_c': mk({'item': gt})}
        drawn = []
        icon = lambda item: drawn.append(item) or {tfc: 1, gt: 2}.get(item)
        d = X.build_dataset(recipes, X.Names(EN, RU, mats), mats, icon, {}, '0.13.19', 'x', tags=tags)
        self.assertNotIn(tfc, drawn)
        self.assertEqual({r['input']['icon'] for r in d['recipes']}, {2})
        self.assertEqual(d['items'][gt]['icon'], 2)
        self.assertEqual(next(m for m in d['metals'] if m['key'] == 'steel')['icon'], 2)

    def test_a_tag_of_only_nested_tags_does_not_stop_the_generator(self):
        # Regression: such a tag loads as [] and the input name and icon took [][0]
        mats = {**MATERIALS, 'steel': {'c': 5}}
        recipes = {'tfc:anvil/x': {'type': 'tfc:anvil', 'input': {'tag': 'forge:nested_only'},
                                   'result': {'item': 'x:y'}, 'tier': 1, 'rules': []}}
        d = X.build_dataset(recipes, X.Names(EN, RU, mats), mats, lambda item: None, {}, '0.13.19', 'x',
                            tags={'forge:nested_only': []})
        self.assertEqual(d['recipes'][0]['input']['item'], '#forge:nested_only')

    def test_an_anvil_result_may_be_an_item_stack_provider(self):
        # Regression: a {"stack": {...}, "modifiers": [...]} result on an anvil recipe raised KeyError
        recipes = {'tfc:anvil/x': {'type': 'tfc:anvil', 'input': {'item': 'minecraft:copper_ingot'},
                                   'result': {'stack': {'item': 'x:y', 'count': 2}, 'modifiers': []},
                                   'tier': 1, 'rules': []}}
        d = X.build_dataset(recipes, X.Names(EN, RU, MATERIALS), MATERIALS, lambda item: None, {}, '0.13.19', 'x')
        self.assertEqual((d['recipes'][0]['output']['item'], d['recipes'][0]['output']['count']), ('x:y', 2))

    def test_an_item_override_names_a_recipe_output(self):
        # GT's empty fluid cell is "%s Fluid Cell" in lang; the game fills %s with the fluid, "Empty" when none
        recipes = {'tfg:anvil/cell': {'type': 'tfc:anvil', 'input': {'item': 'minecraft:copper_ingot'},
                                      'result': {'item': 'gtceu:fluid_cell'}, 'tier': 1, 'rules': []}}
        names = X.Names({**EN, 'item.gtceu.fluid_cell': '%s Fluid Cell'}, RU, MATERIALS)
        ov = {'en': {'item:gtceu:fluid_cell': 'Empty Fluid Cell'}, 'ru': {'item:gtceu:fluid_cell': 'Пустая капсула'}}
        d = X.build_dataset(recipes, names, MATERIALS, lambda item: None, ov, '0.13.19', 'x')
        self.assertEqual(d['recipes'][0]['output']['name'], {'en': 'Empty Fluid Cell', 'ru': 'Пустая капсула'})

    def test_a_long_rod_tag_input_has_its_form_and_metal(self):
        # Regression: three of the four tag parsers read forge:rods/long/silver as a "long" material
        mats = {**MATERIALS, 'silver': {'c': 6}}
        rod = 'gtceu:long_silver_rod'
        recipes = {'tfc:anvil/x': {'type': 'tfc:anvil', 'input': {'tag': 'forge:rods/long/silver'},
                                   'result': {'item': 'x:y'}, 'tier': 3, 'rules': []}}
        d = X.build_dataset(recipes, X.Names({**EN, 'material.gtceu.silver': 'Silver'}, RU, mats), mats,
                            lambda item: None, {'ru': {'kind:long_rod': 'длинный стержень'}}, '0.13.19', 'x',
                            tags={'forge:rods/long/silver': [rod]})
        r = d['recipes'][0]
        self.assertEqual(r['metal'], 'silver')
        self.assertEqual(r['input']['kind'], {'en': 'Long Rod', 'ru': 'Длинный стержень'})

    def test_a_metal_icon_is_its_ingot_even_without_a_tfc_one(self):
        # Regression: the metal menu tried tfc:metal/ingot/<metal> first, a texture that exists for no item
        b = 'tfg:boron_carbide_ingot'
        mats = {**MATERIALS, 'boron_carbide': {'c': 8}}
        recipes = {'tfg:anvil/bc': {'type': 'tfc:anvil', 'input': {'tag': 'forge:ingots/boron_carbide'},
                                    'result': {'item': 'x:y'}, 'tier': 6, 'rules': []}}
        icon = lambda item: {b: 7}.get(item, 9)
        d = X.build_dataset(recipes, X.Names(EN, RU, mats), mats, icon, {}, '0.13.19', 'x',
                            tags={'forge:ingots/boron_carbide': [b]})
        self.assertEqual(next(m for m in d['metals'] if m['key'] == 'boron_carbide')['icon'], 7)

    def test_a_broad_tag_never_merges_items_of_different_metals(self):
        a, b = 'createaddition:brass_rod', 'createaddition:copper_rod'
        tags = {'forge:rods/all_metal': [a, b], 'forge:rods/brass': [a], 'forge:rods/copper': [b]}
        items = X.Items(tags, {**MATERIALS, 'brass': {'c': 3}}, set())
        self.assertEqual(items.canon(a), a)
        self.assertEqual(items.canon(b), b)

    def test_items_table(self):
        d = self.chain_data()
        self.assertEqual(d['schema'], 2)
        entries = [r[k] for r in d['recipes'] for k in ('input', 'output')]
        entries += [i for w in d['welds'] for i in w['inputs'] + [w['output']]]
        for entry in entries:
            self.assertIn('name', d['items'][entry['item']])
        ingot = d['items']['tfc:metal/ingot/wrought_iron']
        self.assertEqual((ingot['metal'], ingot['form']), ('wrought_iron', 'ingot'))
        self.assertEqual(d['items']['gtceu:wrought_iron_plate']['kind'],
                         {'en': 'Plate', 'ru': 'Пластина'})

    def test_welds_in_dataset(self):
        w = self.chain_data()['welds'][0]
        plate = {'item': 'gtceu:wrought_iron_plate', 'name': {'en': 'Wrought Iron Plate'},
                 'icon': 7, 'kind': {'en': 'Plate', 'ru': 'Пластина'}}
        self.assertEqual(w, {'id': 'tfc:welding/wrought_iron_doubleplate', 'inputs': [plate, plate],
                            'output': {'item': 'gtceu:double_wrought_iron_plate',
                                       'name': {'en': 'Double Wrought Iron Plate'}, 'count': 1, 'icon': 7},
                            'tier': 3, 'group': 'part', 'metal': 'wrought_iron'})
        w = self.chain_data(lambda item: None)['welds'][0]
        self.assertNotIn('icon', w['output'])
        self.assertTrue(all('icon' not in i for i in w['inputs']))

    def test_weld_families_groups_and_weld_only_metals(self):
        welds, en = {}, dict(EN)
        for metal in MATERIALS:
            for form in ('chestplate', 'shears', 'doubleplate'):
                out = f'tfc:metal/{form}/{metal}'
                en['item.' + out.replace(':', '.').replace('/', '.')] = X.title(metal) + ' ' + X.title(form)
                welds[f'tfc:welding/{metal}_{form}'] = {
                    'first_input': {'item': f'tfc:metal/ingot/{metal}'},
                    'second_input': {'item': f'tfc:metal/ingot/{metal}'},
                    'result': {'stack': {'item': out, 'count': 2}}, 'tier': 2}
        d = X.build_dataset({}, X.Names(en, RU, MATERIALS), MATERIALS, lambda item: None, {}, 'x', 'x', welds=welds)
        self.assertEqual(len(d['families']), 3)
        self.assertEqual({m['key'] for m in d['metals']}, set(MATERIALS))
        for w in d['welds']:
            form = w['id'].rsplit('_', 1)[1]
            self.assertEqual(w['group'], {'chestplate': 'armor', 'shears': 'tool', 'doubleplate': 'part'}[form])
            self.assertEqual(w['family'], f'tfc_welding_m_{form}')
            family = next(f for f in d['families'] if f['key'] == w['family'])
            self.assertEqual(family['name']['en'], X.title(form))
            self.assertEqual(w['output']['count'], 2)

    def test_shears_weld_inherits_knife_head_recipe_metal(self):
        recipes, welds = {}, {}
        for metal in MATERIALS:
            head = f'gtceu:{metal}_knife_head'
            recipes[f'test:anvil/{metal}_head'] = {
                'input': {'tag': f'forge:ingots/{metal}'},
                'result': {'item': head}, 'rules': []}
            welds[f'tfc:welding/{metal}_shears'] = {
                'first_input': {'item': head}, 'second_input': {'item': head},
                'result': {'stack': {'item': f'test:{metal}_shears'}}}
        # A mismatched id proves the producer takes priority over the id fallback.
        welds['test:welding/bronze_blades'] = welds['tfc:welding/copper_shears']
        d = X.build_dataset(recipes, X.Names(EN, RU, MATERIALS), MATERIALS,
                            lambda item: None, {}, 'x', 'x', welds=welds)
        by_id = {w['id']: w for w in d['welds']}
        for metal in MATERIALS:
            w = by_id[f'tfc:welding/{metal}_shears']
            self.assertEqual(w.get('metal'), metal)
            self.assertEqual(w.get('family'), 'tfc_welding_m_shears')
        self.assertEqual(by_id['test:welding/bronze_blades'].get('metal'), 'copper')

    def test_refining_weld_uses_black_steel_from_id(self):
        mats = {**MATERIALS, **{metal: {'c': 3} for metal in
                               ('steel', 'black_steel', 'weak_steel', 'pig_iron')}}
        welds = {'tfg:welding/high_carbon_black_steel_ingot': {
            'first_input': {'item': 'tfc:metal/ingot/weak_steel'},
            'second_input': {'item': 'tfc:metal/ingot/pig_iron'},
            'result': {'stack': {'item': 'tfc:metal/ingot/high_carbon_black_steel'}}}}
        d = X.build_dataset({}, X.Names(EN, RU, mats), mats, lambda item: None,
                            {}, 'x', 'x', welds=welds)
        self.assertEqual(d['welds'][0].get('metal'), 'black_steel')

    def test_cast_iron_double_ingot_weld_inherits_iron_consumer_metal(self):
        mats = {**MATERIALS, 'iron': {'c': 3}}
        recipes = {'test:anvil/iron_part': {
            'input': {'item': 'minecraft:iron_ingot'},
            'result': {'item': 'test:iron_part'}, 'rules': []}}
        welds = {'tfc:welding/iron_doubleingot': {
            'first_input': {'item': 'minecraft:iron_ingot'},
            'second_input': {'item': 'minecraft:iron_ingot'},
            'result': {'stack': {'item': 'tfc:metal/double_ingot/cast_iron'}}}}
        tags = {'forge:ingots/cast_iron': ['minecraft:iron_ingot', 'tfc:metal/ingot/cast_iron']}
        d = X.build_dataset(recipes, X.Names(EN, RU, mats), mats, lambda item: None,
                            {}, 'x', 'x', tags=tags, welds=welds)
        self.assertEqual(d['welds'][0]['inputs'][0]['item'], 'tfc:metal/ingot/cast_iron')
        self.assertEqual(d['welds'][0].get('metal'), 'iron')

    def test_weld_metal_falls_back_to_output_then_id(self):
        welds = {}
        for suffix, output in [('output', 'tfc:metal/sheet/bronze'), ('id', 'test:unknown')]:
            welds[f'tfc:welding/copper_{suffix}'] = {
                'first_input': {'item': 'test:unknown'}, 'second_input': {'item': 'test:unknown'},
                'result': {'stack': {'item': output}}}
        d = X.build_dataset({}, X.Names(EN, RU, MATERIALS), MATERIALS,
                            lambda item: None, {}, 'x', 'x', welds=welds)
        self.assertEqual({w['id']: w.get('metal') for w in d['welds']},
                         {'tfc:welding/copper_output': 'bronze', 'tfc:welding/copper_id': 'copper'})

    def test_canonical_rank(self):
        members = ['other:plate', 'tfc:plate', 'gtceu:z_plate', 'gtceu:a_plate']
        tags = {'forge:sheets/copper': members}
        self.assertEqual(X.Items(tags, MATERIALS, set()).canon(members[0]), 'gtceu:a_plate')
        self.assertEqual(X.Items(tags, MATERIALS, {'other:plate'}).canon(members[-1]), 'other:plate')


if __name__ == '__main__':
    unittest.main()


class GameFamilyNameRu(unittest.TestCase):
    """The Russian family name is the game's item name without its metal, as the English one is."""

    def test_the_metal_is_taken_out_in_every_form(self):
        cases = [
            ([('Оголовье кирки (Медь)', 'Медь'), ('Оголовье кирки (Бронза)', 'Бронза')], 'Оголовье кирки'),
            ([('Медь (Прут)', 'Медь'), ('Сталь (Прут)', 'Сталь')], 'Прут'),
            ([('Недоделанный медный шлем', 'Медь'), ('Недоделанный бронзовый шлем', 'Бронза')], 'Недоделанный шлем'),
            ([('Часть клещей из бронзы', 'Бронза'), ('Часть клещей из висмутовой бронзы', 'Висмутовая бронза')],
             'Часть клещей'),
            ([('Медные прутья', 'Медь'), ('Серебряные прутья', 'Серебро')], 'Прутья'),
        ]
        for pairs, want in cases:
            self.assertEqual(X.game_family_name(pairs), want, pairs)

    def test_most_metals_must_agree(self):
        self.assertIsNone(X.game_family_name([('Медные прутья', 'Медь'), ('Медная решётка', 'Медь')]))
        self.assertEqual(X.game_family_name([('Медь (Болт)', 'Медь'), ('Сталь (Болт)', 'Сталь'),
                                             ('Странное имя', 'Олово')]), 'Болт')

    def test_no_metal_word_means_no_name(self):
        self.assertIsNone(X.game_family_name([('Уключина', 'Медь')]))


class Synonyms(unittest.TestCase):
    """Search words a family is known by besides its game name (overrides/synonyms.json)."""

    def test_a_family_gets_its_synonyms_and_others_none(self):
        d = {'families': [{'key': 'lamp', 'name': {'en': 'Unfinished Lamp'}}, {'key': 'rod', 'name': {'en': 'Rod'}}]}
        X.add_synonyms(d, {'lamp': ['Лампа', 'Фонарь'], 'gone': ['Нет']})
        self.assertEqual(d['families'][0]['synonyms'], ['Лампа', 'Фонарь'])
        self.assertNotIn('synonyms', d['families'][1])

    def test_a_metal_gets_its_synonyms_under_a_metal_key(self):
        # the game renamed iron to cast iron; players still search for it as "железо"
        d = {'families': [{'key': 'iron', 'name': {'en': 'Iron'}}],
             'metals': [{'key': 'iron', 'name': {'en': 'Cast Iron'}}, {'key': 'copper', 'name': {'en': 'Copper'}}]}
        X.add_synonyms(d, {'metal:iron': ['Железо', 'Iron'], 'metal:gone': ['Нет']})
        self.assertEqual(d['metals'][0]['synonyms'], ['Железо', 'Iron'])
        self.assertNotIn('synonyms', d['metals'][1])
        self.assertNotIn('synonyms', d['families'][0])
