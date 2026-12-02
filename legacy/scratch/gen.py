# Builds page/data.js (recipes, metals, steps) and page/atlas.png (16px item icons, 32px step icons).
import json, os, re, io, zipfile, sys
from PIL import Image
INST = os.path.expanduser('~/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances/TerraFirmaGreg-Modern/minecraft')
MODS = INST + '/mods'
jar = json.load(open('jar_anvil.json'))

# texture index: "ns:path" (without textures/ and .png) -> loader
tex = {}
for f in os.listdir(MODS):
    if not f.endswith('.jar'): continue
    try: z = zipfile.ZipFile(os.path.join(MODS, f))
    except Exception: continue
    for n in z.namelist():
        m = re.match(r'assets/([^/]+)/textures/(.+)\.png$', n)
        if m: tex.setdefault(m.group(1) + ':' + m.group(2), (z, n))
for root, _, files in os.walk(INST + '/kubejs/assets'):
    for fn in files:
        if not fn.endswith('.png'): continue
        p = os.path.join(root, fn); rel = os.path.relpath(p, INST + '/kubejs/assets')
        ns, _, rest = rel.partition('/')
        if rest.startswith('textures/'): tex.setdefault(ns + ':' + rest[9:-4], p)
def load(key):
    v = tex.get(key)
    if v is None: return None
    im = Image.open(io.BytesIO(v[0].read(v[1])) if isinstance(v, tuple) else v).convert('RGBA')
    return im.crop((0, 0, im.width, im.width)) if im.height > im.width else im

METALS = [  # key, en, ru, tier, GT colour (approx)
 ('copper','Copper','медь',1,0xff6400), ('bismuth_bronze','Bismuth Bronze','висмутовая бронза',2,0x647850),
 ('bronze','Bronze','бронза',2,0xff8000), ('black_bronze','Black Bronze','чёрная бронза',2,0x64327d),
 ('wrought_iron','Wrought Iron','кованое железо',3,0xc8b4b4), ('steel','Steel','сталь',4,0x808080),
 ('black_steel','Black Steel','чёрная сталь',5,0x646464), ('red_steel','Red Steel','красная сталь',6,0x8c6464),
 ('blue_steel','Blue Steel','синяя сталь',6,0x64648c), ('gold','Gold','золото',1,0xffe650),
 ('silver','Silver','серебро',1,0xdcdcff), ('rose_gold','Rose Gold','розовое золото',1,0xffaa96),
 ('sterling_silver','Sterling Silver','стерлинговое серебро',1,0xfadce1), ('brass','Brass','латунь',2,0xffb400),
 ('nickel','Nickel','никель',1,0xc8c8fa), ('tin','Tin','олово',1,0xdcdcdc), ('zinc','Zinc','цинк',1,0xebebfa),
 ('bismuth','Bismuth','висмут',1,0x64a0a0), ('lead','Lead','свинец',1,0x8c648c), ('iron','Iron','железо',3,0xc8c8c8),
 ('invar','Invar','инвар',3,0xb4b478), ('cobalt','Cobalt','кобальт',3,0x5050fa), ('cobalt_brass','Cobalt Brass','кобальтовая латунь',3,0xb4b4a0),
 ('potin','Potin','потин',2,0xc99781), ('red_alloy','Red Alloy','красный сплав',2,0xc80000), ('tin_alloy','Tin Alloy','оловянный сплав',3,0xc8c8c8),
 ('electrum','Electrum','электрум',1,0xffff64), ('cupronickel','Cupronickel','мельхиор',1,0xe39680)]
EQ = [m[0] for m in METALS[:9]]
ALL = [m[0] for m in METALS]
COL = {m[0]: m[4] for m in METALS}

IN = {'ingot': ('Ingot', 'слиток'), 'double_ingot': ('Double Ingot', 'двойной слиток'), 'sheet': ('Sheet', 'лист'),
      'double_sheet': ('Double Sheet', 'двойной лист'), 'rod': ('Rod', 'стержень'), 'long_rod': ('Long Rod', 'длинный стержень'),
      'block': ('Block', 'блок')}

