/**
 * Fuzzy item search. A query word matches a word: exact (100) > another form of the same Russian word (95,
 * Cyrillic only: стержни/стержень, медный/медь) > prefix (80) > substring (60) > joined-words substring (50) >
 * small typo, whole word (45) or a word's start (40) > letters in order within a word starting with the same
 * letter (20). A single query word may also be the initials of a name (90): "rib" finds "Refined Iron Bloom".
 * matchDoc weighs where the words matched and how much of a name they cover.
 */

const norm = (x: string): string => x.toLowerCase().replace(/ё/g, 'е')
const words = (x: string): string[] =>
  norm(x)
    .split(/[^a-zа-я0-9]+/)
    .filter(Boolean)

/** Edit distance where swapping two neighbouring letters is one edit (optimal string alignment); > max = max + 1. */
function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        cur[j] = Math.min(cur[j]!, before[j - 2]! + 1)
      best = Math.min(best, cur[j]!)
    }
    if (best > max) return max + 1
    before = prev
    prev = cur
  }
  return prev[b.length]!
}

const CYRILLIC = /[а-я]/
const ADJ_ENDINGS = [
  'ого',
  'его',
  'ому',
  'ему',
  'ыми',
  'ими',
  'ая',
  'яя',
  'ое',
  'ее',
  'ые',
  'ие',
  'ый',
  'ий',
  'ой',
  'ую',
  'юю',
]
// longest first: plural and case endings, then the single letters
const NOUN_ENDINGS = [
  'ами',
  'ями',
  'ей',
  'ов',
  'ев',
  'ам',
  'ям',
  'ах',
  'ях',
  'ом',
  'ем',
  'ь',
  'о',
  'а',
  'я',
  'е',
  'ы',
  'и',
  'у',
  'ю',
]
const cut = (w: string, ends: string[]) => {
  const e = ends.find((x) => w.endsWith(x) && w.length - x.length >= 3)
  return e ? w.slice(0, -e.length) : null
}
/**
 * A crude Russian stem so that a material adjective meets its noun: медный/медь → мед, железная/железо →
 * желез, бронзовая/бронза → бронз, оловянный/олово → олов, стальной/сталь → стал.
 */
export function ruStem(w: string): string {
  return ruStems(w)[0]!
}

/** the stem without a fleeting о/е before its last consonant: слиток → слитк, стержен → стержн, свинец → свинц */
const fleeting = (s: string): string | null => {
  const m = /^(.*[^аеиоуыэюя])[ое]([^аеиоуыэюяьй])$/.exec(s)
  return m && m[1]!.length >= 2 ? m[1]! + m[2]! : null
}

/**
 * The stems a Russian word may share with another form of itself: ruStem's, the one without a fleeting vowel
 * (слитки/слиток), and for an adjective the root before its suffix (латунный → латун, like латунь). Two words
 * are forms of one word when their stems meet. A non-Cyrillic word is its own only stem.
 */
export function ruStems(w: string): string[] {
  if (!CYRILLIC.test(w)) return [w]
  const out: string[] = []
  const add = (x: string | null) => {
    if (x && x.length >= 3 && !out.includes(x)) out.push(x)
  }
  const soft = (x: string) => (x.length > 3 ? x.replace(/ь$/, '') : x)
  const adj = cut(w, ADJ_ENDINGS)
  if (adj !== null) {
    // adjective-forming suffixes: медн-, железн-, бронзов-, оловянн-, серебрян-
    const base = adj.replace(/(?:янн|енн|ян|ан|нн|н|ов|ев)$/, '')
    add(soft(base.length >= 3 ? base : adj))
    add(adj.replace(/нн$/, 'н').replace(/(?:ов|ев)$/, '')) // латунн → латун, свинцов → свинц
    add(fleeting(adj))
  }
  const noun = soft(cut(w, NOUN_ENDINGS) ?? w)
  add(noun)
  add(fleeting(noun))
  if (!out.length) out.push(w)
  return out
}

