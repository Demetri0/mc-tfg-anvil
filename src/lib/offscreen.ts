/**
 * Watches whether an element has scrolled up under the sticky search bar (above the top of the visible page).
 * Calls `onchange(true)` once it is above, `onchange(false)` when it comes back. Returns a stop function.
 * Without IntersectionObserver (old browsers) it never fires.
 */
export function watchScrolledAbove(el: Element, onchange: (above: boolean) => void): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {}
  const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--search-bar-h')) || 0
  const update = () => onchange(el.getBoundingClientRect().bottom <= bar)
  const io = new IntersectionObserver(update, { rootMargin: `-${bar}px 0px 0px 0px` })
  io.observe(el)
  // Firefox can miss an intersection transition during the first observation's
  // layout. Scroll events also cover jumps from below the viewport to above it,
  // which do not cross an IntersectionObserver threshold.
  window.addEventListener('scroll', update, { passive: true })
  window.addEventListener('resize', update)
  update()
  return () => {
    io.disconnect()
    window.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
  }
}

/** Whether the user asked for less motion. */
export const reduceMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
