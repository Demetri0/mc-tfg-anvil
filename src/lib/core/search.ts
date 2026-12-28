/**
 * Fuzzy item search. A query word matches a word: exact (100) > another form of the same Russian word (95,
 * Cyrillic only: стержни/стержень, медный/медь) > prefix (80) > substring (60) > joined-words substring (50) >
 * small typo, whole word (45) or a word's start (40) > letters in order within a word starting with the same
 * letter (20). A single query word may also be the initials of a name (90): "rib" finds "Refined Iron Bloom".
 * matchDoc weighs where the words matched and how much of a name they cover.
 */

/** Lower case, ё as е: the one spelling every comparison in search uses. */
export const normalize = (x: string): string => x.toLowerCase().replace(/ё/g, 'е')
/** The one tokeniser: the normalised runs of Latin letters, Cyrillic letters and digits ("кирка,медь" is two words). */
export const words = (x: string): string[] =>
  normalize(x)
    .split(/[^a-zа-я0-9]+/)
    .filter(Boolean)

/**
 * The words of a text with what was typed: `word` is the normalised word (as `words` gives it), `raw` the letters
 * as written (case and ё kept). `fragment` marks a one-letter piece glued to the word before it by punctuation
 * (the s of "Prospector's"), which a person did not type as a word.
 */
