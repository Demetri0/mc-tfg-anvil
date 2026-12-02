import re,os,glob,json
cols={}
# GT java
for f in glob.glob('gtm/out/gregtechceu/gtceu/common/data/materials/*.java'):
    s=open(f).read()
    for m in re.finditer(r'new Builder\(GTCEu\.id\("([a-z0-9_]+)"\)\)(.*?);\n', s, re.S):
        name,body=m.group(1),m.group(2)
        c=re.search(r'\.color\((-?\d+)(?:,\s*(true|false))?\)',body); sc=re.search(r'\.secondaryColor\((-?\d+)\)',body)
        ic=re.search(r'\.iconSet\(MaterialIconSet\.([A-Z_]+)\)',body)
        comps=re.findall(r'\.components\((.*?)\)\s*\n?\s*\.',body,re.S)
        cols[name]={'c':int(c.group(1)) if c else None,'s':int(sc.group(1)) if sc else None,'icon':ic.group(1).lower() if ic else 'dull','src':'gt','avg':'false' not in (c.group(0) if c else ''), 'comp':comps[0] if comps else ''}
# kubejs startup
M=os.path.expanduser('~/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances/TerraFirmaGreg-Modern/minecraft/kubejs/startup_scripts')
for f in glob.glob(M+'/**/*.js',recursive=True):
    s=open(f).read()
    for m in re.finditer(r"event\.create\(\s*['\"](?:tfg:)?([a-z0-9_]+)['\"]\s*\)(.*?)(?=event\.create\(|\n\}|$)", s, re.S):
        name,body=m.group(1),m.group(2)
        c=re.search(r"\.color\(\s*'?(0x[0-9a-fA-F]+|\d+)'?",body); sc=re.search(r"\.secondaryColor\(\s*'?(0x[0-9a-fA-F]+|\d+)'?",body)
        ic=re.search(r"\.iconSet\(\s*GTMaterialIconSet\.(?:getByName\(['\"])?([A-Za-z_]+)",body)
        if c or ic:
            cols[name]={'c':int(c.group(1),0) if c else None,'s':int(sc.group(1),0) if sc else None,'icon':ic.group(1).lower() if ic else 'dull','src':os.path.basename(f)}
    for m in re.finditer(r"GTMaterials\.([A-Za-z]+)\.setMaterialIconSet\(GTMaterialIconSet\.(?:getByName\(['\"])?([A-Za-z_]+)",s):
        n=re.sub(r'(?<!^)(?=[A-Z])','_',m.group(1)).lower()
        cols.setdefault(n,{}); cols[n]['icon_override']=m.group(2).lower()
json.dump(cols,open('matcol.json','w'),indent=0)
need='blue_steel steel wrought_iron red_steel bronze bismuth_bronze black_bronze black_steel copper ultimet vanadium_steel tungsten_carbide ostrum_iodide brass tin zinc lead silver rose_gold sterling_silver cobalt_brass cupronickel invar red_alloy tin_alloy electrum bismuth potin gold iron nickel cobalt aluminium_silicate weak_red_steel weak_blue_steel boron_carbide stainless_steel cast_iron chromium pig_iron high_carbon_steel'.split()
for n in need: print(n, cols.get(n))
