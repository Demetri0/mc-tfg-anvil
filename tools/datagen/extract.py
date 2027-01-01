"""Pure extraction rules: kubejs-exported anvil recipes + lang + materials -> dataset dict (spec §6.4).

File system access only in the load helpers, no images: icons come in through `icon_fn`.
"""
import collections
import json
import os
import re
import sys

# input tag kind -> English noun; other languages name them in overrides/names.<locale>.json as "kind:<kind>"
KINDS = {'ingot': 'Ingot', 'double_ingot': 'Double Ingot', 'sheet': 'Plate', 'double_sheet': 'Double Plate',
         'rod': 'Rod', 'long_rod': 'Long Rod', 'block': 'Block', 'nugget': 'Nugget'}
TAG_KINDS = {'ingots': 'ingot', 'double_ingots': 'double_ingot', 'plates': 'sheet', 'sheets': 'sheet',
             'double_plates': 'double_sheet', 'double_sheets': 'double_sheet', 'rods': 'rod', 'long_rods': 'long_rod',
             'storage_blocks': 'block', 'nuggets': 'nugget'}
GROUP_TOOL = re.compile(r'(head|blade|tip|tong_part|fish_hook|horseshoe)')
GROUP_ARMOR = re.compile(r'(unfinished_(helmet|chestplate|greaves|boots)|shield)$|/(helmet|chestplate|greaves|boots)/[^/]+$')
REPRESENTATIVE_METALS = ['wrought_iron', 'copper', 'bronze', 'steel']
# Metals that must sit right before another in the browse list (iron leads to wrought iron in TFC).
METAL_RIGHT_BEFORE = {'iron': 'wrought_iron'}


def title(s):
    return ' '.join(w.capitalize() for w in s.split('_'))


def slug(s):
    return re.sub(r'[^a-z0-9]+', '_', s).strip('_')


def load_anvil_recipes(export_dir):
    """{recipe id: recipe json} for every `tfc:anvil` recipe under <export>/recipes/<ns>/<path>.json."""
    return load_recipes(export_dir, 'tfc:anvil')


def load_weld_recipes(export_dir):
    """{recipe id: recipe json} for every `tfc:welding` recipe."""
    return load_recipes(export_dir, 'tfc:welding')


def load_recipes(export_dir, kind):
    base = os.path.join(export_dir, 'recipes')
    out = {}
    for root, _, files in os.walk(base):
        for fn in files:
            if not fn.endswith('.json'):
                continue
            try:
                with open(os.path.join(root, fn), encoding='utf-8') as f:
                    j = json.load(f)
            except (OSError, ValueError) as e:
                print(f'warning: skipping {os.path.join(root, fn)}: {e}', file=sys.stderr)
                continue
            if j.get('type') != kind:
                continue
            rel = os.path.relpath(os.path.join(root, fn), base)[:-5].replace(os.sep, '/')
            ns, _, rest = rel.partition('/')
            out[f'{ns}:{rest}'] = j
    return out


def load_item_tags(export_dir):
    """{'forge:ingots/copper': [item ids...]} from <export>/tags/minecraft/item/<ns>/<path>.json."""
    base = os.path.join(export_dir, 'tags', 'minecraft', 'item')
    out = {}
    for root, _, files in os.walk(base):
        for fn in files:
            if not fn.endswith('.json'):
                continue
            rel = os.path.relpath(os.path.join(root, fn), base)[:-5].replace(os.sep, '/')
            ns, _, path = rel.partition('/')
            try:
                with open(os.path.join(root, fn), encoding='utf-8') as f:
                    items = [x for x in json.load(f) if isinstance(x, str) and not x.startswith('#')]
            except (OSError, ValueError) as e:
                print(f'warning: skipping {os.path.join(root, fn)}: {e}', file=sys.stderr)
                continue
            out[f'{ns}:{path}'] = list(dict.fromkeys(items))
    return out