def J(suffix):  # rules from the jar copy of tfc:anvil/copper_<suffix>
    return jar['tfc:anvil/copper_' + suffix]['rules']
T = lambda s: lambda m: f'tfc:anvil/{m}_{s}'
# key, en, ru, group, metals, id(m), rules, input, count, icon spec
ITEMS = [
 ('pickaxe_head','Pickaxe Head','наконечник кирки','tool',EQ,T('pickaxe_head'),['punch_last','bend_not_last','draw_not_last'],'ingot',1,'tfc:item/metal/pickaxe_head/{m}'),
 ('axe_head','Axe Head','топор','tool',EQ,T('axe_head'),['punch_last','hit_second_last','upset_third_last'],'ingot',1,'tfc:item/metal/axe_head/{m}'),
 ('shovel_head','Shovel Head','лопата','tool',EQ,T('shovel_head'),['punch_last','hit_not_last'],'ingot',1,'tfc:item/metal/shovel_head/{m}'),
 ('hoe_head','Hoe Head','мотыга','tool',EQ,T('hoe_head'),['punch_last','hit_not_last','bend_not_last'],'ingot',1,'tfc:item/metal/hoe_head/{m}'),
 ('hammer_head','Hammer Head','молот','tool',EQ,T('hammer_head'),['punch_last','shrink_not_last'],'ingot',1,'tfc:item/metal/hammer_head/{m}'),
 ('knife_blade','Knife Blade','клинок ножа','tool',EQ,T('knife_blade'),['punch_last','bend_not_last','draw_not_last'],'ingot',1,'tfc:item/metal/knife_blade/{m}'),
 ('saw_blade','Saw Blade','полотно пилы','tool',EQ,T('saw_blade'),['hit_last','hit_second_last'],'ingot',1,'tfc:item/metal/saw_blade/{m}'),
 ('scythe_blade','Scythe Blade','лезвие косы','tool',EQ,T('scythe_blade'),['punch_last','bend_not_last','draw_not_last'],'ingot',1,'tfc:item/metal/scythe_blade/{m}'),
 ('sword_blade','Sword Blade','клинок меча','tool',EQ,T('sword_blade'),['punch_last','bend_not_last','draw_not_last'],'double_ingot',1,'tfc:item/metal/sword_blade/{m}'),
 ('chisel_head','Chisel Head','зубило','tool',EQ,T('chisel_head'),J('chisel_head'),'ingot',1,'tfc:item/metal/chisel_head/{m}'),
 ('propick_head','Prospector\'s Pick Head','кирка старателя','tool',EQ,T('propick_head'),J('propick_head'),'ingot',1,'tfc:item/metal/propick_head/{m}'),
 ('javelin_head','Javelin Head','наконечник копья','tool',EQ,T('javelin_head'),J('javelin_head'),'ingot',1,'tfc:item/metal/javelin_head/{m}'),
 ('mace_head','Mace Head','булава','tool',EQ,T('mace_head'),J('mace_head'),'double_ingot',1,'tfc:item/metal/mace_head/{m}'),
 ('mattock_head','Mattock Head','кирка-мотыга','tool',EQ,lambda m: f'rnr:anvil/{m}_mattock_head',jar['rnr:anvil/copper_mattock_head']['rules'],'ingot',1,'rnr:item/metal/mattock_head/{m}'),
 ('file_head','File Head','напильник','tool',EQ,T('file_head'),['upset_last','bend_not_last','punch_not_last'],'ingot',1,None),
 ('spade_head','Spade Head','заступ','tool',EQ,T('spade_head'),['punch_last','hit_not_last'],'double_ingot',1,None),
 ('mining_hammer_head','Mining Hammer Head','горный молот','tool',EQ,T('mining_hammer_head'),['punch_last','shrink_not_last'],'double_ingot',1,None),
 ('butchery_knife_head','Butchery Knife Head','разделочный нож','tool',EQ,T('knife_butchery_head'),['punch_last','bend_not_last','bend_not_last'],'ingot',1,None),
 ('scraping_knife_blade','Scraping Knife Blade','скребок','tool',EQ,T('scraping_knife_blade'),['hit_last','draw_not_last','draw_second_last'],'double_ingot',1,None),
 ('screwdriver_tip','Screwdriver Tip','жало отвёртки','tool',EQ,T('screwdriver_tip'),['draw_last','hit_second_last','hit_third_last'],'ingot',1,'gt:tool_head_screwdriver'),
 ('wrench_tip','Wrench Tip','головка ключа','tool',EQ,T('wrench_tip'),['draw_last','hit_second_last','hit_third_last'],'double_ingot',1,'gt:tool_head_wrench'),
 ('wire_cutter_head','Wire Cutter Head','кусачки','tool',EQ,T('wire_cutter_head'),['draw_last','hit_second_last','hit_third_last'],'double_ingot',1,'gt:tool_head_wirecutter'),
 ('chainsaw_head','Chainsaw Head','шина пилы','tool',EQ,T('chainsaw_head'),['punch_last','punch_second_last','draw_third_last'],'double_ingot',1,'gt:tool_head_chainsaw'),
 ('tong_part','Tong Part','половинка клещей','tool',[m for m in ALL if f'tfchotornot:anvil/tong_part/{m}' in jar],lambda m: f'tfchotornot:anvil/tong_part/{m}',jar['tfchotornot:anvil/tong_part/copper']['rules'],'ingot',1,'tfchotornot:item/tong_part/{m}'),
 ('spindle_head','Spindle Head','головка веретена','tool',['copper','bismuth_bronze','bronze','black_bronze','wrought_iron'],lambda m: f'tfg:anvil/{m}_spindle_head',['draw_last','upset_second_last','shrink_third_last'],'rod',1,'tfg:item/{m}_spindle_head'),
 ('fish_hook','Fish Hook','рыболовный крючок','tool',EQ,T('fish_hook'),['bend_any','hit_any','draw_not_last'],'ingot',1,'tfc:item/metal/fish_hook/{m}'),
 ('unfinished_helmet','Unfinished Helmet','заготовка шлема','armor',EQ,T('unfinished_helmet'),['hit_last','bend_second_last','bend_third_last'],'double_sheet',1,'tfc:item/metal/unfinished_helmet/{m}'),
 ('unfinished_chestplate','Unfinished Chestplate','заготовка нагрудника','armor',EQ,T('unfinished_chestplate'),['hit_last','hit_second_last','upset_third_last'],'double_sheet',1,'tfc:item/metal/unfinished_chestplate/{m}'),
 ('unfinished_greaves','Unfinished Greaves','заготовка поножей','armor',EQ,T('unfinished_greaves'),['bend_any','draw_any','hit_any'],'double_sheet',1,'tfc:item/metal/unfinished_greaves/{m}'),
 ('unfinished_boots','Unfinished Boots','заготовка сапог','armor',EQ,T('unfinished_boots'),['bend_last','bend_second_last','shrink_third_last'],'sheet',1,'tfc:item/metal/unfinished_boots/{m}'),
 ('shield','Shield','щит','armor',EQ,T('shield'),['upset_last','bend_second_last','bend_third_last'],'double_sheet',1,'tfc:item/metal/shield/{m}_front'),
 ('sheet','Sheet','лист','part',ALL,T('sheet'),['hit_last','hit_second_last','hit_third_last'],'double_ingot',1,'tfc:item/metal/sheet/{m}|gt:plate'),
 ('rod','Rod','стержень','part',ALL,T('rod'),['draw_last'],'ingot',2,'tfc:item/metal/rod/{m}|gt:rod'),
 ('bolt_from_ingot','Bolt','болт','part',ALL,T('bolt_from_ingot'),['punch_last','draw_second_last','draw_third_last'],'ingot',8,'gt:bolt'),
 ('bolt_from_rod','Bolt','болт','part',ALL,T('bolt_from_rod'),['punch_last','draw_second_last','draw_third_last'],'rod',4,'gt:bolt'),
 ('screw_from_ingot','Screw','винт','part',ALL,T('screw_from_ingot'),['punch_last','punch_second_last','shrink_third_last'],'ingot',8,'gt:screw'),
 ('screw_from_rod','Screw','винт','part',ALL,T('screw_from_rod'),['punch_last','punch_second_last','shrink_third_last'],'rod',4,'gt:screw'),
 ('ring_from_ingot','Ring','кольцо','part',ALL,T('ring_from_ingot'),['hit_last','hit_second_last','hit_third_last'],'ingot',4,'gt:ring'),
 ('ring_from_rod','Ring','кольцо','part',ALL,T('ring_from_rod'),['hit_last','hit_second_last','hit_third_last'],'rod',2,'gt:ring'),
 ('nugget','Nugget','самородок','part',ALL,T('nugget'),['punch_last','hit_second_last','punch_third_last'],'ingot',9,'gt:nugget'),
 ('small_gear','Small Gear','малая шестерня','part',ALL,T('small_gear'),['hit_last','shrink_second_last','draw_third_last'],'ingot',1,'gt:gear_small'),
 ('spring','Spring','пружина','part',ALL,T('spring'),['hit_last','bend_second_last','bend_third_last'],'long_rod',1,'gt:spring'),
 ('small_spring','Small Spring','малая пружина','part',ALL,T('small_spring'),['hit_last','bend_second_last','bend_third_last'],'rod',1,'gt:spring_small'),
 ('chain','Chain','цепь','part',EQ,lambda m: f'tfg:anvil/{m}_chain',['hit_last','hit_second_last','draw_third_last'],'ingot',16,'tfc:item/metal/chain/{m}'),
 ('bars','Bars','решётка','part',ALL,T('bars'),['upset_last','punch_second_last','punch_third_last'],'ingot',4,'tfc:block/metal/bars/{m}'),
 ('bars_double','Bars','решётка','part',ALL,T('bars_double'),['upset_last','punch_second_last','punch_third_last'],'double_ingot',8,'tfc:block/metal/bars/{m}'),
 ('trapdoor','Trapdoor','люк','part',ALL,T('trapdoor'),['bend_last','draw_second_last','draw_third_last'],'sheet',1,'tfc:block/metal/trapdoor/{m}'),
 ('lamp','Lamp','лампа','part',[m for m in ALL if f'tfc:anvil/{m}_lamp' in jar],T('lamp'),J('lamp'),'ingot',1,'tfc:item/metal/unfinished_lamp/{m}'),
 ('tuyere','Tuyere','фурма','part',EQ,T('tuyere'),['bend_last','bend_second_last'],'double_sheet',1,'tfc:item/metal/tuyere/{m}'),
 ('buzzsaw_blade','Buzzsaw Blade','диск пилы','part',ALL,T('buzzsaw_blade'),['bend_last','hit_second_last','draw_third_last'],'double_sheet',1,'gt:tool_head_buzz_saw'),
 ('drill','Drill Head','головка бура','part',ALL,T('drill'),['draw_last','punch_not_last','bend_not_last'],'block',1,'gt:tool_head_drill'),
]
OTHER = [  # id, en, ru, rules, input text, icon key
 ('tfc:anvil/refined_iron_bloom','Refined Iron Bloom','очищенная крица',jar['tfc:anvil/refined_iron_bloom']['rules'],'Raw Iron Bloom','tfc:item/bloom/refined'),
 ('tfc:anvil/wrought_iron_from_bloom','Wrought Iron Ingot','слиток кованого железа',['hit_last','hit_second_last','hit_third_last'],'Refined Iron Bloom','tfc:item/metal/ingot/wrought_iron'),
 ('tfc:anvil/steel_ingot','Steel Ingot','стальной слиток',['hit_last','hit_second_last','hit_third_last'],'High Carbon Steel','tfc:item/metal/ingot/steel'),
 ('tfc:anvil/black_steel_ingot','Black Steel Ingot','слиток чёрной стали',['hit_last','hit_second_last','hit_third_last'],'High Carbon Black Steel','tfc:item/metal/ingot/black_steel'),
 ('tfc:anvil/red_steel_ingot','Red Steel Ingot','слиток красной стали',['hit_last','hit_second_last','hit_third_last'],'High Carbon Red Steel','tfc:item/metal/ingot/red_steel'),
 ('tfc:anvil/blue_steel_ingot','Blue Steel Ingot','слиток синей стали',['hit_last','hit_second_last','hit_third_last'],'High Carbon Blue Steel','tfc:item/metal/ingot/blue_steel'),
 ('tfc:anvil/wrought_iron_grill','Wrought Iron Grill','решётка для жарки',['punch_last','draw_any','punch_not_last'],'Wrought Iron Double Sheet','tfc:item/wrought_iron_grill'),
 ('tfc:anvil/iron_door','Iron Door','железная дверь',['hit_last','draw_not_last','punch_not_last'],'Wrought Iron Double Sheet','minecraft:item/iron_door'),
 ('tfc:anvil/brass_mechanisms','Brass Mechanisms','латунные механизмы',jar['tfc:anvil/brass_mechanisms']['rules'],'Brass Ingot','tfc:item/brass_mechanisms'),
 ('tfc:anvil/blowpipe','Blowpipe','стеклодувная трубка',jar['tfc:anvil/blowpipe']['rules'],'Brass Rod','tfc:item/blowpipe'),
 ('tfc:anvil/jar_lid','Jar Lid','крышка банки',jar['tfc:anvil/jar_lid']['rules'],'Tin Ingot','tfc:item/jar_lid'),
 ('tfc:anvil/red_steel_bucket','Red Steel Bucket','ведро из красной стали',jar['tfc:anvil/red_steel_bucket']['rules'],'Red Steel Sheet','tfc:item/metal/bucket/red_steel'),
 ('tfc:anvil/blue_steel_bucket','Blue Steel Bucket','ведро из синей стали',jar['tfc:anvil/blue_steel_bucket']['rules'],'Blue Steel Sheet','tfc:item/metal/bucket/blue_steel'),
 ('tfc:anvil/steel_pump','Steel Pump','стальной насос',jar['tfc:anvil/steel_pump']['rules'],(jar['tfc:anvil/steel_pump']['input'] or {}).get('tag','').split('/')[-1],'tfc:item/steel_pump'),
 ('tfg:anvil/steel_support','Steel Support','стальная опора',['upset_last','shrink_any'],'Steel Double Ingot',None),
 ('tfg:anvil/soaked_unrefined_paper','Soaked Unrefined Paper','мокрая бумага-сырец',['hit_last','hit_second_last','hit_third_last'],'Treated Hardwood Dust',None),
 ('afc:anvil/tree_tap','Tree Tap','краник для сока',['hit_last','upset_second_last','upset_third_last'],'Copper Ingot','afc:item/tree_tap'),
 ('firmalife:anvil/pie_pan','Pie Pan','форма для пирога',['hit_last','hit_second_last','draw_third_last'],'Wrought Iron Sheet','firmalife:item/pie_pan'),
 ('firmalife:anvil/copper_pipe','Copper Pipe','медная труба',jar['firmalife:anvil/copper_pipe']['rules'],'Copper Sheet',None),
 ('firmalife:anvil/sprinkler','Sprinkler','разбрызгиватель',jar['firmalife:anvil/sprinkler']['rules'],'Copper Sheet',None),
 ('firmalife:anvil/stainless_steel_jar_lid','Stainless Steel Jar Lid','крышка из нерж. стали',jar['firmalife:anvil/stainless_steel_jar_lid']['rules'],'Stainless Steel Ingot','firmalife:item/stainless_steel_jar_lid'),
 ('firmalife:anvil/stainless_steel_rod','Stainless Steel Rod','стержень из нерж. стали',jar['firmalife:anvil/stainless_steel_rod']['rules'],'Stainless Steel Ingot','firmalife:item/metal/rod/stainless_steel'),
 ('firmalife:anvil/stainless_steel_sheet','Stainless Steel Sheet','лист нерж. стали',jar['firmalife:anvil/stainless_steel_sheet']['rules'],'Stainless Steel Double Ingot','firmalife:item/metal/sheet/stainless_steel'),
 ('firmalife:anvil/chromium_rod','Chromium Rod','хромовый стержень',jar['firmalife:anvil/chromium_rod']['rules'],'Chromium Ingot','firmalife:item/metal/rod/chromium'),
 ('firmalife:anvil/chromium_sheet','Chromium Sheet','хромовый лист',jar['firmalife:anvil/chromium_sheet']['rules'],'Chromium Double Ingot','firmalife:item/metal/sheet/chromium'),
 ('sns:anvil/buckle','Buckle','пряжка',['upset_last','hit_second_last','shrink_any'],'Wrought Iron Sheet','sns:item/buckle'),
 ('sns:anvil/buckle2','Buckle ×2','пряжка ×2',['upset_last','hit_second_last','shrink_any'],'Steel Sheet','sns:item/buckle'),
 ('tfg:anvil/alekiships/oarlock/bronze','Oarlock','уключина',['bend_last','hit_second_last','hit_third_last'],'Bronze Double Ingot','alekiships:item/oarlock'),
 ('tfg:anvil/alekiships/oarlock/bismuth_bronze','Oarlock','уключина',['bend_last','hit_second_last','hit_third_last'],'Bismuth Bronze Double Ingot','alekiships:item/oarlock'),
 ('tfg:anvil/alekiships/oarlock/black_bronze','Oarlock','уключина',['bend_last','hit_second_last','hit_third_last'],'Black Bronze Double Ingot','alekiships:item/oarlock'),
 ('tfg:anvil/alekiships/cleat','Cleat','утка (крепёж)',['bend_last','bend_second_last','bend_third_last'],'Wrought Iron Double Ingot','alekiships:item/cleat'),
 ('tfg:anvil/alekiships/anchor','Anchor','якорь',['hit_last','punch_second_last','bend_third_last'],'Wrought Iron Double Sheet','alekiships:item/anchor'),
 ('firmaciv:anvil/cannon_barrel','Cannon Barrel','ствол пушки',jar['firmaciv:anvil/cannon_barrel']['rules'],'Wrought Iron Double Sheet',None),
 ('firmaciv:anvil/cannonball','Cannonball','ядро',jar['firmaciv:anvil/cannonball']['rules'],'Wrought Iron Double Ingot','alekiships:item/cannonball'),
 ('firmaciv:anvil/unfinished_barometer','Unfinished Barometer','заготовка барометра',jar['firmaciv:anvil/unfinished_barometer']['rules'],'Brass Sheet','firmaciv:item/unfinished_barometer'),
 ('firmaciv:anvil/unfinished_nav_clock','Unfinished Nav Clock','заготовка хронометра',jar['firmaciv:anvil/unfinished_nav_clock']['rules'],'Brass Double Sheet','firmaciv:item/unfinished_nav_clock'),
 ('firmaciv:anvil/unfinished_sextant','Unfinished Sextant','заготовка секстанта',jar['firmaciv:anvil/unfinished_sextant']['rules'],'Brass Double Ingot','firmaciv:item/unfinished_sextant'),
 ('waterflasks:anvil/unfinished_iron_flask','Unfinished Iron Flask','заготовка железной фляги',jar['waterflasks:anvil/unfinished_iron_flask']['rules'],'Wrought Iron Sheet','waterflasks:item/unfinished_iron_flask'),
 ('waterflasks:anvil/unfinished_red_steel_flask','Unfinished Red Steel Flask','заготовка фляги из красной стали',jar['waterflasks:anvil/unfinished_red_steel_flask']['rules'],'Red Steel Sheet','waterflasks:item/unfinished_red_steel_flask'),
] + [(f'sns:anvil/metal/horseshoe/{m}', 'Horseshoe', 'подкова', jar[f'sns:anvil/metal/horseshoe/{m}']['rules'], f'{m.replace("_"," ").title()} Rod', f'sns:item/metal/horseshoe/{m}') for m in ['steel','black_steel','red_steel','blue_steel']]