export function tokens(x: string): { word: string; raw: string; fragment: boolean }[] {
  return [...x.matchAll(/[a-zа-яё0-9]+/giu)].map((m) => ({
    word: normalize(m[0]),
    raw: m[0],
    // the "s" of "Prospector's": one letter right after an apostrophe, not a word the user typed
    fragment: m[0].length === 1 && /['’ʼ]/.test(x[m.index - 1] ?? ''),
  }))
}

/** How many words a title has for ties between equal rows: whitespace-separated, so "Prospector's Pick Head" is 3. */
export const titleLength = (title: string): number => title.trim().split(/\s+/).length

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
  'ых',
  'их',
  'ым',
  'им',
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
/** the stem without a fleeting о/е before its last consonant: слиток → слитк, стержен → стержн, свинец → свинц */
const fleeting = (s: string): string | null => {
  const m = /^(.*[^аеиоуыэюя])[ое]([^аеиоуыэюяьй])$/.exec(s)
  return m && m[1]!.length >= 2 ? m[1]! + m[2]! : null
}

/**
 * The stems a Russian word may share with another form of itself. The first is a crude stem so that a material
 * adjective meets its noun (медный/медь → мед, железная/железо → желез, стальной/сталь → стал); then the one
 * without a fleeting vowel (слитки/слиток), and for an adjective the root before its suffix (латунный → латун, like латунь). Two words
 * are forms of one word when their stems meet. A non-Cyrillic word is its own only stem.
 */
const stemCache = new Map<string, string[]>()
export function ruStems(w: string): string[] {
  let c = stemCache.get(w)
  if (!c) stemCache.set(w, (c = ruStemsRaw(w)))
  return c
}
function ruStemsRaw(w: string): string[] {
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

/** the score of one query word against one word, memoised: the index has a few hundred distinct words */
const pairCache = new Map<string, Map<string, number>>()
function wordScore(t: string, w: string): number {
  let m = pairCache.get(t)
  if (!m) {
    if (pairCache.size > 200) pairCache.clear()
    pairCache.set(t, (m = new Map()))
  }
  let v = m.get(w)
  if (v === undefined) m.set(w, (v = wordScoreRaw(t, w)))
  return v
}
function wordScoreRaw(t: string, w: string): number {
  if (w === t) return 100
  if (sameWord(t, w)) return 95
  if (w.startsWith(t)) return 80
  if (w.includes(t)) return 60
  const max = t.length >= 8 ? 2 : t.length >= 4 ? 1 : 0
  if (max && lev(t, w, max) <= max) return 45
  if (max && lev(t, w.slice(0, t.length + max), max) <= max) return 40
  if (t.length >= 3 && t[0] === w[0] && subseq(t, w)) return 20
  return 0
}

function tokenScore(t: string, ws: string[], joined: string): number {
  let best = 0
  for (const w of ws) {
    const v = wordScore(t, w)
    if (v === 100) return 100
    if (v > best) best = v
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
  /** Every query word matches whole or as a Russian form. */
  whole: boolean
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
const isMetalWord = (w: string, ms: string[]) => ms.some((m) => wordScore(w, m) >= 95)
/** a name's words without its metal's words and short joining words ("из", "of"); the name itself if that leaves nothing */
function kindOf(ws: string[], metal: (w: string) => boolean): string[] {
  const k = ws.filter((w) => !metal(w) && w.length > 2)
  return k.length ? k : ws
}

interface Prepared {
  names: string[]
  nameWs: string[]
  nameJoined: string
  metalWs: string[][]
  itemWs: string[][]
  inputWs: string[][]
  extraWs: string[]
  extraJoined: string
  nameWords: string[][]
  metalNameWords: string[][][]
  metalJoined: string[]
  itemJoined: string[]
  inputJoined: string[]
  itemWords: string[][][]
}
const prepared = new WeakMap<SearchDoc, Prepared>()
function prepare(doc: SearchDoc): Prepared {
  let p = prepared.get(doc)
  if (p) return p
  const names = doc.names.filter(Boolean)
  const nameWs = names.flatMap(words)
  const n = doc.metals.length
  const optionWs = (lists: string[][] | undefined) =>
    Array.from({ length: n }, (_, i) => (lists?.[i] ?? []).filter(Boolean).flatMap(words))
  const extraWs = doc.extra.flatMap(words)
  const metalWs = optionWs(doc.metals)
  const itemWs = optionWs(doc.items)
  const inputWs = optionWs(doc.inputs)
  p = {
    metalNameWords: Array.from({ length: n }, (_, i) => (doc.metals[i] ?? []).filter(Boolean).map(words)),
    metalJoined: metalWs.map((w) => w.join('')),
    itemJoined: itemWs.map((w) => w.join('')),
    inputJoined: inputWs.map((w) => w.join('')),
    names,
    nameWs,
    nameJoined: nameWs.join(''),
    metalWs,
    itemWs,
    inputWs,
    extraWs,
    extraJoined: extraWs.join(''),
    // the kind of a name without its metal: "Медь (Прут)" → "Прут", "Прутья из стали" → "Прутья";
    // coverage and lead are measured on what the query must say besides the metal
    nameWords: names.map((x) =>
      kindOf(words(x), (w) => metalWs.length > 0 && metalWs.every((ms) => isMetalWord(w, ms))),
    ),
    itemWords: (doc.items ?? []).map((l, i) =>
      l.filter(Boolean).map((x) => kindOf(words(x), (w) => isMetalWord(w, metalWs[i] ?? []))),
    ),
  }
  prepared.set(doc, p)
  return p
}

/** the words that count: a short joining word before the last ("из", "of", "с") is ignored, the last is being typed */
const queryWords = (query: string): string[] => {
  const all = words(query)
  const ts = all.filter((t, k) => t.length > 2 || k === all.length - 1)
  return ts.length ? ts : all
}

export function matchDoc(query: string, doc: SearchDoc): DocMatch {
  const ts = queryWords(query)
  if (!ts.length) return { score: 1, metal: -1, strong: false, whole: false }
  const p = prepare(doc)
  const { names, nameWs, nameJoined, metalWs, itemWs, inputWs, extraWs, extraJoined } = p
  const perOption = doc.metals.map(() => 0)

  let total = 0
  let inName = false
  let strong = true
  let whole = true
  for (const t of ts) {
    const nm = tokenScore(t, nameWs, nameJoined)
    const items = itemWs.map((ws, i) => (ws.length ? tokenScore(t, ws, p.itemJoined[i]!) : 0) * ITEM_WEIGHT)
    const opts = metalWs.map((ws, i) =>
      Math.max(
        (ws.length ? tokenScore(t, ws, p.metalJoined[i]!) : 0) * METAL_WEIGHT,
        items[i]!,
        (inputWs[i]!.length ? tokenScore(t, inputWs[i]!, p.inputJoined[i]!) : 0) * EXTRA_WEIGHT,
      ),
    )
    const e = tokenScore(t, extraWs, extraJoined) * EXTRA_WEIGHT
    const best = Math.max(nm, ...opts, e)
    if (!best) {
      // a single word may be the initials of a name: "rib" → "Refined Iron Bloom"
      const q = ts.length === 1 && t.length >= 2 ? t : ''
      if (
        q &&
        (names.length ? names : (doc.items ?? []).flat().filter(Boolean)).some(
          (x) =>
            words(x).length >= 2 &&
            words(x)
              .map((w) => w[0])
              .join('')
              .startsWith(q),
        )
      )
        return { score: 90, metal: -1, strong: true, whole: false }
      return { score: 0, metal: -1, strong: false, whole: false }
    }
    if (nm === best || items.includes(best)) inName = true
    if (best < STRONG) strong = false
    if (Math.max(nm, ...items, ...metalWs.map((ws) => tokenScore(t, ws, ws.join('')))) < 95 * ITEM_WEIGHT)
      whole = false
    opts.forEach((s, i) => (perOption[i]! += s))
    total += best
  }

  // a metal named whole beats one the query names only in part: "железо" is Iron before Wrought Iron
  // by the best of its names, each on its own: "железо" names all of "Железо" and half of "Кованое железо"
  const wholeOf = (i: number) =>
    Math.max(
      0,
      ...p.metalNameWords[i]!.map(
        (ws) => ws.filter((w) => ts.some((t) => tokenScore(t, [w], w) >= 95)).length / ws.length,
      ),
    ) * METAL_WHOLE
  metalWs.forEach((_, i) => (perOption[i]! += wholeOf(i)))
  const top = Math.max(0, ...perOption)
  // an option only when it stands out: words every option shares ("оголовье топора") leave the choice open
  // (a standalone recipe's single option is its own)
  const metal =
    top > 0 && (perOption.length === 1 || top > Math.min(...perOption)) ? perOption.indexOf(top) : -1
  // the words that name the item, not its metal: "медная пластина" leads "Пластина" as "пластина" does
  const kindTs = metal >= 0 ? ts.filter((t) => !isMetalWord(t, metalWs[metal]!)) : ts
  const lts = kindTs.length ? kindTs : ts

  if (inName) {
    const own = metal >= 0 ? [p.itemWords[metal] ?? []] : p.itemWords
    let bonus = 0
    for (const ws of [...p.nameWords, ...own.flat()]) {
      if (!ws.length) continue
      // how much of the name the query covers, each word by how well it matched: "нож" covers "Поножи" weakly
      const covered =
        ws.reduce((sum, w) => sum + Math.max(0, ...ts.map((t) => tokenScore(t, [w], w))) / 100, 0) / ws.length
      // the name is the query, or starts with it, word by word and in any form: "пластины" is "Пластина (лист)"
      const lead = lts.every((t, k) => !!ws[k] && tokenScore(t, [ws[k]!], ws[k]!) >= 95)
      bonus = Math.max(bonus, (lead ? (ws.length === lts.length ? 60 : 30) : 0) + 30 * covered)
    }
    total += bonus
  }

  // the chosen option's metal bonus counts in the score too, so items of the metal named whole come first
  if (metal >= 0) total += wholeOf(metal)
  return { score: total, metal, strong, whole }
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

/** The name starts with the query's words, in order, as written (three letters at least): "кован" opens "Кованое железо". */
export function isPrefixOfName(query: string, name: string): boolean {
  const q = words(query).join(' ')
  return q.length >= 3 && words(name).join(' ').startsWith(q)
}

/** The query is this name, word by word and in any form of each word: "кованое железо" is "Кованое железо". */
export function isNameOf(query: string, name: string): boolean {
  const ts = words(query)
  const ws = words(name)
  return ts.length > 0 && ts.length === ws.length && ts.every((t, k) => tokenScore(t, [ws[k]!], ws[k]!) >= 95)
}
