/** User actions that take more than one step. */
import { userEvent, type Locator } from 'vitest/browser'
import { computeAccessibleName } from 'dom-accessibility-api'

const nameOf = (e: Element | null) =>
  e
    ? `${e.tagName.toLowerCase()}${computeAccessibleName(e) ? ` "${computeAccessibleName(e)}"` : ''}`
    : 'nothing'

/**
 * Presses Tab (Shift+Tab with `back`) until focus returns to where it started, and returns every element focused on
 * the way, the start last. The start must be inside `scope`. Focus inside a closed shadow root shows as its host. Throws at the first press that
 * leaves `scope`, lands nowhere, repeats an element before returning, or after `max` presses.
 */
export async function tabCycle(
  scope: Locator,
  opts: { back?: boolean; max?: number } = {},
): Promise<Element[]> {
  const { back = false, max = 64 } = opts
  const root = scope.element()
  const start = document.activeElement
  if (!start || start === document.body || !start.isConnected) throw new Error('tabCycle: nothing is focused')
  const seen: Element[] = []
  for (let i = 1; i <= max; i++) {
    await userEvent.tab({ shift: back })
    const now = document.activeElement
    if (!now || now === document.body || !now.isConnected)
      throw new Error(`tabCycle: press ${i} focused nothing`)
    if (now === start) return [...seen, now]
    if (!root.contains(now)) throw new Error(`tabCycle: press ${i} left the scope for ${nameOf(now)}`)
    if (seen.includes(now))
      throw new Error(`tabCycle: press ${i} came back to ${nameOf(now)} before the start`)
    seen.push(now)
  }
  throw new Error(`tabCycle: focus did not return to ${nameOf(start)} in ${max} presses`)
}

/** Scrolls to the end of the page, callers must poll for the resulting sticky state. */
export function scrollToEnd(): void {
  window.scrollTo(0, document.documentElement.scrollHeight)
}

/** Room under the page, inside the App (so unmounting removes it): lets a short page scroll its card away. */
export function roomBelow(px = 3000): void {
  const room = document.createElement('div')
  room.style.height = `${px}px`
  document.querySelector('[data-testid="main-content"]')!.append(room)
}

/** Focus leaves `target` for nothing (a click on the page's background, the window losing focus). */
export function blurToNowhere(target: Locator): void {
  ;(target.element() as HTMLElement).blur()
}

/** Attempts programmatic focus, including on a control behind an inert modal. */
export function focusControl(target: Locator): void {
  ;(target.element() as HTMLElement).focus()
}
