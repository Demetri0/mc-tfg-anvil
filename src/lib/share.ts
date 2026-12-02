/**
 * Shareable links in the hash: "#/r/<recipe id>?seed=<seed as typed>[&rules=a,b,c]".
 * The hash keeps GitHub Pages happy (no server routes). Pure: no DOM, no state.
 */
import { parseRule } from './core/rules'

export interface Link {
  route: 'welcome' | 'calculator'
  recipeId?: string
  seed?: string
  /** present (possibly empty) only for a custom recipe that is not in the dataset */
  rules?: string[]
}

const ID_RE = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/

export function buildHash(l: { recipeId: string; seed: string; rules?: string[] }): string {
  const q = [`seed=${encodeURIComponent(l.seed)}`]
  if (l.rules) q.push(`rules=${l.rules.join(',')}`) // "rules=" with no rules still marks a custom recipe
  return `#/r/${l.recipeId}?${q.join('&')}`
}

export function parseHash(hash: string): Link {
  if (hash === '#/welcome') return { route: 'welcome' }
  const m = /^#\/r\/([^?]*)(?:\?(.*))?$/.exec(hash)
  if (!m) return { route: 'calculator' }
  const out: Link = { route: 'calculator' }
  let id = m[1]!
  try {
    id = decodeURIComponent(id)
  } catch {
    return out
  }
  if (!ID_RE.test(id)) return out
  out.recipeId = id
  const params = new URLSearchParams(m[2] ?? '')
  const seed = params.get('seed')?.trim()
  if (seed) out.seed = seed
  if (params.has('rules')) out.rules = (params.get('rules') ?? '').split(',').filter((r) => r && parseRule(r))
  return out
}
