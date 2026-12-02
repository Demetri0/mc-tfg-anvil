global.window = global; 
require('./page/data.js'); require('./page/core.js');
const A = window.AnvilCore || window.ANVIL_CORE || Object.values(window).find(v => v && v.solve && v.target);
const D = window.ANVIL_DATA; let n=0, bad=[];
const all = [];
D.items.forEach(it => Object.values(it.metals).forEach(e => all.push([e.id, it.rules])));
D.other.forEach(o => all.push([o.id, o.rules]));
for (const [id, rules] of all) {
  n++; const t = A.target(D.seed, id); const r = A.solve(t, rules);
  if (!r || !r.length) bad.push(id + ' ' + rules.join(','));
}
console.log('checked', n, 'unsolved', bad.length, bad.slice(0, 10));
const sw = 'tfc:anvil/wrought_iron_sword_blade'; console.log(sw, A.target(D.seed, sw));
