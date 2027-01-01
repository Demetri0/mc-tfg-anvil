"""Build public/data/<pack version>/{dataset.json, icons.png} from a TerraFirmaGreg-Modern instance.

Usage:
  python3 tools/datagen/generate.py --instance <prism instance>/minecraft --pack-version 0.13.19

The instance needs a fresh `/kubejs export` (run in game); recipes come from minecraft/local/kubejs/export.
"""
import argparse
import datetime
import json
import os
import re

from PIL import Image

import extract as X
from icons import CELL, Assets, Atlas, Renderer, apply_color_modifications

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
STEP_ORDER = ['punch', 'bend', 'upset', 'shrink', 'hit_light', 'hit_medium', 'hit_hard', 'draw']  # in assets/steps.png


def default_client_jar(instance):
    # <PrismLauncher>/instances/<name>/minecraft -> <PrismLauncher>/libraries/...
    prism = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(instance))))
    return os.path.join(prism, 'libraries/com/mojang/minecraft/1.20.1/minecraft-1.20.1-client.jar')


def default_assets_dir(instance):
    prism = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(instance))))
    return os.path.join(prism, 'assets')


def icon_set_parents(instance):
    path = os.path.join(instance, 'kubejs/startup_scripts/tfg/icon_sets.js')
    out = {}
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            for line in f:
                m = re.search(r"create\('([a-z_]+)'\)\.parent\('([a-z_]+)'\)", line)
                if m:
                    out[m.group(1)] = m.group(2)
    return out


def read_text(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def startup_scripts(instance):
    """Text of every KubeJS startup script, in a stable order."""
    root = os.path.join(instance, 'kubejs/startup_scripts')
    paths = sorted(os.path.join(d, f) for d, _, fs in os.walk(root) for f in fs if f.endswith('.js'))
    return '\n'.join(read_text(p) for p in paths)


def load_overrides():
    out = {}
    for loc in ('en', 'ru'):
        p = os.path.join(HERE, 'overrides', f'names.{loc}.json')
        out[loc] = read_json(p) if os.path.exists(p) else {}
    return out


def load_progression():
    """Main metal keys in progression order (overrides/progression.json)."""
    p = os.path.join(HERE, 'overrides', 'progression.json')
    return read_json(p) if os.path.exists(p) else []


def load_synonyms():
    """Search words per family key or 'metal:<key>' (overrides/synonyms.json)."""
    p = os.path.join(HERE, 'overrides', 'synonyms.json')
    return read_json(p) if os.path.exists(p) else {}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--instance', required=True, help='path to the instance minecraft/ folder')
    ap.add_argument('--pack-version', required=True)
    ap.add_argument('--out', default=os.path.join(REPO, 'public', 'data'))
    ap.add_argument('--client-jar', help='Minecraft 1.20.1 client jar (default: from the Prism libraries folder)')
    ap.add_argument('--assets', help='launcher assets folder with indexes/ and objects/ (default: Prism\'s)')
    ap.add_argument('--asset-index', default='5', help='asset index of Minecraft 1.20.1 (default: 5)')
    ap.add_argument('--generated-at', help='ISO timestamp to write (default: now, UTC, to the second)')
    a = ap.parse_args()

    # GT's own material colours, then the pack's recolouring (TFG paints black bronze purple, etc.)
    materials = apply_color_modifications(read_json(os.path.join(HERE, 'materials.json')),
                                          startup_scripts(a.instance))
    assets = Assets(a.instance, a.client_jar or default_client_jar(a.instance))
    renderer = Renderer(assets, materials, icon_set_parents(a.instance))
    assets_dir = a.assets or default_assets_dir(a.instance)
    # vanilla translations first, mods and packs override them
    en = {**X.vanilla_lang(assets_dir, a.asset_index, 'en_us'), **assets.lang('en_us')}
    vanilla_ru = X.vanilla_lang(assets_dir, a.asset_index, 'ru_ru')
    ru = {**vanilla_ru, **assets.lang('ru_ru')}
    if not vanilla_ru:
        print('warning: no vanilla ru_ru found; vanilla items will have English names in Russian')
    names = X.Names(en, ru, materials)
    export = os.path.join(a.instance, 'local', 'kubejs', 'export')
    recipes = X.load_anvil_recipes(export)
    tags = X.load_item_tags(export)
    if not recipes:
        raise SystemExit('no tfc:anvil recipes found; run /kubejs export in game first')

    atlas = Atlas()
    def icon_fn(item):
        if item in atlas.by_key:  # drawn already: skip rendering it again
            return atlas.by_key[item]
        return atlas.add(item, renderer.render(item))

    def gt_parse(item):
        g = renderer.gt_parse(item)
        return (g[0], g[2]) if g else None

    generated_at = a.generated_at or datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
    overrides = load_overrides()
    data = X.build_dataset(recipes, names, materials, icon_fn, overrides, a.pack_version, generated_at, gt_parse,
                           tags, X.load_weld_recipes(export), load_progression())
    X.add_synonyms(data, load_synonyms())

    data['anvils'] = X.anvils_by_tier(names, lambda item: atlas.add('anvil:' + item, renderer.render_anvil(item)),
                                      overrides=overrides)

    steps = Image.open(os.path.join(HERE, 'assets', 'steps.png')).convert('RGBA')
    size = steps.height
    for i, step in enumerate(STEP_ORDER):
        idx = atlas.add('step:' + step, steps.crop((i * size, 0, (i + 1) * size, size)))
        data['steps'][step] = {'icon': idx}

    out_dir = os.path.join(a.out, a.pack_version)
    os.makedirs(out_dir, exist_ok=True)
    rows = atlas.save(os.path.join(out_dir, 'icons.png'))
    data['icons'] = {'atlas': 'icons.png', 'cell': CELL, 'cols': atlas.cols, 'rows': rows}
    with open(os.path.join(out_dir, 'dataset.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, sort_keys=True, indent=1)
        f.write('\n')
    missing = sorted(g['output']['item'] for g in data['recipes'] + data['welds'] if 'icon' not in g['output'])
    fams = len(data['families'])
    other = sum(1 for r in data['recipes'] if r['group'] == 'other')
    print(f'recipes {len(data["recipes"])}, welds {len(data["welds"])}, items {len(data["items"])}, families {fams}, other {other}, metals {len(data["metals"])}, '
          f'icons {len(atlas.cells)}, missing icons {len(set(missing))}: {sorted(set(missing))[:20]}')


if __name__ == '__main__':
    main()