const sameWord = (t: string, w: string): boolean => {
  if (!CYRILLIC.test(t) || !CYRILLIC.test(w)) return false
  const ws = ruStems(w)
  return ruStems(t).some((x) => ws.includes(x))
}

const subseq = (t: string, w: string): boolean => {
  let i = 0
  for (const c of w) if (c === t[i]) i++
  return i === t.length
}

function tokenScore(t: string, ws: string[], joined: string): number {
  let best = 0
  for (const w of ws) {
    if (w === t) return 100
    if (sameWord(t, w)) best = Math.max(best, 95)
    else if (w.startsWith(t)) best = Math.max(best, 80)
    else if (w.includes(t)) best = Math.max(best, 60)
    else {
      const max = t.length >= 8 ? 2 : t.length >= 4 ? 1 : 0
      if (max && lev(t, w, max) <= max) best = Math.max(best, 45)
      else if (max && lev(t, w.slice(0, t.length + max), max) <= max) best = Math.max(best, 40)
      else if (t.length >= 3 && t[0] === w[0] && subseq(t, w)) best = Math.max(best, 20)
    }
  }
  if (!best && joined.includes(t)) best = 50
  return best
}

/**
 * One searchable item. `metals`, `items` and `inputs` are aligned with the item's options (one per metal it is made
 * of): a query word that matches one option's words more than the others' picks that option.
 */
export interface SearchDoc {
  /** the item's own names (a family's, every locale) */
  names: string[]
  /** names of each option's metal (every locale) */
  metals: string[][]
  /** each option's in-game names: "Оголовье топора (Медь)", "Медные прутья" */
  items?: string[][]
  /** each option's input names: "Купроникель (Слиток)" */
  inputs?: string[][]
  /** weak words shared by every option: the family key, the recipe id */
  extra: string[]
}

export interface DocMatch {
  /** 0 = no match; higher is better */
  score: number
  /** index of the option the query points to, -1 when it points to none (or to all alike) */
  metal: number
  /** every query word matched a word whole, in another form or as its start, in a name or a metal */
  strong: boolean
}

const METAL_WEIGHT = 0.9
const ITEM_WEIGHT = 0.95
const EXTRA_WEIGHT = 0.5
/** at most this much for naming a metal whole, by the share of its name's words named */
const METAL_WHOLE = 20
/** a prefix match in a metal name (80 × 0.9) still counts as strong */
const STRONG = 72

/**
 * Rank a whole item. Every query word must match its names, an option's in-game names, metal or inputs, or its
 * extra words (in that order of weight). On top: a name equal to the query (+60), a name starting with it (+30),
 * and the share of a name's words the query covers (up to +30), so "rod" puts "Rod" above "Long Rod".
 */
