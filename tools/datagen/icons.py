"""Game assets: an index over resource packs > kubejs > mods > client jar, merged lang tables, and item icons
rendered like the game draws them in an inventory (item models, GT material tints, TFC shields)."""
import io
import json
import os
import re
import zipfile

from PIL import Image

GT_PARENT = {'dull': None, 'metallic': 'dull', 'magnetic': 'metallic', 'shiny': 'metallic', 'bright': 'shiny',
             'diamond': 'shiny', 'emerald': 'diamond', 'gem_horizontal': 'emerald', 'gem_vertical': 'emerald',
             'ruby': 'emerald', 'opal': 'ruby', 'glass': 'ruby', 'fine': 'dull', 'sand': 'fine', 'wood': 'fine',
             'rough': 'fine', 'flint': 'rough', 'lignite': 'rough', 'quartz': 'rough', 'certus': 'quartz',
             'lapis': 'quartz', 'radioactive': 'metallic'}
GT_HEADS = ['mining_hammer', 'butchery_knife', 'sword', 'pickaxe', 'axe', 'shovel', 'hoe', 'scythe', 'file', 'hammer',
            'saw', 'knife', 'spade']
GT_PATTERNS = ([(r'^double_(.+)_plate$', 'plate_double', 'double_plate'), (r'^long_(.+)_rod$', 'rod_long', 'long_rod'),
                (r'^small_(.+)_gear$', 'gear_small', 'small_gear'), (r'^small_(.+)_spring$', 'spring_small', 'small_spring'),
                (r'^(.+)_double_ingot$', 'ingot_double', 'double_ingot'),
                (r'^(.+)_buzz_saw_blade$', 'tool_head_buzz_saw', 'buzz_saw_blade'),
                (r'^(.+)_screwdriver_tip$', 'tool_head_screwdriver', 'screwdriver_tip'),
                (r'^(.+)_wrench_tip$', 'tool_head_wrench', 'wrench_tip'),
                (r'^(.+)_wire_cutter_head$', 'tool_head_wire_cutter', 'wire_cutter_head'),
                (r'^(.+)_chainsaw_head$', 'tool_head_chainsaw', 'chainsaw_head'),
                (r'^(.+)_drill_head$', 'tool_head_drill', 'drill_head')]
               + [(rf'^(.+)_{h}_head$', f'tool_head_{h}', f'{h}_head') for h in GT_HEADS]
               + [(r'^(.+)_ingot$', 'ingot', 'ingot'), (r'^(.+)_plate$', 'plate', 'plate'), (r'^(.+)_rod$', 'rod', 'rod'),
                  (r'^(.+)_bolt$', 'bolt', 'bolt'), (r'^(.+)_screw$', 'screw', 'screw'), (r'^(.+)_ring$', 'ring', 'ring'),
                  (r'^(.+)_nugget$', 'nugget', 'nugget'), (r'^(.+)_spring$', 'spring', 'spring'),
                  (r'^(.+)_gear$', 'gear', 'gear'), (r'^(.+)_dust$', 'dust', 'dust'),
                  (r'^(.+)_foil$', 'foil', 'foil'),
                  (r'^(.+)_block$', 'block', 'block')])
GENERATED_PARENTS = ('item/generated', 'minecraft:item/generated', 'item/handheld', 'minecraft:item/handheld',
                     'builtin/generated', 'forge:item/default')  # forge:item/default: GT fluid cells
TEX_KEYS = ('all', 'front', 'side', 'texture', 'pane', 'bars', 'edge', 'top', 'particle',
            'base')  # base: forge:fluid_container models (GT fluid cells)
CELL = 32

# Anvil silhouette (the site's favicon outline) in a 64-unit box; scaled to CELL by anvil_icon.
ANVIL_OUTLINE = [(3, 18), (15, 16), (51, 16), (51, 27), (42, 27), (40, 37), (51, 40), (51, 47), (13, 47), (13, 40),
                 (24, 37), (22, 27), (15, 27), (9, 26), (5, 22)]


