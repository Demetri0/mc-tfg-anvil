/**
 * Watches whether an element has scrolled up under the sticky search bar (above the top of the visible page).
 * Calls `onchange(true)` once it is above, `onchange(false)` when it comes back. Returns a stop function.
 * Without IntersectionObserver (old browsers) it never fires.
 */
export function watchScrolledAbove(el: Element, onchange: (above: boolean) => void): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {}
  const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--search-bar-h')) || 0
  const io = new IntersectionObserver(
    ([e]) => onchange(!!e && !e.isIntersecting && e.boundingClientRect.top < bar),
    { rootMargin: `-${bar}px 0px 0px 0px` },
  )
  io.observe(el)
  return () => io.disconnect()
}

/** Whether the user asked for less motion. */
export const reduceMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