export function matchDoc(query: string, doc: SearchDoc): DocMatch {
  const ts = words(query)
  if (!ts.length) return { score: 1, metal: -1, strong: false }
  const names = doc.names.filter(Boolean)
  const nameWs = names.flatMap(words)
  const nameJoined = nameWs.join('')
  const n = doc.metals.length
  const optionWs = (lists: string[][] | undefined) =>
    Array.from({ length: n }, (_, i) => (lists?.[i] ?? []).filter(Boolean).flatMap(words))
  const metalWs = optionWs(doc.metals)
  const itemWs = optionWs(doc.items)
  const inputWs = optionWs(doc.inputs)
  const extraWs = doc.extra.flatMap(words)
  const extraJoined = extraWs.join('')
  const perOption = doc.metals.map(() => 0)
  const score = (t: string, ws: string[]) => (ws.length ? tokenScore(t, ws, ws.join('')) : 0)

  let total = 0
  let inName = false
  let strong = true
  for (const t of ts) {
    const nm = tokenScore(t, nameWs, nameJoined)
    const items = itemWs.map((ws) => score(t, ws) * ITEM_WEIGHT)
    const opts = metalWs.map((ws, i) =>
      Math.max(score(t, ws) * METAL_WEIGHT, items[i]!, score(t, inputWs[i]!) * EXTRA_WEIGHT),
    )
    const e = tokenScore(t, extraWs, extraJoined) * EXTRA_WEIGHT
    const best = Math.max(nm, ...opts, e)
    if (!best) {
      // a single word may be the initials of a name: "rib" → "Refined Iron Bloom"
      const q = ts.length === 1 && t.length >= 2 ? t : ''
      if (
        q &&
        names.some(
          (x) =>
            words(x).length >= 2 &&
            words(x)
              .map((w) => w[0])
              .join('')
              .startsWith(q),
        )
      )
        return { score: 90, metal: -1, strong: true }
      return { score: 0, metal: -1, strong: false }
    }
    if (nm === best || items.includes(best)) inName = true
    if (best < STRONG) strong = false
    opts.forEach((s, i) => (perOption[i]! += s))
    total += best
  }

  // a metal named whole beats one the query names only in part: "железо" is Iron before Wrought Iron
  metalWs.forEach((ws, i) => {
    if (!ws.length) return
    const named = ws.filter((w) => ts.some((t) => tokenScore(t, [w], w) >= 95)).length
    if (named) perOption[i]! += (METAL_WHOLE * named) / ws.length
  })
  const top = Math.max(0, ...perOption)
  // an option only when it stands out: words every option shares ("оголовье топора") leave the choice open
  const metal = top > 0 && top > Math.min(...perOption) ? perOption.indexOf(top) : -1

  if (inName) {
    const own = metal >= 0 ? [doc.items?.[metal] ?? []] : (doc.items ?? [])
    let bonus = 0
    for (const name of [...names, ...own.flat().filter(Boolean)]) {
      const ws = words(name)
      if (!ws.length) continue
      // how much of the name the query covers, each word by how well it matched: "нож" covers "Поножи" weakly
      const covered =
        ws.reduce((sum, w) => sum + Math.max(0, ...ts.map((t) => tokenScore(t, [w], w))) / 100, 0) / ws.length
      // the name is the query, or starts with it, word by word and in any form: "пластины" is "Пластина (лист)"
      const lead = ts.every((t, k) => !!ws[k] && tokenScore(t, [ws[k]!], ws[k]!) >= 95)
      bonus = Math.max(bonus, (lead ? (ws.length === ts.length ? 60 : 30) : 0) + 30 * covered)
    }
    total += bonus
  }

  // the chosen option's metal bonus counts in the score too, so items of the metal named whole come first
  if (metal >= 0 && metalWs[metal]!.length) {
    const ws = metalWs[metal]!
    total += (METAL_WHOLE * ws.filter((w) => ts.some((t) => tokenScore(t, [w], w) >= 95)).length) / ws.length
  }
  return { score: total, metal, strong }
}

const EN_KEYS = "`qwertyuiop[]asdfghjkl;'zxcvbnm,."
const RU_KEYS = 'ёйцукенгшщзхъфывапролджэячсмитьбю'
/**
 * The query as if typed on the other keyboard layout, QWERTY ↔ ЙЦУКЕН: "njgjh" → "топор", "сщззук" → "copper".
 * Only a query wholly in one layout's letters converts; otherwise null.
 */
export function otherLayout(query: string): string | null {
  const q = query.toLowerCase()
  const swap = (from: string, to: string) =>
    [...q].every((c) => c === ' ' || from.includes(c))
      ? [...q].map((c) => (c === ' ' ? c : to[from.indexOf(c)])).join('')
      : null
  const out = /[a-z]/.test(q) ? swap(EN_KEYS, RU_KEYS) : /[а-яё]/.test(q) ? swap(RU_KEYS, EN_KEYS) : null
  return out && out !== q ? out : null
}

/** The query is this name, word by word and in any form of each word: "кованое железо" is "Кованое железо". */
export function isNameOf(query: string, name: string): boolean {
  const ts = words(query)
  const ws = words(name)
  return ts.length > 0 && ts.length === ws.length && ts.every((t, k) => tokenScore(t, [ws[k]!], ws[k]!) >= 95)
}