class Names:
    """Item and material names from merged lang tables (en_us, ru_ru) and GT tag-prefix formats."""

    def __init__(self, en, ru, materials):
        self.lang = {'en': en, 'ru': ru}
        self.materials = materials

    def material(self, m, locale):
        L = self.lang[locale]
        for ns in ('gtceu', 'tfg', 'tfc'):
            v = L.get(f'material.{ns}.{m}')
            if v:
                return v
        return title(m) if locale == 'en' else None

    def item(self, item, locale, gt=None):
        """gt = (material, prefix) for GT material items, used when the lang has no direct entry."""
        L = self.lang[locale]
        ns, _, p = item.partition(':')
        for k in (f'item.{ns}.{p.replace("/", ".")}', f'block.{ns}.{p.replace("/", ".")}'):
            if k in L:
                return L[k]
        if gt:
            m, prefix = gt
            mn = self.material(m, locale)
            fmt = L.get(f'tagprefix.{prefix}') or ('%s ' + title(prefix) if locale == 'en' else None)
            if fmt and mn:
                return fmt.replace('%s', mn)
        return title(p.split('/')[-1]) if locale == 'en' else None


def capital(s):
    """First letter upper-case: names are shown as titles ("медь" -> "Медь")."""
    return s[:1].upper() + s[1:] if s else s


def localized(en, ru):
    return {'en': en, 'ru': capital(ru)} if ru else {'en': en}


def vanilla_lang(assets_dir, index, code):
    """Minecraft's own lang table from a launcher's assets folder (indexes/<index>.json + objects/<hash>).

    Mods' jars don't carry vanilla translations, so e.g. minecraft:copper_ingot needs this for ru_ru."""
    try:
        with open(os.path.join(assets_dir, 'indexes', f'{index}.json'), encoding='utf-8') as f:
            obj = json.load(f)['objects'].get(f'minecraft/lang/{code}.json')
        if not obj:
            return {}
        h = obj['hash']
        with open(os.path.join(assets_dir, 'objects', h[:2], h), encoding='utf-8-sig') as f:
            return json.load(f)
    except (OSError, ValueError, KeyError):
        return {}


def metal_keys(materials):
    """Longest first, so 'black_bronze' wins over 'bronze' when matching recipe ids."""
    return sorted([m for m, d in materials.items() if d.get('c') is not None] + ['cast_iron'], key=len, reverse=True)


# The anvil to show for each tier: TFC metal anvils (tiers from data/tfc/tfc/metals), TFG's MV-EV anvils
# (kubejs startup_scripts/tfg/materials/blocks.materials.js) and a rock anvil for tier 0.
ANVIL_BY_TIER = {
    0: 'tfc:rock/anvil/granite', 1: 'tfc:metal/anvil/copper', 2: 'tfc:metal/anvil/bronze',
    3: 'tfc:metal/anvil/wrought_iron', 4: 'tfc:metal/anvil/steel', 5: 'tfc:metal/anvil/black_steel',
    6: 'tfc:metal/anvil/red_steel', 7: 'tfg:vanadium_steel_anvil', 8: 'tfg:stainless_steel_anvil',
    9: 'tfg:tungsten_anvil',
}


def anvils_by_tier(names, icon_fn, table=ANVIL_BY_TIER, overrides=None):
    """{'<tier>': {'item', 'name', 'icon'?}}: the anvil a recipe of that tier needs at least."""
    ov = {loc: (overrides or {}).get(loc, {}) for loc in ('en', 'ru')}
    out = {}
    for tier, item in sorted(table.items()):
        e = {'item': item, 'name': localized(ov['en'].get(f'item:{item}') or names.item(item, 'en'),
                                             ov['ru'].get(f'item:{item}') or names.item(item, 'ru'))}
        icon = icon_fn(item)
        if icon is not None:
            e['icon'] = icon
        out[str(tier)] = e
    return out


ITEM_KINDS = [  # (regex on an item id, kind)
    (r'^tfc:metal/(ingot|double_ingot|sheet|double_sheet|rod)/', None),
    (r'^[a-z_]+:double_[a-z0-9_]+_plate$', 'double_sheet'), (r'^[a-z_]+:long_[a-z0-9_]+_rod$', 'long_rod'),
    (r'^[a-z_]+:[a-z0-9_]+_double_ingot$', 'double_ingot'), (r'^[a-z_]+:[a-z0-9_]+_ingot$', 'ingot'),
    (r'^[a-z_]+:[a-z0-9_]+_(plate|sheet)$', 'sheet'), (r'^[a-z_]+:[a-z0-9_]+_rod$', 'rod'),
    (r'^[a-z_]+:[a-z0-9_]+_nugget$', 'nugget'), (r'^[a-z_]+:[a-z0-9_]+_block$', 'block'),
]
# forge:<form>/<material>, or forge:<form>/<subform>/<material> (forge:rods/long/silver is a long rod)
FORM_TAG = re.compile(r'^forge:([a-z_]+)/(?:([a-z_]+)/)?([a-z0-9_]+)$')


