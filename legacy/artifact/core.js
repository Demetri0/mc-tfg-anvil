/* TFC anvil math: per-world recipe targets and the shortest hammering plan. */
(function (root) {
  'use strict';
  const M64 = (1n << 64n) - 1n;
  const u64 = x => x & M64;
  const rotl = (x, k) => u64((x << BigInt(k)) | (x >> BigInt(64 - k)));
  const mix13 = z => {
    z = u64((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
    z = u64((z ^ (z >> 27n)) * 0x94d049bb133111ebn);
    return z ^ (z >> 31n);
  };
  class Xoroshiro {
    constructor(lo, hi) {
      if (lo === 0n && hi === 0n) { lo = 0x9e3779b97f4a7c15n; hi = 0x6a09e667f3bcc909n; }
      this.lo = lo; this.hi = hi;
    }
    nextLong() {
      const l = this.lo; let m = this.hi;
      const n = u64(rotl(u64(l + m), 17) + l);
      m ^= l;
      this.lo = rotl(l, 49) ^ m ^ u64(m << 21n);
      this.hi = rotl(m, 28);
      return n;
    }
    nextInt() { return Number(this.nextLong() & 0xffffffffn); }
    nextBound(bound) { // Lemire, as in XoroshiroRandomSource.nextInt(int)
      const b = BigInt(bound);
      let l = BigInt(this.nextInt()), m = l * b, low = m & 0xffffffffn;
      if (low < b) {
        const t = BigInt(((-bound >>> 0) % bound) >>> 0);
        while (low < t) { l = BigInt(this.nextInt()); m = l * b; low = m & 0xffffffffn; }
      }
      return Number(m >> 32n);
    }
  }
  const fromSeed = seed => {
    const lo = u64(BigInt(seed) ^ 0x6a09e667f3bcc909n);
    const hi = u64(lo + 0x9e3779b97f4a7c15n);
    return new Xoroshiro(mix13(lo), mix13(hi));
  };

  // MD5 (RFC 1321) over UTF-8 bytes; returns 16 bytes
  function md5(str) {
    const msg = new TextEncoder().encode(str), len = msg.length;
    const n = (((len + 8) >> 6) + 1) * 16, w = new Int32Array(n);
    for (let i = 0; i < len; i++) w[i >> 2] |= msg[i] << ((i % 4) * 8);
    w[len >> 2] |= 0x80 << ((len % 4) * 8);
    w[n - 2] = len * 8;
    const K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    for (let o = 0; o < n; o += 16) {
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        const s = S[(i >> 4) * 4 + (i % 4)];
        const x = (A + F + K[i] + w[o + g]) | 0;
        A = D; D = C; C = B; B = (B + ((x << s) | (x >>> (32 - s)))) | 0;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    const out = new Uint8Array(16);
    [a0, b0, c0, d0].forEach((v, i) => { for (let k = 0; k < 4; k++) out[i * 4 + k] = (v >>> (8 * k)) & 255; });
    return out;
  }
  const be64 = (b, o) => { let v = 0n; for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(b[o + i]); return v; };

  // target = 40 + Xoroshiro(seed).forkPositional().fromHashOf(recipeId).nextInt(74)
  function target(seed, id) {
    const r = fromSeed(seed);
    const fLo = r.nextLong(), fHi = r.nextLong();
    const h = md5(id);
    return 40 + new Xoroshiro(fLo ^ be64(h, 0), fHi ^ be64(h, 8)).nextBound(74);
  }

  const STEPS = [
    { id: 'hit_light', v: -3 }, { id: 'hit_medium', v: -6 }, { id: 'hit_hard', v: -9 }, { id: 'draw', v: -15 },
    { id: 'punch', v: 2 }, { id: 'bend', v: 7 }, { id: 'upset', v: 13 }, { id: 'shrink', v: 16 }
  ];
  const LIMIT = 150;
  // rule "type_order": type is hit|draw|punch|bend|upset|shrink, order last|second_last|third_last|not_last|any
  function parseRule(r) {
    const m = /^(hit|draw|punch|bend|upset|shrink)_(last|second_last|third_last|not_last|any)$/.exec(r);
    return m && { type: m[1], order: m[2] };
  }
  const isType = (s, type) => s >= 0 && (type === 'hit' ? s <= 2 : STEPS[s].id === type);
  function ruleOk(rule, l1, l2, l3) { // l1 = last, l2 = second last, l3 = third last; -1 = none
    switch (rule.order) {
      case 'last': return isType(l1, rule.type);
      case 'second_last': return isType(l2, rule.type);
      case 'third_last': return isType(l3, rule.type);
      case 'not_last': return isType(l2, rule.type) || isType(l3, rule.type);
      default: return isType(l1, rule.type) || isType(l2, rule.type) || isType(l3, rule.type);
    }
  }
  // Fewest hits from work `start` to `goal` with all rules met by the last three; ties broken by fewest switches.
  function solve(goal, rules, start) {
    start = start || 0;
    const R = rules.map(parseRule).filter(Boolean);
    const key = (w, a, b) => (w * 9 + a + 1) * 9 + b + 1; // a = last, b = second last
    const dist = new Map(), prev = new Map();
    let frontier = [[start, -1, -1]];
    dist.set(key(start, -1, -1), [0, 0]);
    const better = (x, y) => !y || x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
    let best = null;
    for (let depth = 0; depth < 64 && frontier.length && !best; depth++) {
      const next = new Map();
      for (const [w, a, b] of frontier) {
        const d = dist.get(key(w, a, b));
        for (let s = 0; s < 8; s++) {
          const v = STEPS[s].v;
          if (a < 0 && w === 0 && v < 0) continue; // the anvil refuses a negative first step at 0
          const nw = w + v;
          if (nw < 0 || nw > LIMIT) continue; // the item would be destroyed
          const nd = [d[0] + 1, d[1] + (s === a ? 0 : 1)];
          const done = nw === goal && R.every(r => ruleOk(r, s, a, b));
          const k = key(nw, s, a);
          if (done) {
            if (!best || better(nd, best.d)) best = { d: nd, k, from: key(w, a, b), s };
            continue;
          }
          if (better(nd, dist.get(k)) && !(dist.has(k) && dist.get(k)[0] < nd[0])) {
            dist.set(k, nd); prev.set(k, [key(w, a, b), s]); next.set(k, [nw, s, a]);
          }
        }
      }
      frontier = [...next.values()];
    }
    if (!best) return null;
    const seq = [best.s];
    let k = best.from;
    while (prev.has(k)) { const [p, s] = prev.get(k); seq.unshift(s); k = p; }
    return seq.map(s => STEPS[s].id);
  }
  root.ANVIL = { target, solve, STEPS, LIMIT, parseRule, md5 };
})(typeof window !== 'undefined' ? window : globalThis);