def is_lang_file(rel, code):
    """assets/<ns>/lang/<code>.json, or KubeJS's assets/<ns>/lang/<code>/<any>.json"""
    return bool(re.match(r'assets/[^/]+/lang/' + code + r'(\.json|/[^/]+\.json)$', rel))


def anvil_icon(texture):
    """An anvil shape filled with a block texture (metal or rock), with a darker rim."""
    from PIL import ImageDraw
    tex = texture.convert('RGBA').resize((CELL, CELL), Image.NEAREST)
    k = CELL / 64
    # centre the outline (it spans x 3..51, y 16..47) and fill more of the cell
    pts = [(((x - 27) * 1.25 + 32) * k, ((y - 31.5) * 1.25 + 32) * k) for x, y in ANVIL_OUTLINE]
    mask = Image.new('L', (CELL, CELL), 0)
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    out = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    out.paste(tex, (0, 0), mask)
    rim = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    ImageDraw.Draw(rim).polygon(pts, outline=(20, 22, 26, 200))
    return Image.alpha_composite(out, rim)


class Assets:
    def __init__(self, instance, client_jar):
        self.sources = []
        with open(os.path.join(instance, 'options.txt'), encoding='utf-8') as f:
            opts = f.read()
        m = re.search(r'^resourcePacks:(.*)$', opts, re.M)
        for p in reversed(json.loads(m.group(1)) if m else []):  # last listed = highest priority
            if p.startswith('file/'):
                path = os.path.join(instance, 'resourcepacks', p[5:])
                if os.path.isfile(path):
                    self.sources.append(zipfile.ZipFile(path))
                elif os.path.isdir(path):
                    self.sources.append(path)
        self.sources.append(os.path.join(instance, 'kubejs'))
        mods = os.path.join(instance, 'mods')
        for f in sorted(os.listdir(mods)):
            if f.endswith('.jar'):
                try:
                    self.sources.append(zipfile.ZipFile(os.path.join(mods, f)))
                except zipfile.BadZipFile:
                    pass
        self.sources.append(zipfile.ZipFile(client_jar))
        self.index = {}
        for s in self.sources:
            for rel in self._names(s):
                if rel.startswith('assets/'):
                    self.index.setdefault(rel, s)

    @staticmethod
    def _names(s):
        if isinstance(s, str):
            for root, _, files in os.walk(os.path.join(s, 'assets')):
                for fn in files:
                    yield os.path.relpath(os.path.join(root, fn), s).replace(os.sep, '/')
        else:
            yield from s.namelist()

    @staticmethod
    def _read(s, rel):
        if isinstance(s, str):
            with open(os.path.join(s, rel), 'rb') as f:
                return f.read()
        return s.read(rel)

    def read(self, rel):
        s = self.index.get(rel)
        return None if s is None else self._read(s, rel)

    def lang(self, code):
        """Lang table merged from low to high priority."""
        out = {}
        for s in reversed(self.sources):
            for rel in self._names(s):
                if is_lang_file(rel, code):
                    try:
                        out.update(json.loads(self._read(s, rel).decode('utf-8-sig')))
                    except (ValueError, UnicodeDecodeError):
                        pass
        return out


COLOR_CALL = re.compile(r'GTMaterials\.([A-Za-z0-9]+)\.setMaterial(Secondary)?ARGB\(\s*(0x[0-9a-fA-F]+|\d+)\s*\)')


def apply_color_modifications(materials, script):
    """Materials with the colours a pack script sets (`GTMaterials.X.setMaterialARGB(...)`); the last call wins."""
    out = dict(materials)
    for m in COLOR_CALL.finditer(script):
        key = re.sub(r'(?<!^)(?=[A-Z])', '_', m.group(1)).lower()
        if key in out:
            out[key] = {**out[key], 's' if m.group(2) else 'c': int(m.group(3), 0) & 0xFFFFFF}
    return out


