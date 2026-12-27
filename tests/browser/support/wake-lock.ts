/** A fake Screen Wake Lock: counts requests and releases. */
import { holdWakeLock } from '../../../src/lib/wake-lock'

export interface FakeWakeLock {
  readonly requests: number
  readonly releases: number
  /** a lock is granted and not released */
  readonly held: boolean
}

let current = { requests: 0, releases: 0, held: false }

/** setup.ts only. */
export function installFakeWakeLock(): FakeWakeLock {
  const state = { requests: 0, releases: 0, held: false }
  current = state
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async () => {
        state.requests++
        state.held = true
        let released = false
        return {
          release: async () => {
            if (released) return
            released = true
            state.releases++
            state.held = false
          },
        }
      },
    },
  })
  return state
}

export const wakeLock = (): FakeWakeLock => current

/** setup.ts only: drop a lock a test left held, and wait until the module has let it go. */
export async function settleWakeLock(): Promise<void> {
  holdWakeLock(false)
  await expect.poll(() => current.held).toBe(false)
}
