/**
 * Fuzzy item search. A query word matches a word: exact (100) > prefix (80) > substring (60) > Russian stem (55,
 * Cyrillic only) > joined-words substring (50) > small typo (45/40) > letters in order within a word starting
 * with the same letter (20). A single query word may also be the initials of a name (90): "rib" finds "Refined
 * Iron Bloom". matchDoc weighs where the words matched and how much of a name they cover.
 */

const norm = (x: string): string => x.toLowerCase().replace(/ё/g, 'е')
const words = (x: string): string[] =>
  norm(x)
    .split(/[^a-zа-я0-9]+/)
    .filter(Boolean)

function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j]!)
    }
    if (best > max) return max + 1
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
const NOUN_ENDINGS = ['ь', 'о', 'а', 'я', 'е', 'ы', 'и', 'у', 'ю']
const cut = (w: string, ends: string[]) => {
  const e = ends.find((x) => w.endsWith(x) && w.length - x.length >= 3)
  return e ? w.slice(0, -e.length) : null
}
/**
 * A crude Russian stem so that a material adjective meets its noun: медный/медь → мед, железная/железо →
 * желез, бронзовая/бронза → бронз, оловянный/олово → олов, стальной/сталь → стал.
 */
export function ruStem(w: string): string {
  if (!CYRILLIC.test(w)) return w
  let s = cut(w, ADJ_ENDINGS)
  if (s !== null) {
    // adjective-forming suffixes: медн-, железн-, бронзов-, оловянн-, серебрян-
    const base = s.replace(/(?:янн|енн|ян|ан|нн|н|ов|ев)$/, '')
    if (base.length >= 3) s = base
    return s.length > 3 ? s.replace(/ь$/, '') : s
  }
  s = cut(w, NOUN_ENDINGS) ?? w
  return s.length > 3 ? s.replace(/ь$/, '') : s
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
    if (w.startsWith(t)) best = Math.max(best, 80)
    else if (w.includes(t)) best = Math.max(best, 60)
    else {
      const max = t.length >= 8 ? 2 : t.length >= 4 ? 1 : 0
      if (CYRILLIC.test(t) && t.length >= 4 && w.length >= 4 && ruStem(t) === ruStem(w))
        best = Math.max(best, 55)
      else if (max && lev(t, w.slice(0, t.length + max), max) <= max) best = Math.max(best, 45)
      else if (max && lev(t, w, max) <= max) best = Math.max(best, 40)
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
}

const METAL_WEIGHT = 0.9
const ITEM_WEIGHT = 0.95
const EXTRA_WEIGHT = 0.5

/**
 * Rank a whole item. Every query word must match its names, an option's in-game names, metal or inputs, or its
 * extra words (in that order of weight). On top: a name equal to the query (+60), a name starting with it (+30),
 * and the share of a name's words the query covers (up to +30), so "rod" puts "Rod" above "Long Rod".
 */
export function matchDoc(query: string, doc: SearchDoc): DocMatch {
  const ts = words(query)
  if (!ts.length) return { score: 1, metal: -1 }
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
        return { score: 90, metal: -1 }
      return { score: 0, metal: -1 }
    }
    if (nm === best || items.includes(best)) inName = true
    opts.forEach((s, i) => (perOption[i]! += s))
    total += best
  }

  const top = Math.max(0, ...perOption)
  // an option only when it stands out: words every option shares ("оголовье топора") leave the choice open
  const metal = top > 0 && top > Math.min(...perOption) ? perOption.indexOf(top) : -1

  if (inName) {
    const q = ts.join(' ')
    const own = metal >= 0 ? [doc.items?.[metal] ?? []] : (doc.items ?? [])
    let bonus = 0
    for (const name of [...names, ...own.flat().filter(Boolean)]) {
      const ws = words(name)
      if (!ws.length) continue
      const covered = ws.filter((w) => ts.some((t) => tokenScore(t, [w], w) > 0)).length / ws.length
      const whole = ws.join(' ')
      bonus = Math.max(bonus, (whole === q ? 60 : whole.startsWith(q) ? 30 : 0) + 30 * covered)
    }
    total += bonus
  }

  return { score: total, metal }
}
