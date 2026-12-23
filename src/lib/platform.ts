/** Apple platforms show ⌘ for the search shortcut. Client Hints first; navigator.platform is the fallback. */
export function isMacLike(): boolean {
  if (typeof navigator === 'undefined') return false
  const hints = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
  return /mac|iphone|ipad/i.test(hints?.platform || navigator.platform || '')
}

/** Whether the user asked for less motion. */
export const reduceMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
