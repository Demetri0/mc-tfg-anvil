/** Layout matchers: geometry checks live here, never in a test body. */
import { computeAccessibleName } from 'dom-accessibility-api'
import type { Locator } from 'vitest/browser'

type Size = { width: number; height: number }
type Target = Locator | Element | Element[]
const all = (x: unknown): Element[] =>
  Array.isArray(x) ? (x as Element[]) : x instanceof Element ? [x] : (x as Locator).elements()
const label = (e: Element) =>
  `${e.tagName.toLowerCase()}${computeAccessibleName(e) ? ` "${computeAccessibleName(e)}"` : ''}`
const box = (e: Element) => e.getBoundingClientRect()
const px = (n: number) => Math.round(n * 10) / 10

function requireElements(target: Target, matcher: string, argument = 'received'): Element[] {
  const elements = all(target)
  if (!elements.length)
    throw new Error(`${matcher}: ${argument} locator matched no element (${String(target)})`)
  return elements
}

/** Capture each box before a user action; compare in order after the action. */
export function sizesOf(target: Target): Size[] {
  return requireElements(target, 'sizesOf').map((e) => {
    const { width, height } = box(e)
    return { width, height }
  })
}

/** The compact row's icon/count box has no accessible role or name. */
export function compactItems(rows: Target): Element[] {
  return requireElements(rows, 'compactItems').map((row) => {
    const item = row.querySelector('.item')
    if (!item) throw new Error('compactItems: row has no icon/count box')
    return item
  })
}

function rgb(color: string): number[] {
  return color
    .match(/[\d.]+/g)!
    .slice(0, 3)
    .map(Number)
}

