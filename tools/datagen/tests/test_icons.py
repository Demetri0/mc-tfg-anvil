"""Tests for asset helpers that need no game files."""
import os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import icons as I  # noqa: E402
from PIL import Image  # noqa: E402


class LangPathTests(unittest.TestCase):
    def test_flat_and_kubejs_subfolder_lang_files_match(self):
        # Regression: KubeJS keeps lang in assets/<ns>/lang/<code>/*.json; those names were missed (TFG anvils).
        self.assertTrue(I.is_lang_file('assets/tfc/lang/ru_ru.json', 'ru_ru'))
        self.assertTrue(I.is_lang_file('assets/tfg/lang/ru_ru/blocks.json', 'ru_ru'))
        self.assertFalse(I.is_lang_file('assets/tfg/lang/en_us/blocks.json', 'ru_ru'))
        self.assertFalse(I.is_lang_file('assets/tfg/lang/ru_ru/sub/x.json', 'ru_ru'))


class AnvilIconTests(unittest.TestCase):
    def test_anvil_icon_is_an_anvil_shape_filled_with_the_texture(self):
        tex = Image.new('RGBA', (16, 16), (200, 100, 50, 255))
        im = I.anvil_icon(tex)
        self.assertEqual(im.size, (I.CELL, I.CELL))
        px = im.load()
        self.assertEqual(px[0, 0][3], 0)  # corners stay transparent
        self.assertGreater(px[I.CELL // 2, I.CELL // 2 + 6][3], 0)  # the body is filled
        self.assertEqual(px[I.CELL // 2, I.CELL // 2 + 6][:3], (200, 100, 50))


class ColorModificationTests(unittest.TestCase):
    def test_pack_scripts_recolor_gt_materials(self):
        # Regression: TFG repaints GT materials in a startup script (black bronze is purple in game);
        # icons were tinted with GT's own grey-brown colour instead.
        materials = {'black_bronze': {'c': 0x8b7c70, 's': 0x4b3d32, 'icon': 'metallic'},
                     'brass': {'c': 0xffb400, 's': 0x806752}, 'rose_gold': {'c': 1, 's': 2}}
        script = '''
            GTMaterials.BlackBronze.setMaterialARGB(0x9D789D)
            GTMaterials.BlackBronze.setMaterialSecondaryARGB(0x5B425B)
            GTMaterials.Brass.setMaterialSecondaryARGB(0x791905)
            GTMaterials.Unobtainium.setMaterialARGB(0x123456)
            GTMaterials.RoseGold.setMaterialARGB(0xFCE4D8)
            GTMaterials.RoseGold.setMaterialARGB(0xF7D4BD)
        '''
        out = I.apply_color_modifications(materials, script)
        self.assertEqual(out['black_bronze'], {'c': 0x9D789D, 's': 0x5B425B, 'icon': 'metallic'})
        self.assertEqual(out['brass'], {'c': 0xffb400, 's': 0x791905})
        self.assertEqual(out['rose_gold']['c'], 0xF7D4BD)  # the last call wins, as in game
        self.assertNotIn('unobtainium', out)
        self.assertEqual(materials['black_bronze']['c'], 0x8b7c70)  # the input is not changed


class GtFormTests(unittest.TestCase):
    def test_gears_and_dusts_are_gt_material_items(self):
        # Regression: 17 gears and the hardwood pulp dust had no icon, their forms were missing from GT_PATTERNS
        r = I.Renderer.__new__(I.Renderer)
        r.materials = {'steel': {'c': 1}, 'thermochemically_treated_hardwood': {'c': 2}}
        self.assertEqual(r.gt_parse('gtceu:steel_gear'), ('steel', 'gear', 'gear'))
        self.assertEqual(r.gt_parse('gtceu:small_steel_gear'), ('steel', 'gear_small', 'small_gear'))
        self.assertEqual(r.gt_parse('gtceu:thermochemically_treated_hardwood_dust'),
                         ('thermochemically_treated_hardwood', 'dust', 'dust'))

    def test_foils_are_gt_material_items(self):
        # Regression: 0.13.21 forges foils on the anvil; without the form they had no icon and no Russian name
        r = I.Renderer.__new__(I.Renderer)
        r.materials = {'steel': {'c': 1}}
        self.assertEqual(r.gt_parse('gtceu:steel_foil'), ('steel', 'foil', 'foil'))


if __name__ == '__main__':
    unittest.main()