# ---- atlas
cells, index = [], {}
def add(key, im):
    if key in index: return index[key]
    index[key] = len(cells); cells.append(im.resize((16, 16), Image.NEAREST) if im.size != (16, 16) else im); return index[key]
def tint(m, name):
    base = load(f'gtceu:item/material_sets/dull/{name}')
    if base is None: return None
    c = COL[m]; r, g, b = (c >> 16) & 255, (c >> 8) & 255, c & 255
    px = base.load(); out = base.copy(); po = out.load()
    for y in range(base.height):
        for x in range(base.width):
            R, G, B, A = px[x, y]; po[x, y] = (R * r // 255, G * g // 255, B * b // 255, A)
    ov = load(f'gtceu:item/material_sets/dull/{name}_overlay')
    if ov is not None: out.alpha_composite(ov)
    return out
def icon(spec, m=None):
    if not spec: spec = 'tfc:item/metal/ingot/{m}|gt:ingot' if m else None
    if not spec: return -1
    for s in spec.split('|'):
        if s.startswith('gt:'):
            if m is None: continue
            im = tint(m, s[3:])
            if im is not None: return add(f'{s}/{m}', im)
        else:
            k = s.format(m=m)
            im = load(k)
            if im is not None: return add(k, im)
    return icon('tfc:item/metal/ingot/{m}|gt:ingot', m) if m and not spec.startswith('tfc:item/metal/ingot') else -1

missing = []
items = []
for (key, en, ru, grp, metals, idf, rules, inp, cnt, ic) in ITEMS:
    entry = {'key': key, 'en': en, 'ru': ru, 'group': grp, 'rules': rules, 'input': inp, 'count': cnt, 'metals': {}}
    for m in metals:
        i = icon(ic, m)
        entry['metals'][m] = {'id': idf(m), 'icon': i}
    items.append(entry)
other = []
for (rid, en, ru, rules, inp, ic) in OTHER:
    i = icon(ic) if ic else -1
    if ic and i < 0: missing.append(ic)
    other.append({'id': rid, 'en': en, 'ru': ru, 'rules': rules, 'input': inp, 'icon': i})
metals = []
for (k, en, ru, tier, c) in METALS:
    metals.append({'key': k, 'en': en, 'ru': ru, 'tier': tier, 'icon': icon(None, k)})
# step icons from the TFC anvil GUI (32px, bottom row of anvil.png)
gui = load('tfc:gui/anvil')
order = {'punch': 0, 'bend': 1, 'upset': 2, 'shrink': 3, 'hit_light': 4, 'hit_medium': 5, 'hit_hard': 6, 'draw': 7}
COLS = 16
rows = (len(cells) + COLS - 1) // COLS
atlas = Image.new('RGBA', (COLS * 16, rows * 16 + 32), (0, 0, 0, 0))
for i, c in enumerate(cells): atlas.paste(c, ((i % COLS) * 16, (i // COLS) * 16))
steps = Image.new('RGBA', (8 * 32, 32), (0, 0, 0, 0))
for k, i in order.items(): steps.paste(gui.crop((i * 32, 224, i * 32 + 32, 256)), (i * 32, 0))
atlas.save('page/items.png'); steps.save('page/steps.png')
data = {'seed': '-7347267541319917241', 'cols': COLS, 'rows': rows, 'metals': metals, 'items': items, 'other': other,
        'inputs': IN, 'stepIcon': order}
open('page/data.js', 'w').write('window.ANVIL_DATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('cells', len(cells), 'rows', rows, 'missing', missing)
print('no-icon items', [(e['key']) for e in items if any(v['icon'] < 0 for v in e['metals'].values())])