function luminance(color: number[]): number {
  return color.reduce((sum, channel, i) => {
    const c = channel / 255
    return sum + (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!
  }, 0)
}

function contrast(chip: Element): number {
  const style = getComputedStyle(chip)
  const backdrop = rgb(getComputedStyle(document.body).backgroundColor)
  const opacity = Number(style.opacity)
  const composite = (color: string) => rgb(color).map((c, i) => c * opacity + backdrop[i]! * (1 - opacity))
  const foreground = luminance(composite(style.color))
  const background = luminance(composite(style.backgroundColor))
  return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
}

expect.extend({
  toHaveTextContrast(received: Target, minimum: number) {
    const ratios = requireElements(received, 'toHaveTextContrast').map(contrast)
    const pass = ratios.every((ratio) => ratio >= minimum)
    return {
      pass,
      message: () =>
        `expected contrast ratios ${ratios.join(', ')} ${pass ? 'not ' : ''}to be at least ${minimum}`,
    }
  },
  toHaveEdgeAt(
    received: Target,
    edge: 'top' | 'right' | 'bottom' | 'left',
    position: number,
    tolerance: number,
  ) {
    const els = requireElements(received, 'toHaveEdgeAt')
    const bad = els.filter((e) => Math.abs(box(e)[edge] - position) > tolerance)
    return {
      pass: bad.length === 0,
      message: () =>
        `expected ${els.map((e) => `${label(e)} (${edge} ${px(box(e)[edge])})`).join(', ')} ${bad.length ? '' : 'not '}to have ${edge} at ${position} ± ${tolerance} px`,
    }
  },
  toHaveSameSize(received: Target, other: Target | Size[], tolerance: number) {
    const els = requireElements(received, 'toHaveSameSize')
    const reference =
      Array.isArray(other) && other.length && !(other[0] instanceof Element)
        ? (other as Size[])
        : sizesOf(requireElements(other as Target, 'toHaveSameSize', 'other'))
    const actual = sizesOf(els)
    const pass =
      actual.every((r, i) => {
        const q = reference.length === 1 ? reference[0] : reference[i]
        return q && Math.abs(r.width - q.width) <= tolerance && Math.abs(r.height - q.height) <= tolerance
      }) &&
      (reference.length === 1 || reference.length === actual.length)
    return {
      pass,
      message: () =>
        `expected sizes ${JSON.stringify(actual)} ${pass ? 'not ' : ''}to equal ${JSON.stringify(reference)} within ${tolerance} px`,
    }
  },
  toHaveContentFit(received: Target, tolerance = 0) {
    const els = requireElements(received, 'toHaveContentFit')
    const bad = els.filter(
      (e) => e.scrollHeight > e.clientHeight + tolerance || e.scrollWidth > e.clientWidth,
    )
    return {
      pass: bad.length === 0,
      message: () =>
        `expected ${els.map((e) => `${label(e)} (scroll ${e.scrollWidth}×${e.scrollHeight}, client ${e.clientWidth}×${e.clientHeight})`).join(', ')} ${bad.length ? '' : 'not '}to fit its content within ${tolerance} px`,
    }
  },
  toHaveHorizontalGap(received: Target, other: Target, minGap: number) {
    const els = requireElements(received, 'toHaveHorizontalGap')
    const reference = requireElements(other, 'toHaveHorizontalGap', 'other')[0]!
    const right = box(reference).right
    const bad = els.filter((e) => box(e).left - right < minGap)
    return {
      pass: bad.length === 0,
      message: () =>
        `expected ${els.map((e) => `${label(e)} (gap ${px(box(e).left - right)})`).join(', ')} ${bad.length ? '' : 'not '}to have a horizontal gap of at least ${minGap} px after ${label(reference)}`,
    }
  },
  toBeTouchSized(received: Target) {
    const els = requireElements(received, 'toBeTouchSized')
    const small = els.filter((e) => box(e).width < 44 || box(e).height < 44)
    return {
      pass: small.length === 0,
      message: () =>
        small.length
          ? `expected ${small.map((e) => `${label(e)} (${px(box(e).width)}×${px(box(e).height)})`).join(', ')} to be at least 44×44 px`
          : `expected ${els.map(label).join(', ')} not to be touch-sized`,
    }
  },
  toBeWiderThan(received: Target, minWidth: number) {
    const els = requireElements(received, 'toBeWiderThan')
    const narrow = els.filter((e) => box(e).width <= minWidth)
    return {
      pass: narrow.length === 0,
      message: () =>
        narrow.length
          ? `expected ${narrow.map((e) => `${label(e)} (${px(box(e).width)} px)`).join(', ')} to be wider than ${minWidth} px`
          : `expected ${els.map(label).join(', ')} to be at most ${minWidth} px wide`,
    }
  },
  toHaveNoHorizontalOverflow(received: Target) {
    const els = requireElements(received, 'toHaveNoHorizontalOverflow')
    const wide = els.filter((e) => e.scrollWidth > e.clientWidth)
    return {
      pass: wide.length === 0,
      message: () =>
        wide.length
          ? `expected ${wide.map((e) => `${label(e)} (scrollWidth ${e.scrollWidth} > clientWidth ${e.clientWidth})`).join(', ')} not to overflow`
          : 'expected a horizontal overflow',
    }
  },
  toLieInside(
    received: Target,
    container: Target,
    margin: { left?: number; right?: number; top?: number; bottom?: number } = {},
  ) {
    const els = requireElements(received, 'toLieInside')
    const c = requireElements(container, 'toLieInside', 'other')[0]!
    const o = box(c)
    const out = els.filter((e) => {
      const r = box(e)
      return (
        r.left < o.left + (margin.left ?? 0) - 0.5 ||
        r.right > o.right - (margin.right ?? 0) + 0.5 ||
        r.top < o.top + (margin.top ?? 0) - 0.5 ||
        r.bottom > o.bottom - (margin.bottom ?? 0) + 0.5
      )
    })
    return {
      pass: out.length === 0,
      message: () =>
        `expected ${(out.length ? out : els).map((e) => `${label(e)} [${px(box(e).left)}, ${px(box(e).right)}] × [${px(box(e).top)}, ${px(box(e).bottom)}]`).join(', ')} ${out.length ? '' : 'not '}to lie inside ${label(c)} [${px(o.left)}, ${px(o.right)}] × [${px(o.top)}, ${px(o.bottom)}] with margin ${JSON.stringify(margin)}`,
    }
  },
  toEndInVisualViewport(received: Target) {
    const els = requireElements(received, 'toEndInVisualViewport')
    // the visual viewport shrinks under an on-screen keyboard; the layout viewport and <body> do not
    const vv = window.visualViewport
    const bottom = (vv?.offsetTop ?? 0) + (vv?.height ?? window.innerHeight)
    const bad = els.filter((e) => box(e).bottom > bottom + 0.5)
    return {
      pass: bad.length === 0,
      message: () =>
        `expected ${(bad.length ? bad : els).map((e) => `${label(e)} (bottom ${px(box(e).bottom)})`).join(', ')} ${bad.length ? 'not ' : ''}to end below the visual viewport (bottom ${px(bottom)})`,
    }
  },
  toOverlap(received: Target, other: Target) {
    const els = requireElements(received, 'toOverlap')
    const b = requireElements(other, 'toOverlap', 'other')[0]!
    const q = box(b)
    const hit = els.filter((e) => {
      const r = box(e)
      return r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom
    })
    return {
      pass: hit.length > 0,
      message: () =>
        `expected ${els.map(label).join(', ')} ${hit.length ? 'not ' : ''}to overlap ${label(b)}`,
    }
  },
  toStartBelow(received: Target, other: Target, maxGap = 1) {
    const els = requireElements(received, 'toStartBelow')
    const b = requireElements(other, 'toStartBelow', 'other')[0]!
    const bottom = box(b).bottom
    const bad = els.filter((e) => box(e).top < bottom - 0.5 || box(e).top > bottom + maxGap)
    return {
      pass: bad.length === 0,
      message: () =>
        `expected ${(bad.length ? bad : els).map((e) => `${label(e)} (top ${px(box(e).top)})`).join(', ')} ${bad.length ? '' : 'not '}to start between ${px(bottom - 0.5)} and ${px(bottom + maxGap)} px, right below ${label(b)}`,
    }
  },
})

declare module 'vitest' {
  // the type parameters must repeat Vitest's own declaration exactly
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown> {
    toHaveTextContrast(minimum: number): R
    toHaveEdgeAt(edge: 'top' | 'right' | 'bottom' | 'left', position: number, tolerance: number): R
    toHaveSameSize(other: Target | Size[], tolerance: number): R
    toHaveContentFit(tolerance?: number): R
    toHaveHorizontalGap(other: Target, minGap: number): R
    toBeTouchSized(): R
    toBeWiderThan(minWidth: number): R
    toHaveNoHorizontalOverflow(): R
    toLieInside(
      container: Target,
      margin?: { left?: number; right?: number; top?: number; bottom?: number },
    ): R
    toEndInVisualViewport(): R
    toOverlap(other: Target): R
    toStartBelow(other: Target, maxGap?: number): R
  }
}
