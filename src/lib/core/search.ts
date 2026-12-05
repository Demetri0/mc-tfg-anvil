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

/** One searchable item: its names, the metals it is made of, and weaker words (input material, recipe id). */
export interface SearchDoc {
  names: string[]
  /** names of each metal (every locale); a query word may name one of them */
  metals: string[][]
  extra: string[]
}

export interface DocMatch {
  /** 0 = no match; higher is better */
  score: number
  /** index of the metal the query names, -1 when it names none */
  metal: number
}

const METAL_WEIGHT = 0.9
const EXTRA_WEIGHT = 0.5

/**
 * Rank a whole item. Every query word must match its names, one of its metals or its extra words (in that order
 * of weight). On top: a name equal to the query (+60), a name starting with it (+30), and the share of a name's
 * words the query covers (up to +30), so "rod" puts "Rod" above "Long Rod".
 */
export function matchDoc(query: string, doc: SearchDoc): DocMatch {
  const ts = words(query)
  if (!ts.length) return { score: 1, metal: -1 }
  const names = doc.names.filter(Boolean)
  const nameWs = names.flatMap(words)
  const nameJoined = nameWs.join('')
  const metalWs = doc.metals.map((ms) => ms.flatMap(words))
  const extraWs = doc.extra.flatMap(words)
  const extraJoined = extraWs.join('')
  const perMetal = doc.metals.map(() => 0)

  let total = 0
  let inName = false
  for (const t of ts) {
    const n = tokenScore(t, nameWs, nameJoined)
    const ms = metalWs.map((ws) => tokenScore(t, ws, ws.join('')))
    const m = Math.max(0, ...ms)
    const e = tokenScore(t, extraWs, extraJoined)
    const best = Math.max(n, m * METAL_WEIGHT, e * EXTRA_WEIGHT)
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
    if (n === best) inName = true
    else ms.forEach((s, i) => (perMetal[i]! += s))
    total += best
  }

  if (inName) {
    const q = ts.join(' ')
    let bonus = 0
    for (const name of names) {
      const ws = words(name)
      const covered = ws.filter((w) => ts.some((t) => tokenScore(t, [w], w) > 0)).length / ws.length
      const whole = ws.join(' ')
      bonus = Math.max(bonus, (whole === q ? 60 : whole.startsWith(q) ? 30 : 0) + 30 * covered)
    }
    total += bonus
  }

  const top = Math.max(0, ...perMetal)
  return { score: total, metal: top > 0 ? perMetal.indexOf(top) : -1 }
}
