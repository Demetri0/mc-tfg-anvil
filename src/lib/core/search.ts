/**
 * Fuzzy recipe search, ported from the legacy page. Every query word must match some word of the item's
 * fields: exact (100) > prefix (80) > substring (60) > joined-words substring (50) > Russian stem (55, Cyrillic only) > small typo (45/40) >
 * letters in order within a word starting with the same letter (20). A single query word may also match the
 * initials of a field (90): "rib" finds "Refined Iron Bloom". 0 = no match.
 */

import { isRecipeId } from './ids'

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
      if (max && lev(t, w.slice(0, t.length + max), max) <= max) best = Math.max(best, 45)
      else if (max && lev(t, w, max) <= max) best = Math.max(best, 40)
      else if (CYRILLIC.test(t) && t.length >= 4 && w.length >= 4 && ruStem(t) === ruStem(w))
        best = Math.max(best, 55)
      else if (t.length >= 3 && t[0] === w[0] && subseq(t, w)) best = Math.max(best, 20)
    }
  }
  if (!best && joined.includes(t)) best = 50
  return best
}

export function score(query: string, ...fields: string[]): number {
  const ts = words(query)
  if (!ts.length) return 1
  if (ts.length === 1 && ts[0]!.length >= 2) {
    // initials of names only: a recipe id ("tfc:anvil/...") would make every "ta…" query match it
    const initials = fields
      .filter((f) => !isRecipeId(f))
      .map((f) =>
        words(f)
          .map((w) => w[0])
          .join(''),
      )
    if (initials.some((x) => x.length >= 2 && x.startsWith(ts[0]!))) return 90
  }
  const ws = fields.flatMap(words)
  const joined = ws.join('')
  let total = 0
  for (const t of ts) {
    const sc = tokenScore(t, ws, joined)
    if (!sc) return 0
    total += sc
  }
  return total
}

/** Matching items, best first; ties keep the original order. An empty query returns the list unchanged. */
export function rank<T>(list: readonly T[], query: string, fields: (x: T) => string[]): T[] {
  if (!words(query).length) return [...list]
  return list
    .map((x, i) => [x, score(query, ...fields(x)), i] as const)
    .filter((e) => e[1] > 0)
    .sort((a, b) => b[1] - a[1] || a[2] - b[2])
    .map((e) => e[0])
}
