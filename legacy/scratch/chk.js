
(() => {
  'use strict';
  const D = window.ANVIL_DATA, A = window.ANVIL;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STEP = {
    hit_light: ['Light Hit', 'лёгкий удар'], hit_medium: ['Medium Hit', 'средний удар'], hit_hard: ['Heavy Hit', 'сильный удар'],
    draw: ['Draw', 'вытяжка'], punch: ['Punch', 'пробивка'], bend: ['Bend', 'гибка'], upset: ['Upset', 'осадка'], shrink: ['Shrink', 'сжатие']
  };
  const TYPE = { hit: ['Hit', 'любой удар'], draw: STEP.draw, punch: STEP.punch, bend: STEP.bend, upset: STEP.upset, shrink: STEP.shrink };
  const ORDER = { last: 'последним', second_last: 'предпоследним', third_last: 'третьим с конца', not_last: '2-м или 3-м с конца', any: 'среди последних трёх' };
  const VAL = Object.fromEntries(A.STEPS.map(s => [s.id, s.v]));
  const GROUPS = [['tool', 'Инструменты'], ['armor', 'Броня'], ['part', 'Детали'], ['other', 'Прочее']];
  const TFGM1 = D.seed;

  const store = {
    get(k) { try { return localStorage.getItem('anvil:' + k) } catch (e) { return null } },
    set(k, v) { try { localStorage.setItem('anvil:' + k, v) } catch (e) {} }
  };
  const state = {
    group: store.get('group') || 'tool', metal: store.get('metal') || 'copper', q: '',
    sel: store.get('sel') || 'item:pickaxe_head', done: 0, seed: null
  };

  // icons
  const icoStyle = (i, px) => i < 0 ? '' :
    `background-image:url(items.png);background-size:${D.cols * px}px auto;background-position:-${(i % D.cols) * px}px -${Math.floor(i / D.cols) * px}px`;
  const ico = (i, cls, px) => `<span class="ico ${cls || ''}${i < 0 ? ' none' : ''}" style="${icoStyle(i, px || 32)}" aria-hidden="true"></span>`;
  const stepIco = (id, px) => {
    px = px || 32; const i = D.stepIcon[id];
    return `<span class="ico" style="width:${px}px;height:${px}px;background-image:url(steps.png);background-size:${8 * px}px ${px}px;background-position:-${i * px}px 0" aria-hidden="true"></span>`;
  };
  const typeIco = (t, px) => stepIco(t === 'hit' ? 'hit_medium' : t, px);

  // seed: an integer (signed 64-bit) or any text, hashed like Minecraft's String.hashCode
  function parseSeed(s) {
    s = s.trim();
    if (!s) return null;
    if (/^-?\d+$/.test(s)) {
      const v = BigInt(s);
      if (v >= -(1n << 63n) && v < (1n << 63n)) return { v, text: false };
    }
    let h = 0;
    for (const ch of s) { for (let k = 0; k < ch.length; k++) h = (Math.imul(31, h) + ch.charCodeAt(k)) | 0; }
    return { v: BigInt(h), text: true };
  }
  function setSeed(text, save) {
    const p = parseSeed(text);
    $('seed').setAttribute('aria-invalid', p ? 'false' : 'true');
    $('seed-hint').textContent = !p ? 'Введите число или текст сида' : p.text ? `Текстовый сид → ${p.v}` : (text.trim() === TFGM1 ? 'Сид мира TFGM1' : 'Свой сид');
    if (!p) return;
    state.seed = p.v; state.done = 0;
    if (save) store.set('seed', text.trim());
    render();
  }

  // recipe selection
  function current() {
    const [kind, key] = state.sel.split(':').length > 1 ? [state.sel.slice(0, state.sel.indexOf(':')), state.sel.slice(state.sel.indexOf(':') + 1)] : ['', ''];
    if (kind === 'item') {
      const it = D.items.find(x => x.key === key);
      if (!it) return null;
      const m = it.metals[state.metal] ? state.metal : Object.keys(it.metals)[0];
      const md = D.metals.find(x => x.key === m);
      const e = it.metals[m];
      return { id: e.id, icon: e.icon, en: e.en, ru: `${it.ru}, ${md.ru}`,
        rules: it.rules, input: e.in, inputRu: e.inRu, count: e.count, tier: e.tier };
    }
    if (kind === 'other') {
      const o = D.other.find(x => x.id === key);
      return o && { id: o.id, icon: o.icon, en: o.en, ru: o.ru, rules: o.rules, input: o.input, count: o.count || 1, tier: o.tier };
    }
    if (kind === 'custom') {
      try { const c = JSON.parse(store.get('custom') || 'null'); return c && { ...c, icon: -1, en: 'Свой рецепт', ru: '', input: '' }; } catch (e) { return null; }
    }
    return null;
  }

  // Same filter as the grid: search text, and the selected metal when that tab offers it.
  function countFor(group, q) {
    if (group === 'other') return ranked(D.other, q, oFields).length;
    const useMetal = metalsFor(group).some(m => m.key === state.metal);
    return ranked(D.items.filter(i => i.group === group && (!useMetal || i.metals[state.metal])), q, iFields).length;
  }
  function renderTabs() {
    const q = state.q.trim().toLowerCase();
    $('tabs').innerHTML = GROUPS.map(([k, n]) => {
      const c = countFor(k, q);
      return `<button class="tab${c ? '' : ' zero'}" role="tab" type="button" data-g="${k}" aria-selected="${state.group === k}">${n}<span class="n">${c}</span></button>`;
    }).join('');
  }
  function metalsFor(group) {
    const set = new Set();
    D.items.filter(i => i.group === group).forEach(i => Object.keys(i.metals).forEach(m => set.add(m)));
    return D.metals.filter(m => set.has(m.key));
  }
  function renderMetals() {
    const box = $('metals');
    if (state.group === 'other') { box.hidden = true; return; }
    box.hidden = false;
    const ms = metalsFor(state.group);
    if (!ms.some(m => m.key === state.metal)) state.metal = ms[0].key;
    box.innerHTML = ms.map(m => `<button class="metal" type="button" data-m="${m.key}" aria-pressed="${state.metal === m.key}" title="${esc(m.ru)}">${ico(m.icon, 'sm', 20)}${esc(m.en)} <span class="t">T${m.tier}</span></button>`).join('');
  }
  // Fuzzy search: every query word must match some word of the item's names (exact, prefix,
  // substring, a small typo, or its letters in order within one word starting with the same
  // letter); a query typed without spaces may also span words. 0 = no match, higher is better.
  const norm = x => String(x || '').toLowerCase().replace(/ё/g, 'е');
  const words = x => norm(x).split(/[^a-zа-я0-9]+/).filter(Boolean);
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        best = Math.min(best, cur[j]);
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  const subseq = (t, w) => { let i = 0; for (const c of w) if (c === t[i]) i++; return i === t.length; };
  function tokenScore(t, ws, joined) {
    let best = 0;
    for (const w of ws) {
      if (w === t) return 100;
      if (w.startsWith(t)) best = Math.max(best, 80);
      else if (w.includes(t)) best = Math.max(best, 60);
      else {
        const max = t.length >= 8 ? 2 : t.length >= 4 ? 1 : 0;
        if (max && lev(t, w.slice(0, t.length + max), max) <= max) best = Math.max(best, 45);
        else if (max && lev(t, w, max) <= max) best = Math.max(best, 40);
        else if (t.length >= 3 && t[0] === w[0] && subseq(t, w)) best = Math.max(best, 20);
      }
    }
    if (!best && joined.includes(t)) best = 50;
    return best;
  }
  function score(q, ...fields) {
    const ts = words(q);
    if (!ts.length) return 1;
    // Initials: "rib" finds Refined Iron Bloom, "кп" finds "кирка ...".
    if (ts.length === 1 && ts[0].length >= 2) {
      const ini = fields.map(f => words(f).map(w => w[0]).join(''));
      if (ini.some(x => x.length >= 2 && x.startsWith(ts[0]))) return 90;
    }
    const ws = fields.flatMap(words), joined = ws.join('');
    let total = 0;
    for (const t of ts) { const sc = tokenScore(t, ws, joined); if (!sc) return 0; total += sc; }
    return total;
  }
  // Keep items that match, best first; without a query keep the original order.
  const ranked = (list, q, fields) => {
    if (!words(q).length) return list;
    return list.map((x, i) => [x, score(q, ...fields(x)), i]).filter(e => e[1] > 0)
      .sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(e => e[0]);
  };
  const oFields = o => [o.en, o.ru, o.id, o.input || ''], iFields = i => [i.en, i.ru, i.key];
  function renderGrid() {
    const q = state.q.trim().toLowerCase();
    let html = '';
    if (state.group === 'other') {
      html = ranked(D.other, q, oFields).map(o =>
        `<button class="item" type="button" data-sel="other:${esc(o.id)}" aria-pressed="${state.sel === 'other:' + o.id}">${ico(o.icon)}<span class="nm">${esc(o.en)}<small>${esc(o.ru)}${o.input ? ' · из: ' + esc(o.input) : ''}${o.count > 1 ? ' · ×' + o.count : ''}</small></span></button>`).join('');
    } else {
      html = ranked(D.items.filter(i => i.group === state.group && i.metals[state.metal]), q, iFields).map(i => {
        const e = i.metals[state.metal];
        return `<button class="item" type="button" data-sel="item:${i.key}" aria-pressed="${state.sel === 'item:' + i.key}">${ico(e.icon)}<span class="nm">${esc(i.en)}${e.count > 1 ? ' ×' + e.count : ''}<small>${esc(i.ru)} · из: ${esc(e.inRu)}</small></span></button>`;
      }).join('');
    }
    $('grid').innerHTML = html || '<div class="empty">Ничего не нашлось. Попробуйте другую вкладку или металл.</div>';
  }

  const sg = v => (v > 0 ? '+' : '−') + Math.abs(v);
  function simulate(seq, n) { let w = 0; for (let i = 0; i < n; i++) w += VAL[seq[i]]; return w; }
  function renderCard() {
    const r = current(), card = $('card');
    if (!r || state.seed === null) { card.innerHTML = '<p class="note">Выберите предмет в списке ниже.</p>'; return; }
    const goal = A.target(state.seed, r.id);
    const seq = A.solve(goal, r.rules);
    const rules = r.rules.map(A.parseRule).filter(Boolean);
    const pct = v => (v / A.LIMIT * 100).toFixed(2) + '%';
    let cur = seq ? simulate(seq, state.done) : 0;

    let planHtml = '<p class="note err">Не удалось найти порядок ударов для этих правил.</p>';
    if (seq) {
      // Repeated steps collapse into one chip, so the whole plan reads as a few numbers.
      const groups = [];
      seq.forEach((st, i) => {
        const g = groups[groups.length - 1];
        if (g && g.s === st) g.n++; else groups.push({ s: st, start: i, n: 1 });
      });
      planHtml = `<div class="seq">${groups.map((g, k) => {
        const v = VAL[g.s], end = g.start + g.n, done = state.done >= end;
        const dots = g.n > 1 ? `<span class="dots">${Array.from({ length: g.n }, (_, j) => `<span class="dot${state.done > g.start + j ? ' on' : ''}"></span>`).join('')}</span>` : '';
        return `${k ? '<span class="sep" aria-hidden="true">›</span>' : ''}<button class="chip ${v < 0 ? 'neg' : 'pos'}${done ? ' done' : ''}" type="button" data-g0="${g.start}" data-gn="${g.n}" title="${STEP[g.s][0]} ${sg(v)}${g.n > 1 ? ' ×' + g.n : ''}">${stepIco(g.s, 26)}<span class="v">${sg(v)}</span>${g.n > 1 ? `<span class="x">×${g.n}</span>` : ''}${dots}</button>`;
      }).join('')}</div>
      <div class="progress"><span>${state.done ? `Сделано ${state.done} из ${seq.length}, работа ${cur}` : 'Нажимайте на плитку после каждого удара — отметки идут по порядку'}</span>${state.done ? '<button class="btn" type="button" id="reset-done">Сброс</button>' : ''}</div>`;
    }
    const tail = seq ? seq.slice(-3).reverse() : [];
    card.innerHTML = `
      <div class="what">${ico(r.icon, 'lg', 48)}<div class="nm"><div class="title">${esc(r.en)}${r.count > 1 ? ' ×' + r.count : ''}</div>
        <div class="sub">${r.ru ? esc(r.ru) : ''}${r.input ? `${r.ru ? ' · ' : ''}из: ${esc(r.input)}` : ''}${r.tier ? ` · наковальня T${r.tier}+` : ''}</div></div></div>
      <div class="target">
        <h2>Цель</h2>
        <div class="num"><b>${goal}</b><span>из 150 · зелёная метка на наковальне</span></div>
        <div class="scale" role="img" aria-label="Цель ${goal} из 150">
          <div class="mk goal" style="left:${pct(goal)}"></div>
          ${state.done ? `<div class="mk cur" style="left:${pct(cur)}"><span>${cur}</span></div>` : ''}
          <div class="ticks"><span>0</span><span>75</span><span>150</span></div>
        </div>
      </div>
      <div class="rules"><h2>Правила</h2>${rules.map(rl => {
        const ok = seq && ruleOkTail(rl, tail);
        return `<div class="rule${ok ? ' ok' : ''}">${typeIco(rl.type, 24)}<span>${TYPE[rl.type][0]} <span class="ru">(${TYPE[rl.type][1]})</span></span><span class="ord">${ORDER[rl.order]}</span></div>`;
      }).join('') || '<p class="note">Без правил</p>'}</div>
      <div class="plan"><div class="plan-head"><h2>Порядок ударов</h2>${seq ? `<span><b>${seq.length}</b> ${plural(seq.length)}</span>` : ''}</div>${planHtml}
</div>
      <div class="rid"><code>${esc(r.id)}</code><button type="button" id="copy-id">копировать</button></div>`;
  }
  function ruleOkTail(rl, tail) {
    const t = s => s && (rl.type === 'hit' ? s.startsWith('hit_') : s === rl.type);
    const [a, b, c] = tail;
    return { last: t(a), second_last: t(b), third_last: t(c), not_last: t(b) || t(c), any: t(a) || t(b) || t(c) }[rl.order];
  }
  const plural = n => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? 'удар' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'удара' : 'ударов'; };

  function render() { renderMetals(); renderTabs(); renderGrid(); renderCard(); }

  // custom recipe rule pickers
  function renderCustom() {
    let c = null; try { c = JSON.parse(store.get('custom') || 'null'); } catch (e) {}
    $('c-id').value = c ? c.id : '';
    const rules = (c && c.rules) || [];
    $('c-rules').innerHTML = [0, 1, 2].map(i => {
      const p = rules[i] ? A.parseRule(rules[i]) : null;
      return `<select id="c-t${i}" aria-label="Тип ${i + 1}"><option value="">—</option>${Object.keys(TYPE).map(t => `<option value="${t}"${p && p.type === t ? ' selected' : ''}>${TYPE[t][0]}</option>`).join('')}</select>
        <select id="c-o${i}" aria-label="Порядок ${i + 1}">${Object.keys(ORDER).map(o => `<option value="${o}"${p && p.order === o ? ' selected' : ''}>${ORDER[o]}</option>`).join('')}</select>`;
    }).join('<span class="ru">·</span>');
  }
  $('c-go').addEventListener('click', () => {
    const id = $('c-id').value.trim();
    if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id)) { $('c-id').setAttribute('aria-invalid', 'true'); $('c-id').focus(); return; }
    $('c-id').removeAttribute('aria-invalid');
    const rules = [0, 1, 2].map(i => $('c-t' + i).value && `${$('c-t' + i).value}_${$('c-o' + i).value}`).filter(Boolean);
    store.set('custom', JSON.stringify({ id, rules }));
    state.sel = 'custom:'; state.done = 0; store.set('sel', state.sel); render();
  });

  // events
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.g) { state.group = t.dataset.g; store.set('group', state.group); render(); }
    else if (t.dataset.m) { state.metal = t.dataset.m; store.set('metal', state.metal); state.done = 0; render(); }
    else if (t.dataset.sel) {
      state.sel = t.dataset.sel; store.set('sel', state.sel); state.done = 0; renderGrid(); renderCard();
      const top = $('card').getBoundingClientRect().top;
      if (top < 0) $('card').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
    else if (t.dataset.g0 !== undefined) {
      // Each click marks one more hit of this chip; clicking a finished chip undoes it and everything after.
      const g0 = +t.dataset.g0, end = g0 + +t.dataset.gn;
      state.done = state.done >= end ? g0 : Math.max(state.done, g0) + 1; renderCard();
    }
    else if (t.id === 'reset-done') { state.done = 0; renderCard(); }
    else if (t.id === 'seed-reset') { $('seed').value = TFGM1; setSeed(TFGM1, true); }
    else if (t.id === 'copy-id') {
      const code = t.previousElementSibling, txt = code.textContent;
      const sel = () => { const r = document.createRange(); r.selectNodeContents(code); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
      try { navigator.clipboard.writeText(txt).then(() => { t.textContent = 'скопировано'; setTimeout(() => t.textContent = 'копировать', 1200); }, sel); } catch (err) { sel(); }
    }
  });
  $('q').addEventListener('input', e => { state.q = e.target.value; renderTabs(); renderGrid(); });
  $('seed').addEventListener('input', e => setSeed(e.target.value, true));

  const saved = store.get('seed') || TFGM1;
  $('seed').value = saved;
  renderCustom();
  setSeed(saved, false);
})();
