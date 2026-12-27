/** Web Storage in the real browser: every test starts with an empty localStorage (see setup.ts). */

const real = Object.getOwnPropertyDescriptor(window, 'localStorage')!

/** Keys currently in localStorage. */
export const storedKeys = (): string[] => Object.keys(localStorage)

/** Make `window.localStorage` throw on access, as Safari does with storage blocked. Undone after each test. */
export function blockStorage(): void {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('denied', 'SecurityError')
    },
  })
}

/** Give the page its real localStorage back. */
export function restoreStorage(): void {
  Object.defineProperty(window, 'localStorage', real)
}