class Renderer:
    def __init__(self, assets, materials, icon_set_parents):
        self.a = assets
        self.materials = materials
        self.parent = {**GT_PARENT, **icon_set_parents}

    def gt_parse(self, item):
        """GT material item -> (material, icon type, tag prefix) or None."""
        ns, _, p = item.partition(':')
        if ns not in ('gtceu', 'tfg'):
            return None
        for rx, icon_type, prefix in GT_PATTERNS:
            m = re.match(rx, p)
            if m and m.group(1) in self.materials:
                return m.group(1), icon_type, prefix
        return None

    def tex(self, key):
        ns, _, p = key.partition(':')
        if not p:
            ns, p = 'minecraft', key
        raw = self.a.read(f'assets/{ns}/textures/{p}.png')
        if raw is None:
            return None
        im = Image.open(io.BytesIO(raw)).convert('RGBA')
        if im.height > im.width:  # animated strip: first frame
            im = im.crop((0, 0, im.width, im.width))
        return im.resize((16, 16), Image.NEAREST) if im.size != (16, 16) else im

    def model(self, mid):
        tex, depth = {}, 0
        while mid and depth < 12:
            ns, _, p = mid.partition(':')
            if not p:
                ns, p = 'minecraft', mid
            raw = self.a.read(f'assets/{ns}/models/{p}.json')
            if raw is None:
                return tex, False
            j = json.loads(raw)
            for k, v in j.get('textures', {}).items():
                tex.setdefault(k, v)
            mid = j.get('parent')
            depth += 1
            if mid in GENERATED_PARENTS:
                break
        return tex, True

    @staticmethod
    def deref(tex, v):
        depth = 0
        while v and v.startswith('#') and depth < 8:
            v = tex.get(v[1:])
            depth += 1
        return v

    @staticmethod
    def tint(im, rgb):
        r, g, b = (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255
        out = im.copy()
        px, po = im.load(), out.load()
        for y in range(im.height):
            for x in range(im.width):
                R, G, B, A = px[x, y]
                po[x, y] = (R * r // 255, G * g // 255, B * b // 255, A)
        return out

    def _iconset(self, m):
        d = self.materials.get(m, {})
        return d.get('icon_override') or d.get('icon') or 'dull'

    def _gt_layers(self, mat, icon_type):
        s = self._iconset(mat)
        folder = 'block' if icon_type == 'block' else 'item'
        seen = set()
        while s and s not in seen:  # a parent cycle in icon_sets.js ends at the last unseen set
            seen.add(s)
            if self.a.read(f'assets/gtceu/models/{folder}/material_sets/{s}/{icon_type}.json') is not None:
                tex, _ = self.model(f'gtceu:{folder}/material_sets/{s}/{icon_type}')
                if folder == 'block':
                    k = self.deref(tex, tex.get('all') or tex.get('side') or tex.get('particle'))
                    return [(0, k)] if k else []
                return [(i, self.deref(tex, tex[f'layer{i}'])) for i in range(5) if f'layer{i}' in tex]
            s = self.parent.get(s, 'dull' if s != 'dull' else None)
        return []

    def _render_gt(self, mat, icon_type):
        d = self.materials[mat]
        colors = [d.get('c')] + ([d['s']] if d.get('s') is not None else [])
        out = None
        for i, key in self._gt_layers(mat, icon_type):
            im = self.tex(key) if key else None
            if im is None:
                continue
            if i < len(colors) and colors[i] is not None:
                im = self.tint(im, colors[i])
            out = im if out is None else Image.alpha_composite(out, im)
        return out

    def _shield(self, name):
        """Shields render as entities from a 32x32 sheet; its left half is the front face."""
        raw = self.a.read(f'assets/tfc/textures/item/metal/shield/{name}.png')
        if raw is None:
            return None
        sheet = Image.open(io.BytesIO(raw)).convert('RGBA')
        face = sheet.crop((0, 0, sheet.width // 2, sheet.height * 7 // 8))
        bb = face.getbbox()
        if not bb:
            return None
        face = face.crop(bb)
        k = 16 / max(face.size)
        face = face.resize((max(1, round(face.width * k)), max(1, round(face.height * k))), Image.NEAREST)
        out = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
        out.paste(face, ((16 - face.width) // 2, (16 - face.height) // 2))
        return out

    def render_anvil(self, item):
        """Anvils render as a block model with one texture; draw an anvil shape with that texture instead."""
        ns, _, p = item.partition(':')
        for mid in (f'{ns}:item/{p}', f'{ns}:block/{p}'):
            tex, ok = self.model(mid)
            if ok:
                key = self.deref(tex, tex.get('all') or tex.get('particle') or tex.get('texture'))
                im = self.tex(key) if key else None
                if im is not None:
                    return anvil_icon(im)
        return None

    def render(self, item):
        """16x16 RGBA icon of an item, or None."""
        ns, _, p = item.partition(':')
        m = re.match(r'^metal/shield/(.+)$', p)
        if ns == 'tfc' and m:
            im = self._shield(m.group(1))
            if im is not None:
                return im
        tex, ok = self.model(f'{ns}:item/{p}')
        if ok:
            layers = [self.deref(tex, tex[f'layer{i}']) for i in range(6) if f'layer{i}' in tex]
            if not layers:
                layers = [v for v in (self.deref(tex, tex.get(k)) for k in TEX_KEYS) if v][:1]
            out = None
            for k in layers:
                im = self.tex(k) if k else None
                if im is not None:
                    out = im if out is None else Image.alpha_composite(out, im)
            if out is not None:
                return out
        g = self.gt_parse(item)
        if g:
            im = self._render_gt(g[0], g[1])
            if im is not None:
                return im
        bs = self.a.read(f'assets/{ns}/blockstates/{p}.json')
        if bs is not None:
            j = json.loads(bs)
            mid = None
            if 'variants' in j:
                v = next(iter(j['variants'].values()))
                mid = (v[0] if isinstance(v, list) else v).get('model')
            elif 'multipart' in j:
                a = j['multipart'][0]['apply']
                mid = (a[0] if isinstance(a, list) else a).get('model')
            if mid:
                tex, _ = self.model(mid)
                for k in TEX_KEYS:
                    v = self.deref(tex, tex.get(k))
                    im = self.tex(v) if v else None
                    if im is not None:
                        return im
        for k in (f'{ns}:item/{p}', f'{ns}:block/{p}'):
            im = self.tex(k)
            if im is not None:
                return im
        base = p.split('/')[-1]  # kubejs-generated blocks: texture somewhere under the namespace
        prefix = f'assets/{ns}/textures/'
        found = [rel for rel in sorted(self.a.index) if rel.startswith(prefix) and rel.endswith('/' + base + '.png')]
        # item/ and block/ textures first: a same-named texture elsewhere (gui/, entity/) is rarely the item
        found.sort(key=lambda rel: not rel[len(prefix):].startswith(('item/', 'block/')))
        if found:
            print(f'note: {item} has no model texture; using {found[0]}')
            return self.tex(ns + ':' + found[0][len(prefix):-4])
        return None


class Atlas:
    """Icons in insertion order, CELL px each (16 px art scaled up without smoothing)."""

    def __init__(self, cols=16):
        self.cols = cols
        self.cells = []
        self.by_key = {}

    def add(self, key, im):
        if im is None:
            return None
        if key not in self.by_key:
            if im.size != (CELL, CELL):
                im = im.resize((CELL, CELL), Image.NEAREST)
            self.by_key[key] = len(self.cells)
            self.cells.append(im)
        return self.by_key[key]

    def save(self, path):
        rows = max(1, (len(self.cells) + self.cols - 1) // self.cols)
        img = Image.new('RGBA', (self.cols * CELL, rows * CELL), (0, 0, 0, 0))
        for i, c in enumerate(self.cells):
            img.paste(c, ((i % self.cols) * CELL, (i // self.cols) * CELL))
        img.save(path, optimize=True)
        return rows
