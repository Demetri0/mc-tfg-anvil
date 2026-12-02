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


if __name__ == '__main__':
    unittest.main()