def tag_form(tag):
    """(form kind, material) of a forge material tag, or None."""
    m = FORM_TAG.match(tag)
    if not m:
        return None
    form = f'{m.group(2)}_{m.group(1)}' if m.group(2) else m.group(1)
    return (TAG_KINDS[form], m.group(3)) if form in TAG_KINDS else None


class Items:
    """Canonical item ids and each item's metal and form.

    Items that share a forge material tag (forge:sheets/wrought_iron = gtceu:wrought_iron_plate +
    tfc:metal/sheet/wrought_iron) are one item for the recipe graph; the canonical one is the one a recipe makes
    (then a gtceu, then a tfc one), so a recipe's tag input links to the recipe that makes it."""

    def __init__(self, tags, materials, produced):
        self.tags, self.materials = tags or {}, materials
        parent, self.form_of, self.metal_of = {}, {}, {}

        def find(x):
            while parent.setdefault(x, x) != x:
                x = parent[x]
            return x
        # Assign each member to its narrowest tag first. Broad alternative tags must
        # not join already established material classes (notably any_bronze).
        for tag, members in sorted(self.tags.items(), key=lambda pair: (len(pair[1]), pair[0])):
            tf = tag_form(tag)
            if not tf or not members:
                continue
            kind, mat = tf
            first = find(members[0])
            for it in members:
                self.form_of.setdefault(it, kind)
                if materials.get(mat, {}).get('c') is not None:
                    self.metal_of.setdefault(it, mat)
                if it not in parent:
                    parent[it] = first
        classes = collections.defaultdict(list)
        for it in list(parent):
            classes[find(it)].append(it)
        rank = lambda it: (it not in produced, not it.startswith('gtceu:'), not it.startswith('tfc:'), it)
        self.canon_of = {}
        for members in classes.values():
            best = min(members, key=rank)
            for it in members:
                self.canon_of[it] = best

    def canon(self, item):
        return self.canon_of.get(item, item)

    def canon_input(self, i):
        """{'item'} | {'tag'} -> the canonical item id ('#tag' for a tag with no items)."""
        if 'tag' in i:
            members = self.tags.get(i['tag'])
            return self.canon(members[0]) if members else '#' + i['tag']
        return self.canon(i.get('item', '?'))

    def metal(self, item):
        if item in self.metal_of:
            return self.metal_of[item]
        m = re.match(r'^tfc:metal/[a-z_]+/([a-z0-9_]+)$', item)
        if m and m.group(1) in self.materials:
            return m.group(1)
        m = re.match(r'^[a-z_]+:(?:double_|long_)?([a-z0-9_]+?)_(?:double_ingot|ingot|plate|sheet|rod|nugget|block)$',
                     item)
        return m.group(1) if m and m.group(1) in self.materials else None

    def form(self, item):
        if item in self.form_of:
            return self.form_of[item]
        for rx, kind in ITEM_KINDS:
            m = re.match(rx, item)
            if m:
                return kind or m.group(1)
        return None


def find_metal(rid, keys):
    for m in keys:
        if re.search(r'(?:^|[:/_])' + m + r'(?:$|[/_])', rid):
            return m
    return None


def group_families(recipes, keys, metal_fn=None):
    """{(id template with {m}, sorted rules): {metal: recipe id}} for templates shared by at least 2 metals.

    The template comes from the metal in the recipe id; the member's metal is `metal_fn(rid)` (what it is made
    of), so waterflasks:anvil/unfinished_iron_flask sits under wrought iron. A recipe whose real metal is taken
    in its family already stays out of it."""
    metal_fn = metal_fn or (lambda rid: find_metal(rid, keys))
    fam = collections.defaultdict(dict)
    for rid in sorted(recipes, key=lambda r: (metal_fn(r) != find_metal(r, keys), r)):
        m = find_metal(rid, keys)
        if m:
            template = re.sub(r'(?:^|(?<=[:/_]))' + m + r'(?=$|[/_])', '{m}', rid, count=1)
            mm = fam[(template, tuple(sorted(recipes[rid]['rules'])))]
            mm.setdefault(metal_fn(rid) or m, rid)
    return {k: v for k, v in fam.items() if len(v) >= 2}


