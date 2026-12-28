/** Ways to find what a user sees: roles and names first (tests/README.md A3). */
import { m } from '../../../src/lib/paraglide/messages.js'
import { computeAccessibleName } from 'dom-accessibility-api'
import { page, type Locator } from 'vitest/browser'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** For locators: the accessible name starts with `text`, then a space or the end. */
export const startingWith = (text: string): RegExp => new RegExp(`^${escape(text)}(\\s|$)`)

/** For locators: the accessible name contains `text` anywhere, taken literally. */
export const containing = (text: string): RegExp => new RegExp(escape(text))

/** The same test as an asymmetric matcher, for `toEqual` over `names()`. */
export const nameStarting = (text: string) => expect.stringMatching(startingWith(text))

/** The accessible names of every element the locator matches, in document order. Use inside expect.poll. */
export const names = (l: Locator): string[] => l.elements().map((e) => computeAccessibleName(e))

/** The heading that names the open picker page (RecipePicker.svelte:169). */
export const currentPage = (name: string): Locator =>
  page.getByRole('heading', { level: 2, name, exact: true })

/** The named hit plan within a step. */
export const hitPlan = (step: Locator): Locator => step.getByRole('group', { name: m.chain_hit_plan() })

/** The hit buttons within a named plan. */
export const chips = (scope: Locator): Locator =>
  scope.getByRole('group', { name: m.chain_hit_plan() }).getByRole('button')

/** A chip is marked when all its hits are. Only inside expect.poll. */
export const isMarked = (chip: Locator): boolean => chip.element().getAttribute('aria-pressed') === 'true'

/** The chain card article. */
export const chainCard = (): Locator => page.getByRole('article')

/** The page body: wider than the viewport only when something overflows. */
export const pageRoot = (): Locator => page.elementLocator(document.body)

const TARGETS = 'button, a[href], input, select, summary, [role="option"]'

/** Every control a finger must hit in `root` (tests/README.md A10): visible, not a link inside a paragraph, not the
 *  GitHub star button (owner's decision); a radio or checkbox inside its `label` counts as that label, which is
 *  what the finger hits. Only inside expect.poll or a matcher. */
export const touchTargets = (root: Locator): Element[] => {
  const found = root
    .elements()
    .flatMap((r) => [...(r.matches(TARGETS) ? [r] : []), ...r.querySelectorAll(TARGETS)])
    .map((e) =>
      e instanceof HTMLInputElement && (e.type === 'radio' || e.type === 'checkbox')
        ? (e.closest('label') ?? e)
        : e,
    )
  return [...new Set(found)].filter((e) => {
    const box = e.getBoundingClientRect()
    return (
      box.width > 0 &&
      box.height > 0 &&
      !(e.tagName === 'A' && e.closest('p')) &&
      !e.closest('[data-testid="github-stars"]')
    )
  })
}
