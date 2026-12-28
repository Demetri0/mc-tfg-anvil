/**
 * The address describes the calculator screen (see docs/superpowers/specs/2026-12-05-address-is-the-state-design.md):
 *
 *   #/r/<recipe id>?seed=<seed>[&rules=a,b,c][&at=<metal>|other|fav][&n=<quantity>][&via=<producer ids>]   a recipe (custom when rules are given)
 *   #/m/<metal>?seed=<seed>[&item=<family>]                         a metal page, optionally keeping an item
 *   #/fav?seed=<seed>                                               the Favourites page
 *   #/other?seed=<seed>                                             the Other page
 *   #/?seed=<seed>                                                  a seed alone
 *   #/welcome                                                       welcome
 *
 * n is goal output quantity (1–999, omitted at 1); via is a comma-separated list of
 * non-default producer ids for intermediate steps.
 *
 * The hash keeps GitHub Pages happy (no server routes). Pure: no DOM, no state.
 */
import { clampQuantity } from './core/chain'
import { isRecipeId } from './core/ids'
import { parseRule } from './core/rules'

export interface Link {
  route: 'welcome' | 'calculator'
  quantity?: number
  via?: string[]
  recipeId?: string
  seed?: string
  /** present (possibly empty) only for a custom recipe that is not in the dataset */
  rules?: string[]
  /** the metal page being browsed */
  metal?: string
  /** the Other page is being browsed */
  other?: boolean
  fav?: boolean
  /** a family kept on a metal page that does not make it */
  item?: string
}

export type LinkParts = Omit<Link, 'route'>

const KEY = /^[a-z0-9_]+$/
const isKey = (x: string | null | undefined): x is string => !!x && KEY.test(x)

export function buildHash(l: LinkParts): string {
  const q: string[] = []
  if (l.seed) q.push(`seed=${encodeURIComponent(l.seed)}`)
  let path = '#/'
  if (l.recipeId) {
    path = `#/r/${l.recipeId}`
    if (l.rules) q.push(`rules=${l.rules.join(',')}`) // "rules=" with no rules still marks a custom recipe
    if (l.fav) q.push('at=fav')
    else if (l.other) q.push('at=other')
    else if (l.metal) q.push(`at=${l.metal}`)
  } else if (l.fav) {
    path = '#/fav'
  } else if (l.other) {
    path = '#/other'
  } else if (l.metal) {
    path = `#/m/${l.metal}`
    if (l.item) q.push(`item=${l.item}`)
  }
  if (l.quantity !== undefined && l.quantity !== 1) q.push(`n=${l.quantity}`)
  if (l.via?.length) q.push(`via=${l.via.map((id) => encodeURIComponent(id)).join(',')}`)
  return q.length ? `${path}?${q.join('&')}` : path
}

export function parseHash(hash: string): Link {
  if (hash === '#/welcome') return { route: 'welcome' }
  const out: Link = { route: 'calculator' }
  const m = /^#\/(?:(r|m)\/([^?]*)|(other|fav))?(?:\?(.*))?$/.exec(hash)
  if (!m) return out
  const [, kind, raw, other, query] = m
  const params = new URLSearchParams(query ?? '')
  if (kind === 'r') {
    let id = raw!
    try {
      id = decodeURIComponent(id)
    } catch {
      return out
    }
    if (!isRecipeId(id)) return out
    out.recipeId = id
  }
  const n = params.get('n')
  if (n && /^\d+$/.test(n)) {
    const value = Number(n)
    const quantity = clampQuantity(value)
    if (quantity === value) out.quantity = quantity
  }
  const via = params.get('via')?.split(',').filter(isRecipeId)
  if (via?.length) out.via = via
  const seed = params.get('seed')?.trim()
  if (seed) out.seed = seed
  if (kind === 'r') {
    if (params.has('rules'))
      out.rules = (params.get('rules') ?? '').split(',').filter((r) => r && parseRule(r))
    const at = params.get('at')
    if (at === 'fav') out.fav = true
    else if (at === 'other') out.other = true
    else if (isKey(at)) out.metal = at
  } else if (kind === 'm') {
    if (isKey(raw)) {
      out.metal = raw
      const item = params.get('item')
      if (isKey(item)) out.item = item
    }
  } else if (other) {
    if (other === 'fav') out.fav = true
    else out.other = true
  }
  return out
}