def result_stack(result):
    """The item stack of a recipe result, plain or inside an item stack provider."""
    return result['stack'] if 'stack' in result else result


def _metal_word(word, metal_words):
    """A word is a form of one of the metal's words: медный/медь, бронзы/бронза, кованого/кованое."""
    w = word.lower().replace('ё', 'е')
    for mw in metal_words:
        n = 0
        while n < min(len(w), len(mw)) and w[n] == mw[n]:
            n += 1
        if n >= max(3, len(mw) - 2):
            return True
    return False


def _without_metal(name, metal):
    """The item name without its metal ("Оголовье кирки (Медь)" -> "Оголовье кирки"), or None."""
    if not name or not metal:
        return None
    m = re.fullmatch(r'(.+?) \((.+)\)', name)
    if m and m.group(1).lower() == metal.lower():
        return m.group(2)
    if m and m.group(2).lower() == metal.lower():
        return m.group(1)
    mws = [w.replace('ё', 'е') for w in metal.lower().split()]
    ws = name.split()
    # "Часть клещей из висмутовой бронзы": "из" and the metal's words end the name
    k = len(ws) - len(mws) - 1
    if k > 0 and ws[k] == 'из' and all(_metal_word(w, [mw]) for w, mw in zip(ws[k + 1:], mws)):
        return ' '.join(ws[:k])
    rest = [w for w in ws if not _metal_word(w, mws)]
    if not rest or len(rest) == len(ws):
        return None
    out = ' '.join(rest)
    return out[:1].upper() + out[1:]


def game_family_name(pairs):
    """pairs = [(item name, metal name)] of a family's items in one locale: the name most of them share once their
    metal is taken out, or None when most do not agree (then an override or nothing names the family)."""
    names = [_without_metal(n, mt) for n, mt in pairs]
    c = collections.Counter(n for n in names if n)
    if not c:
        return None
    best, n = c.most_common(1)[0]
    return best if 2 * n > len(pairs) else None


def add_synonyms(data, synonyms):
    """synonyms = {family key | 'metal:<metal key>': [search word, ...]}: words a family or a metal is known by
    besides its game name; a key the dataset lacks (one of another pack version) is skipped."""
    for f in data['families']:
        if synonyms.get(f['key']):
            f['synonyms'] = list(synonyms[f['key']])
    for m in data.get('metals', []):
        if synonyms.get(f'metal:{m["key"]}'):
            m['synonyms'] = list(synonyms[f'metal:{m["key"]}'])
    return data


