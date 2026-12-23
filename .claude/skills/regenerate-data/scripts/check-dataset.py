"""Check a regenerated dataset.json, optionally against the one it replaces.

    python3 -I check-dataset.py public/data/0.13.19/dataset.json [old-dataset.json]

Prints:
- items with no icon, and items that carry different icons in different places (both should be empty);
- metals whose menu icon is not the icon of their own ingot;
- families, metals and goal outputs without a Russian name (fix with overrides/names.ru.json);
- with an old dataset: every change outside icon indices, by JSON path (icon indices shift whenever the atlas
  changes, so they are left out; look at the atlas for those).
Exit code 1 when the dataset has iconless or multi-icon items, or names without Russian.
"""
import collections
import json
import sys


def icons_by_item(d):
    seen = collections.defaultdict(set)
    for k, v in d['items'].items():
        seen[k].add(v.get('icon'))
    for r in d['recipes']:
        seen[r['input']['item']].add(r['input'].get('icon'))
        seen[r['output']['item']].add(r['output'].get('icon'))
    for w in d.get('welds', []):
        for i in w['inputs'] + [w['output']]:
            seen[i['item']].add(i.get('icon'))
    return seen


def diff(a, b, path='', out=None):
    out = [] if out is None else out
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            if k not in ('icon', 'icons'):
                diff(a.get(k), b.get(k), f'{path}/{k}', out)
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (x, y) in enumerate(zip(a, b)):
            diff(x, y, f'{path}[{i}]', out)
    elif a != b:
        out.append(f'{path}: {json.dumps(a, ensure_ascii=False)[:90]} -> {json.dumps(b, ensure_ascii=False)[:90]}')
    return out


def main():
    d = json.load(open(sys.argv[1], encoding='utf-8'))
    iconless = sorted(k for k, v in d['items'].items() if 'icon' not in v)
    multi = {k: sorted(v - {None}) for k, v in icons_by_item(d).items() if len(v - {None}) > 1}
    ingots = collections.defaultdict(set)
    for v in d['items'].values():
        if v.get('form') == 'ingot' and v.get('metal'):
            ingots[v['metal']].add(v.get('icon'))
    off = [m['key'] for m in d['metals'] if m['key'] in ingots and m.get('icon') not in ingots[m['key']]]
    print(f'items without an icon ({len(iconless)}):', iconless)
    print(f'items with several icons ({len(multi)}):', multi)
    print(f'metals whose menu icon is not their ingot ({len(off)}):', off)
    no_ru = ([f'family:{f["key"]}' for f in d['families'] if 'ru' not in f['name']]
             + [f'metal:{m["key"]}' for m in d['metals'] if 'ru' not in m['name']]
             + sorted({f'item:{g["output"]["item"]}' for g in d['recipes'] + d['welds'] if 'ru' not in g['output']['name']}))
    print(f'names without Russian ({len(no_ru)}):', no_ru)
    if len(sys.argv) > 2:
        changes = diff(json.load(open(sys.argv[2], encoding='utf-8')), d)
        print(f'changes outside icon indices ({len(changes)}):')
        for line in changes:
            print('  ' + line)
    sys.exit(1 if iconless or multi or no_ru else 0)


main()
