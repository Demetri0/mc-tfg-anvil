# Builds page/data.js and page/items.png from the in-game recipe export (/kubejs export),
# so every recipe, rule, input, tier and icon matches what the pack actually loads.
import json, os, re, io, zipfile, collections
from PIL import Image

INST = os.path.expanduser('~/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances/TerraFirmaGreg-Modern/minecraft')
EXPORT = INST + '/local/kubejs/export'
HERE = os.path.dirname(os.path.abspath(__file__))
OLD = json.loads(open(HERE + '/data.old.js').read().split('=', 1)[1].rstrip().rstrip(';'))

# ---------------- asset index (resource packs > kubejs > mods), first hit wins
sources = []
opts = open(INST + '/options.txt').read()
packs = json.loads(re.search(r'^resourcePacks:(.*)$', opts, re.M).group(1))
for p in reversed(packs):  # last listed = highest priority
    if p.startswith('file/'):
        path = INST + '/resourcepacks/' + p[5:]
        if os.path.isfile(path): sources.append(zipfile.ZipFile(path))
        elif os.path.isdir(path): sources.append(path)
sources.append(INST + '/kubejs')  # kubejs/assets/...
for f in sorted(os.listdir(INST + '/mods')):
    if f.endswith('.jar'):
        try: sources.append(zipfile.ZipFile(INST + '/mods/' + f))
        except Exception: pass
sources.append(zipfile.ZipFile(os.path.expanduser('~/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/libraries/com/mojang/minecraft/1.20.1/minecraft-1.20.1-client.jar')))
index = {}
for s in sources:
    if isinstance(s, str):
        for root, _, files in os.walk(s + '/assets'):
            for fn in files:
                rel = os.path.relpath(os.path.join(root, fn), s)
                index.setdefault(rel, (s, rel))
    else:
        for n in s.namelist():
            if n.startswith('assets/'): index.setdefault(n, (s, n))
def read(rel):
    v = index.get(rel)
    if v is None: return None
    s, n = v
    return open(os.path.join(s, n), 'rb').read() if isinstance(s, str) else s.read(n)

# ---------------- lang (merge low -> high priority)
def lang(code):
    out = {}
    for s in reversed(sources):
        names = []
        if isinstance(s, str):
            for root, _, files in os.walk(s + '/assets'):
                for fn in files:
                    if fn == code + '.json' and root.endswith('/lang'): names.append(os.path.relpath(os.path.join(root, fn), s))
        else:
            names = [n for n in s.namelist() if re.match(r'assets/[^/]+/lang/' + code + r'\.json$', n)]
        for n in names:
            try:
                raw = open(os.path.join(s, n), 'rb').read() if isinstance(s, str) else s.read(n)
                out.update(json.loads(raw.decode('utf-8-sig')))
            except Exception: pass
    return out
EN, RU = lang('en_us'), lang('ru_ru')

# ---------------- materials (colors / icon sets) from GT java + kubejs, see matcol.py
MAT = json.load(open(HERE + '/../matcol.json'))
PARENT = {'dull': None, 'metallic': 'dull', 'magnetic': 'metallic', 'shiny': 'metallic', 'bright': 'shiny', 'diamond': 'shiny',
          'emerald': 'diamond', 'gem_horizontal': 'emerald', 'gem_vertical': 'emerald', 'ruby': 'emerald', 'opal': 'ruby', 'glass': 'ruby',
          'fine': 'dull', 'sand': 'fine', 'wood': 'fine', 'rough': 'fine', 'flint': 'rough', 'lignite': 'rough', 'quartz': 'rough',
          'certus': 'quartz', 'lapis': 'quartz', 'radioactive': 'metallic'}
for line in open(INST + '/kubejs/startup_scripts/tfg/icon_sets.js'):
    m = re.search(r"create\('([a-z_]+)'\)\.parent\('([a-z_]+)'\)", line)
    if m: PARENT[m.group(1)] = m.group(2)
def iconset(m):
    d = MAT.get(m, {})
    return d.get('icon_override') or d.get('icon') or 'dull'

# ---------------- images
def load_tex(key):  # 'ns:path'
    ns, _, p = key.partition(':')
    if not p: ns, p = 'minecraft', key
    raw = read(f'assets/{ns}/textures/{p}.png')
    if raw is None: return None
    im = Image.open(io.BytesIO(raw)).convert('RGBA')
    if im.height > im.width: im = im.crop((0, 0, im.width, im.width))
    return im.resize((16, 16), Image.NEAREST) if im.size != (16, 16) else im