def build_dataset(recipes, names, materials, icon_fn, overrides, pack_version, generated_at, gt_parse=lambda item: None,
                  tags=None, welds=None, progression=None):
    """overrides = {'ru': {'family:<key>' | 'recipe:<id>' | 'metal:<key>': name}, 'en': {...}};
    progression = main metal keys in progression order (they get `main: true` and lead their tier)"""
    progression = list(progression or [])
    ov = {loc: overrides.get(loc, {}) for loc in ('en', 'ru')}
    # TFC results are item stack providers: {"item", "count"} or {"stack": {...}, "modifiers": [...]}; anvil recipes
    # in the export use the first form and welds the second, but either may use either
    recipes = {rid: {**j, 'result': result_stack(j['result'])} for rid, j in recipes.items()}
    welds = {rid: {**j, 'result': result_stack(j['result'])} for rid, j in (welds or {}).items()}
    produced = {j['result']['item'] for j in recipes.values()} | {j['result']['item'] for j in welds.values()}
    items = Items(tags, materials, produced)
    # one icon per item: always drawn from the canonical item the dataset names, never a tag member or the
    # TFC ingot the pack replaced with a GT one (steel showed three different ingots)
    draw = icon_fn
    icon_fn = lambda item: draw(items.canon(item))
    keys = metal_keys(materials)

    def metal_ru(m):
        v = ov['ru'].get(f'metal:{m}') or names.material(m, 'ru')
        return v.lower() if v else None

    def item_name(item, locale):
        if item.startswith('#'):
            return item if locale == 'en' else None
        if ov[locale].get(f'item:{item}'):
            return ov[locale][f'item:{item}']
        gt = gt_parse(item)
        name = names.item(item, locale, gt)
        if name is None and locale == 'ru' and gt:
            # no Russian lang for this material: the game's word template with our Russian metal name
            fmt = names.lang['ru'].get(f'tagprefix.{gt[1]}')
            mr = metal_ru(gt[0])
            if fmt and mr:
                return fmt.replace('%s', capital(mr))
        tfc = re.match(r'^tfc:metal/([a-z_]+)/([a-z0-9_]+)$', item)
        if name is None and locale == 'ru' and tfc and tfc.group(1) in KINDS:
            # TFG hides some TFC metal items, so the game has no Russian name for them. Name them as their forge
            # tag is named (after the item the game shows for it, as a recipe input is), else the way the game
            # names material items, "Медь (Слиток)"
            for plural in (p for p, k in TAG_KINDS.items() if k == tfc.group(1)):
                shown = next((i for i in (tags or {}).get(f'forge:{plural}/{tfc.group(2)}', []) if i != item), None)
                ru = shown and not shown.startswith('tfc:metal/') and item_name(shown, 'ru')
                if ru:
                    return ru
            mr, kru = metal_ru(tfc.group(2)), ov['ru'].get(f'kind:{tfc.group(1)}')
            if mr and kru:
                return f'{capital(mr)} ({capital(kru)})'
        return name

    def input_name(j):
        i = j['input']
        if 'tag' in i:
            # name a tag after the item the game shows for it (the tag's first item), like EMI does
            first = ((tags or {}).get(i['tag']) or [None])[0]
            if first:
                en_name, ru_name = item_name(first, 'en'), item_name(first, 'ru')
                if ru_name and en_name:
                    return '#' + i['tag'], localized(en_name, ru_name)
            tf = tag_form(i['tag'])
            if tf and tf[1] in materials:
                kind, mt = tf
                # the game's own Russian pattern for material items: "Медь (Двойной слиток)"
                ru_m = capital(metal_ru(mt) or names.material(mt, 'en'))
                kru = ov['ru'].get(f'kind:{kind}')
                return '#' + i['tag'], localized(f'{names.material(mt, "en")} {KINDS[kind]}',
                                                 f'{ru_m} ({capital(kru)})' if kru else None)
            return '#' + i['tag'], {'en': '#' + i['tag']}
        item = i.get('item', '?')
        return item, localized(item_name(item, 'en'), item_name(item, 'ru'))

    def input_item(j):
        """The item to show for an input: itself, or a tag's first item."""
        i = j['input']
        return ((tags or {}).get(i['tag']) or [None])[0] if 'tag' in i else i.get('item')

    def kind_name(k):
        return localized(KINDS[k], ov['ru'].get(f'kind:{k}'))

    def input_kind(j):
        """The input's form (Ingot, Double Ingot, Plate, Rod...) when it is a metal material item."""
        i = j['input']
        if 'tag' in i:
            tf = tag_form(i['tag'])
            if tf:
                return kind_name(tf[0])
        item = input_item(j) or ''
        for rx, kind in ITEM_KINDS:
            m = re.match(rx, item)
            if m:
                k = kind or m.group(1)
                return kind_name(k)
        return None

    def input_metal(j):
        """The metal an input is made of (forge:ingots/copper, tfc:metal/sheet/brass, minecraft:copper_ingot)."""
        i = j['input']
        if 'tag' in i:
            tf = tag_form(i['tag'])
            return tf[1] if tf and tf[1] in materials else None
        return items.metal(i.get('item', ''))

    def recipe_entry(rid, j, extra):
        out = j['result']['item']
        in_item, in_name = input_name(j)
        ru = ov['ru'].get(f'recipe:{rid}') or item_name(out, 'ru')
        en = ov['en'].get(f'recipe:{rid}') or item_name(out, 'en')
        output = {'item': out, 'name': localized(en, ru), 'count': j['result'].get('count', 1)}
        icon = icon_fn(out)
        if icon is not None:
            output['icon'] = icon
        output['item'] = items.canon(out)
        e = {'id': rid, 'rules': list(j['rules']), 'tier': j.get('tier', 0),
             'input': {'item': items.canon_input(j['input']), 'name': in_name}, 'output': output}
        if in_item.startswith('#'):
            e['input']['tag'] = in_item[1:]
        kind = input_kind(j)
        if kind:
            e['input']['kind'] = kind
        shown = input_item(j)
        in_icon = icon_fn(shown) if shown else None
        if in_icon is not None:
            e['input']['icon'] = in_icon
        e.update(extra)
        return e

    consumers = collections.defaultdict(list)  # canonical item -> anvil recipes that take it
    for rid in sorted(recipes):
        consumers[items.canon_input(recipes[rid]['input'])].append(rid)

    def recipe_metal(rid, seen=(), by_id=True):
        """What a recipe is made of: its input's metal, else its output's, else that of the recipe its output goes
        into (raw bloom -> refined bloom -> wrought iron ingot), else the metal in its id."""
        j = recipes[rid]
        out_metal = items.metal(items.canon(j['result']['item']))
        m = input_metal(j) or (out_metal if out_metal in keys else None)  # metals only: no 'paper' page
        if m:
            return m
        for c in consumers[items.canon(j['result']['item'])]:
            if c not in seen and c != rid:
                m = recipe_metal(c, seen + (rid,))
                if m:
                    return m
        return find_metal(rid, keys) if by_id and not seen else None

    families = group_families(recipes, keys, recipe_metal)
    templates = collections.Counter(t for t, _ in families)
    out_recipes, out_families, in_family = [], [], set()
    for (tmpl, rules), mm in sorted(families.items()):
        key = slug(tmpl.replace('{m}', 'm')) + ('_' + '_'.join(rules) if templates[tmpl] > 1 else '')
        cands = [m for m in REPRESENTATIVE_METALS + sorted(mm) if m in mm]
        good = [m for m in cands if names.material(m, 'en') in item_name(recipes[mm[m]]['result']['item'], 'en')]
        rep = (good or cands)[0]
        rep_name = item_name(recipes[mm[rep]]['result']['item'], 'en')
        mn = names.material(rep, 'en')
        generic = rep_name.replace(mn, '').replace('  ', ' ').strip() if mn in rep_name else rep_name
        en = ov['en'].get(f'family:{key}') or generic
        path = tmpl.split(':', 1)[1]
        group = 'armor' if GROUP_ARMOR.search(path) else 'tool' if GROUP_TOOL.search(path) else 'part'
        ru = ov['ru'].get(f'family:{key}') or game_family_name(
            [(item_name(recipes[rid]['result']['item'], 'ru'), names.material(m, 'ru')) for m, rid in mm.items()])
        out_families.append({'key': key, 'name': localized(en, ru), 'group': group})
        for m, rid in sorted(mm.items()):
            in_family.add(rid)
            out_recipes.append(recipe_entry(rid, recipes[rid], {'family': key, 'metal': m, 'group': group}))

    for rid in sorted(recipes):
        if rid not in in_family:
            # a standalone recipe made from a metal goes on that metal's page; the rest stay in "Other"
            mt = recipe_metal(rid, by_id=False)  # a standalone id names no metal reliably
            out_recipes.append(recipe_entry(rid, recipes[rid], {'group': 'other', **({'metal': mt} if mt else {})}))

    def weld_group(j):
        out = j['result']['item']
        return 'armor' if GROUP_ARMOR.search(out) else 'tool' if 'shears' in out else 'part'

    producers = collections.defaultdict(list)
    for rid in sorted(recipes):
        producers[items.canon(recipes[rid]['result']['item'])].append(rid)

    def weld_metal(rid):
        """Refining ingots use the id metal; other welds resolve inputs before output and related recipes."""
        j = welds[rid]
        out = items.canon(j['result']['item'])
        if items.form(out) == 'ingot':
            return find_metal(rid, keys)
        inputs = [j['first_input'], j['second_input']]
        for i in inputs:
            m = input_metal({'input': i})
            if m in keys:
                return m
        m = items.metal(out)
        if m in keys:
            return m
        for item in [items.canon_input(i) for i in inputs] + [out]:
            for related in producers[item] + consumers[item]:
                m = recipe_metal(related, by_id=False)
                if m:
                    return m
        return find_metal(rid, keys)

    weld_families = group_families({rid: {**j, 'rules': []} for rid, j in welds.items()}, keys, weld_metal)
    weld_family = {}
    for (tmpl, _), mm in sorted(weld_families.items()):
        key = slug(tmpl.replace('{m}', 'm'))
        rep = next(m for m in REPRESENTATIVE_METALS + sorted(mm) if m in mm)
        j = welds[mm[rep]]
        rep_name = item_name(j['result']['item'], 'en')
        generic = rep_name.replace(names.material(rep, 'en'), '').replace('  ', ' ').strip()
        ru = ov['ru'].get(f'family:{key}') or game_family_name(
            [(item_name(welds[rid]['result']['item'], 'ru'), names.material(m, 'ru')) for m, rid in mm.items()])
        out_families.append({'key': key, 'name': localized(ov['en'].get(f'family:{key}') or generic, ru),
                             'group': weld_group(j)})
        for rid in mm.values():
            weld_family[rid] = key

    def weld_input(i):
        item = items.canon_input(i)
        e = {'item': item, 'name': localized(item_name(item, 'en'), item_name(item, 'ru'))}
        icon = icon_fn(item) if not item.startswith('#') else None
        if icon is not None:
            e['icon'] = icon
        form = items.form(item)
        if form:
            e['kind'] = kind_name(form)
        return e

    out_welds = []
    for rid, j in sorted(welds.items()):
        output = j['result']
        out = items.canon(output['item'])
        e = {'id': rid, 'inputs': [weld_input(j['first_input']), weld_input(j['second_input'])],
             'output': {'item': out, 'name': localized(ov['en'].get(f'recipe:{rid}') or item_name(out, 'en'),
                                                       ov['ru'].get(f'recipe:{rid}') or item_name(out, 'ru')),
                        'count': output.get('count', 1)},
             'tier': j.get('tier', 0), 'group': weld_group(j)}
        icon = icon_fn(out)
        if icon is not None:
            e['output']['icon'] = icon
        mt = weld_metal(rid)
        if mt:
            e['metal'] = mt
        if rid in weld_family:
            e['family'] = weld_family[rid]
        out_welds.append(e)

    graph_recipes = out_recipes + out_welds
    used = collections.Counter(r['metal'] for r in graph_recipes if 'metal' in r)


    def metal_tier(m):
        """The anvil most of the metal's forging recipes need: the most common tier of its family recipes
        (standalone ones only if it has none), ties to the higher tier. Welds do not count, they are one tier
        below their metal in TFC; a metal with welds only takes their tier plus one."""
        own = [r['tier'] for r in out_recipes if r.get('metal') == m]
        fam = [r['tier'] for r in out_recipes if r.get('metal') == m and 'family' in r]
        tiers = fam or own
        if not tiers:
            return min(r['tier'] for r in out_welds if r.get('metal') == m) + 1
        counts = collections.Counter(tiers)
        return max(counts, key=lambda t: (counts[t], t))
    metals = []
    for m in used:
        e = {'key': m, 'name': localized(ov['en'].get(f'metal:{m}') or names.material(m, 'en'), metal_ru(m)),
             'tier': metal_tier(m)}
        if m in progression:
            e['main'] = True
        # the ingot the pack tags for the metal, then the usual ids (a missing item still renders a texture)
        tagged = (tags or {}).get(f'forge:ingots/{m}') or []
        for ingot in (*tagged[:1], f'tfc:metal/ingot/{m}', f'gtceu:{m}_ingot', f'tfg:{m}_ingot'):
            icon = icon_fn(ingot)
            if icon is not None:
                e['icon'] = icon
                break
        metals.append(e)
    rank = lambda k: progression.index(k) if k in progression else len(progression)
    # fixed facts only (tier, the progression list, the name), so a pack version that adds recipes keeps the order
    metals.sort(key=lambda x: (x['tier'], rank(x['key']), x['name']['en'].casefold()))
    for first, then in METAL_RIGHT_BEFORE.items():
        keys = [x['key'] for x in metals]
        if first in keys and then in keys:
            moved = metals.pop(keys.index(first))
            metals.insert([x['key'] for x in metals].index(then), moved)

    out_recipes.sort(key=lambda r: r['id'])
    out_items = {}
    used_items = ({r['input']['item'] for r in out_recipes} | {r['output']['item'] for r in out_recipes}
                  | {i['item'] for w in out_welds for i in w['inputs'] + [w['output']]})
    for item in sorted(used_items):
        e = {'name': localized(item_name(item, 'en'), item_name(item, 'ru'))}
        icon = icon_fn(item) if not item.startswith('#') else None
        if icon is not None:
            e['icon'] = icon
        mt, form = items.metal(item), items.form(item)
        if mt:
            e['metal'] = mt
        if form:
            e['form'] = form
            e['kind'] = kind_name(form)
        out_items[item] = e
    return {'schema': 2, 'packVersion': pack_version, 'generatedAt': generated_at, 'steps': {},
            'metals': metals, 'families': out_families, 'recipes': out_recipes,
            'welds': out_welds, 'items': out_items}