def tint(im, rgb):
    r, g, b = (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255
    px = im.load(); out = im.copy(); po = out.load()
    for y in range(im.height):
        for x in range(im.width):
            R, G, B, A = px[x, y]; po[x, y] = (R * r // 255, G * g // 255, B * b // 255, A)
    return out
def model(mid):  # resolve parents, return merged textures
    tex, seen = {}, 0
    while mid and seen < 12:
        ns, _, p = mid.partition(':')
        if not p: ns, p = 'minecraft', mid
        raw = read(f'assets/{ns}/models/{p}.json')
        if raw is None: return tex, False
        j = json.loads(raw)
        for k, v in j.get('textures', {}).items(): tex.setdefault(k, v)
        mid = j.get('parent'); seen += 1
        if mid in ('item/generated', 'minecraft:item/generated', 'item/handheld', 'minecraft:item/handheld', 'builtin/generated'): break
    return tex, True
def deref(tex, v, depth=0):
    while v and v.startswith('#') and depth < 8: v = tex.get(v[1:]); depth += 1
    return v

# GT material item id -> (material, icon type, prefix lang name)
GT_HEADS = ['mining_hammer', 'butchery_knife', 'sword', 'pickaxe', 'axe', 'shovel', 'hoe', 'scythe', 'file', 'hammer', 'saw', 'knife', 'spade']
GT_PATTERNS = [(r'^double_(.+)_plate$', 'plate_double', 'double_plate'), (r'^long_(.+)_rod$', 'rod_long', 'long_rod'),
               (r'^small_(.+)_gear$', 'gear_small', 'small_gear'), (r'^small_(.+)_spring$', 'spring_small', 'small_spring'),
               (r'^(.+)_double_ingot$', 'ingot_double', 'double_ingot'), (r'^(.+)_buzz_saw_blade$', 'tool_head_buzz_saw', 'buzz_saw_blade'),
               (r'^(.+)_screwdriver_tip$', 'tool_head_screwdriver', 'screwdriver_tip'), (r'^(.+)_wrench_tip$', 'tool_head_wrench', 'wrench_tip'),
               (r'^(.+)_wire_cutter_head$', 'tool_head_wire_cutter', 'wire_cutter_head'), (r'^(.+)_chainsaw_head$', 'tool_head_chainsaw', 'chainsaw_head'),
               (r'^(.+)_drill_head$', 'tool_head_drill', 'drill_head')] + \
              [(rf'^(.+)_{h}_head$', f'tool_head_{h}', f'{h}_head') for h in GT_HEADS] + \
              [(r'^(.+)_ingot$', 'ingot', 'ingot'), (r'^(.+)_plate$', 'plate', 'plate'), (r'^(.+)_rod$', 'rod', 'rod'),
               (r'^(.+)_bolt$', 'bolt', 'bolt'), (r'^(.+)_screw$', 'screw', 'screw'), (r'^(.+)_ring$', 'ring', 'ring'),
               (r'^(.+)_nugget$', 'nugget', 'nugget'), (r'^(.+)_spring$', 'spring', 'spring'), (r'^(.+)_block$', 'block', 'block')]
def gt_parse(item):
    ns, _, p = item.partition(':')
    if ns not in ('gtceu', 'tfg'): return None
    for rx, icon_type, prefix in GT_PATTERNS:
        m = re.match(rx, p)
        if m and m.group(1) in MAT: return m.group(1), icon_type, prefix
    return None
def gt_layers(mat, icon_type):  # -> [(tint layer index, texture)], following model parents like the game
    s = iconset(mat)
    folder = 'block' if icon_type == 'block' else 'item'
    while s:
        if read(f'assets/gtceu/models/{folder}/material_sets/{s}/{icon_type}.json') is not None:
            tex, _ = model(f'gtceu:{folder}/material_sets/{s}/{icon_type}')
            if folder == 'block':
                k = deref(tex, tex.get('all') or tex.get('side') or tex.get('particle'))
                return [(0, k)] if k else []
            return [(i, deref(tex, tex[f'layer{i}'])) for i in range(5) if f'layer{i}' in tex]
        s = PARENT.get(s, 'dull' if s != 'dull' else None)
    return []
def render_gt(mat, icon_type):
    layers = gt_layers(mat, icon_type)
    if not layers: return None
    d = MAT[mat]; colors = [d.get('c')] + ([d['s']] if d.get('s') is not None else [])
    out = None
    for i, key in layers:
        im = load_tex(key) if key else None
        if im is None: continue
        if i < len(colors) and colors[i] is not None: im = tint(im, colors[i])
        out = im if out is None else Image.alpha_composite(out, im)
    return out
def render_item(item):
    g = gt_parse(item)
    ns, _, p = item.partition(':')
    m_sh = re.match(r'^metal/shield/(.+)$', p)
    if ns == 'tfc' and m_sh:  # shields render as 3D entities from a 32x32 sheet; its left half is the front face
        raw = read(f'assets/tfc/textures/item/metal/shield/{m_sh.group(1)}.png')
        if raw is not None:
            sheet = Image.open(io.BytesIO(raw)).convert('RGBA')
            w = sheet.width // 2
            face = sheet.crop((0, 0, w, sheet.height * 7 // 8))
            bb = face.getbbox()
            if bb:
                face = face.crop(bb); k = 16 / max(face.size)
                face = face.resize((max(1, round(face.width * k)), max(1, round(face.height * k))), Image.NEAREST)
                out = Image.new('RGBA', (16, 16), (0, 0, 0, 0)); out.paste(face, ((16 - face.width) // 2, (16 - face.height) // 2))
                return out
    tex, ok = model(f'{ns}:item/{p}')
    if ok:
        layers = [deref(tex, tex[f'layer{i}']) for i in range(6) if f'layer{i}' in tex]
        if not layers:
            for k in ('all', 'front', 'side', 'texture', 'pane', 'bars', 'edge', 'top', 'particle'):
                v = deref(tex, tex.get(k))
                if v: layers = [v]; break
        out = None
        for k in layers:
            im = load_tex(k) if k else None
            if im is not None: out = im if out is None else Image.alpha_composite(out, im)
        if out is not None: return out
    if g: return render_gt(g[0], g[1])
    bs = read(f'assets/{ns}/blockstates/{p}.json')
    if bs is not None:
        j = json.loads(bs); mid = None
        if 'variants' in j:
            v = next(iter(j['variants'].values())); mid = (v[0] if isinstance(v, list) else v).get('model')
        elif 'multipart' in j:
            a = j['multipart'][0]['apply']; mid = (a[0] if isinstance(a, list) else a).get('model')
        if mid:
            tex, ok = model(mid)
            for k in ('all', 'front', 'side', 'texture', 'pane', 'bars', 'edge', 'top', 'particle'):
                v = deref(tex, tex.get(k))
                im = load_tex(v) if v else None
                if im is not None: return im
    for k in (f'{ns}:item/{p}', f'{ns}:block/{p}'):
        im = load_tex(k)
        if im is not None: return im
    base = p.split('/')[-1]  # kubejs-generated blocks: texture somewhere under the namespace
    for rel in index:
        if rel.startswith(f'assets/{ns}/textures/') and rel.endswith('/' + base + '.png'):
            return load_tex(ns + ':' + rel[len(f'assets/{ns}/textures/'):-4])
    return None

# ---------------- names
def title(s): return ' '.join(w.capitalize() for w in s.split('_'))
def mat_name(m, L):
    for ns in ('gtceu', 'tfg', 'tfc'):
        v = L.get(f'material.{ns}.{m}')
        if v: return v
    return title(m) if L is EN else None
def item_name(item, L=EN):
    ns, _, p = item.partition(':')
    for k in (f'item.{ns}.{p.replace("/", ".")}', f'block.{ns}.{p.replace("/", ".")}'):
        if k in L: return L[k]
    g = gt_parse(item)
    if g:
        m, _, prefix = g
        mn = mat_name(m, L)
        fmt = L.get(f'tagprefix.{prefix}') or (EN.get(f'tagprefix.{prefix}') if L is EN else None)
        if L is EN and not fmt: fmt = '%s ' + title(prefix)
        if fmt and mn: return fmt.replace('%s', mn)
    return title(p.split('/')[-1]) if L is EN else None

# ---------------- recipes
E = {}
for root, _, files in os.walk(EXPORT + '/recipes'):
    for fn in files:
        if not fn.endswith('.json'): continue
        try: j = json.load(open(os.path.join(root, fn)))
        except Exception: continue
        if j.get('type') != 'tfc:anvil': continue
        rel = os.path.relpath(os.path.join(root, fn), EXPORT + '/recipes')[:-5]
        ns, _, rest = rel.partition('/')
        E[ns + ':' + rest] = j

KINDS = {'ingot': ('Ingot', 'слиток'), 'double_ingot': ('Double Ingot', 'двойной слиток'), 'sheet': ('Plate', 'пластина'),
         'double_sheet': ('Double Plate', 'двойная пластина'), 'rod': ('Rod', 'стержень'), 'long_rod': ('Long Rod', 'длинный стержень'),
         'block': ('Block', 'блок'), 'nugget': ('Nugget', 'самородок')}
TAGK = {'ingots': 'ingot', 'double_ingots': 'double_ingot', 'plates': 'sheet', 'sheets': 'sheet', 'double_plates': 'double_sheet',
        'double_sheets': 'double_sheet', 'rods': 'rod', 'long_rods': 'long_rod', 'storage_blocks': 'block', 'nuggets': 'nugget'}
def input_text(j):
    i = j['input']
    if 'tag' in i:
        m = re.match(r'^forge:([a-z_]+)/(.+)$', i['tag'])
        if m and m.group(1) in TAGK and m.group(2) in MAT:
            k = TAGK[m.group(1)]; mt = m.group(2)
            return f'{mat_name(mt, EN)} {KINDS[k][0]}', f'{KINDS[k][1]}, {(mat_name(mt, RU) or mat_name(mt, EN)).lower()}'
        return '#' + i['tag'], '#' + i['tag']
    en = item_name(i['item']); ru = item_name(i['item'], RU)
    return en, (ru or en)

METAL_KEYS = sorted([m for m in MAT if MAT[m].get('c') is not None] + ['cast_iron'], key=len, reverse=True)
def find_metal(rid):
    for m in METAL_KEYS:
        if re.search(r'(?:^|[:/_])' + m + r'(?:$|[/_])', rid): return m
    return None
fam = collections.defaultdict(dict)
for rid, j in E.items():
    m = find_metal(rid)
    if m: fam[(rid.replace(m, '{m}', 1), tuple(sorted(j['rules'])))][m] = rid
families = {k: v for k, v in fam.items() if len(v) >= 2}
in_family = {rid for v in families.values() for rid in v.values()}

# ---------------- russian names kept from the old page, keyed by recipe-id template
OLD_RU = {}
for it in OLD['items']:
    for m, v in it['metals'].items(): OLD_RU[v['id'].replace(m, '{m}', 1)] = it['ru']
for o in OLD['other']: OLD_RU[o['id']] = o['ru']
OLD_RU.update({  # families that are new on the page
 'tfg:anvil/create_{m}_bars': 'решётка (Create)', 'tfg:anvil/create_{m}_bars_double': 'решётка (Create)',
 'tfg:anvil/createdeco_{m}_bars': 'решётка (Create Deco)', 'tfg:anvil/createdeco_{m}_bars_double': 'решётка (Create Deco)',
 'tfg:anvil/createdeco_{m}_bars_overlay': 'накладная решётка', 'tfg:anvil/createdeco_{m}_bars_overlay_double': 'накладная решётка',
 'tfg:anvil/createdeco_{m}_door': 'дверь (Create Deco)', 'createdeco:anvil/{m}_trapdoor': 'люк (Create Deco)',
 'tfc:anvil/{m}_bucket': 'ведро', 'tfg:anvil/{m}_ingot_to_coin': 'монета', 'tfg:anvil/{m}_nugget_to_coin': 'монета',
 'tfc:anvil/{m}_ingot': 'слиток из высокоуглеродистого', 'tfc:anvil/{m}_door': 'дверь',
 'sns:anvil/metal/horseshoe/{m}': 'подкова', 'waterflasks:anvil/unfinished_{m}_flask': 'заготовка фляги',
 'tfg:anvil/alekiships/oarlock/{m}': 'уключина', 'tfc:anvil/{m}_sheet': 'пластина (лист)',
})
EN_OVERRIDE = {'tfc:anvil/{m}_ingot': 'Ingot from High Carbon'}
METAL_RU = {'weak_red_steel': 'слабая красная сталь', 'weak_blue_steel': 'слабая синяя сталь', 'boron_carbide': 'карбид бора',
            'andesite': 'андезитовый сплав', 'aluminium_silicate': 'алюмосиликат'}
GROUP_TOOL = re.compile(r'(head|blade|tip|tong_part|fish_hook|horseshoe)')
GROUP_ARMOR = re.compile(r'(unfinished_(helmet|chestplate|greaves|boots)|shield)$')

cells, cidx = [], {}
def add_icon(key, im):
    if im is None: return -1
    if key not in cidx: cidx[key] = len(cells); cells.append(im)
    return cidx[key]
def icon_for(item): return add_icon(item, render_item(item))

missing_icons = []
items = []
for (tmpl, rules), mm in sorted(families.items()):
    cands = [m for m in ['wrought_iron', 'copper', 'bronze', 'steel'] + sorted(mm) if m in mm]
    good = [m for m in cands if mat_name(m, EN) and mat_name(m, EN) in item_name(E[mm[m]]['result']['item'])]
    rep_m = (good or cands)[0]
    rep_out = E[mm[rep_m]]['result']['item']
    rep_name = item_name(rep_out)
    mn = mat_name(rep_m, EN)
    generic = rep_name.replace(mn, '').replace('  ', ' ').strip() if mn and mn in rep_name else rep_name
    generic = EN_OVERRIDE.get(tmpl, generic)
    entry = {'key': re.sub(r'[^a-z0-9]+', '_', tmpl.replace('{m}', 'm')).strip('_') + ('_' + '_'.join(rules) if sum(1 for k in families if k[0] == tmpl) > 1 else ''),
             'en': generic, 'ru': OLD_RU.get(tmpl) or (item_name(rep_out, RU) or generic), 'rules': list(rules), 'metals': {}}
    path = tmpl.split(':', 1)[1]
    entry['group'] = 'armor' if GROUP_ARMOR.search(path) else 'tool' if GROUP_TOOL.search(path) else 'part'
    for m, rid in mm.items():
        j = E[rid]; out = j['result']['item']
        ien, iru = input_text(j)
        ic = icon_for(out)
        if ic < 0: missing_icons.append(out)
        entry['metals'][m] = {'id': rid, 'icon': ic, 'en': item_name(out), 'count': j['result'].get('count', 1),
                              'tier': j.get('tier', 0), 'in': ien, 'inRu': iru}
    items.append(entry)

other = []
for rid, j in sorted(E.items()):
    if rid in in_family: continue
    out = j['result']['item']
    ien, iru = input_text(j)
    ic = icon_for(out)
    if ic < 0: missing_icons.append(out)
    other.append({'id': rid, 'en': item_name(out), 'ru': OLD_RU.get(rid) or item_name(out, RU) or '', 'rules': j['rules'],
                  'input': ien, 'inRu': iru, 'icon': ic, 'count': j['result'].get('count', 1), 'tier': j.get('tier', 0)})

OLD_METAL_RU = {m['key']: m['ru'] for m in OLD['metals']}
used = collections.Counter(m for e in items for m in e['metals'])
metals = []
for m, _ in used.most_common():
    tiers = [e['metals'][m]['tier'] for e in items if m in e['metals']]
    ingot = next((x for x in (f'tfc:metal/ingot/{m}', f'gtceu:{m}_ingot', f'tfg:{m}_ingot') if render_item(x) is not None), None)
    metals.append({'key': m, 'en': mat_name(m, EN), 'ru': METAL_RU.get(m) or OLD_METAL_RU.get(m) or (mat_name(m, RU) or mat_name(m, EN)).lower(),
                   'tier': min(tiers) if tiers else 0, 'icon': icon_for(ingot) if ingot else -1})
order_ref = [m['key'] for m in OLD['metals']]
metals.sort(key=lambda x: (order_ref.index(x['key']) if x['key'] in order_ref else 100, x['tier'], x['en']))

COLS = 16
rows = (len(cells) + COLS - 1) // COLS
atlas = Image.new('RGBA', (COLS * 16, rows * 16), (0, 0, 0, 0))
for i, c in enumerate(cells): atlas.paste(c, ((i % COLS) * 16, (i // COLS) * 16))
atlas.save(HERE + '/page/items.png')
data = {'seed': OLD['seed'], 'cols': COLS, 'rows': rows, 'metals': metals, 'items': items, 'other': other,
        'inputs': OLD['inputs'], 'stepIcon': OLD['stepIcon'], 'source': 'kubejs export'}
open(HERE + '/page/data.js', 'w').write('window.ANVIL_DATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('recipes', len(E), 'families', len(items), 'family recipes', len(in_family), 'other', len(other), 'metals', len(metals), 'icons', len(cells))
print('missing icons', len(missing_icons), sorted(set(missing_icons))[:40])
