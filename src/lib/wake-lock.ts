/**
 * Keep the phone screen on while a hit plan is in progress (Screen Wake Lock API, where supported).
 * Page-global by design: the page has one ChainCard, which owns the plan in progress and releases on teardown.
 */

type Sentinel = { release(): Promise<void> }
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> }

let wanted = false
let sentinel: Sentinel | null = null
let pending = false
let listening = false

const api = (): WakeLockApi | undefined => (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock

async function acquire(): Promise<void> {
  const w = api()
  if (!w || sentinel || pending || document.visibilityState === 'hidden') return
  pending = true
  try {
    sentinel = await w.request('screen')
    if (!wanted) await release()
  } catch {
    sentinel = null // denied or not allowed now: the page still works
  } finally {
    pending = false
  }
}

async function release(): Promise<void> {
  const s = sentinel
  sentinel = null
  await s?.release().catch(() => {})
}

/** Idempotent: call with the current "plan in progress" state whenever it changes. */
export function holdWakeLock(active: boolean): void {
  if (typeof navigator === 'undefined' || !api()) return
  wanted = active
  if (!listening) {
    listening = true
    // The browser drops the lock when the tab is hidden; take it again on return.
    document.addEventListener('visibilitychange', () => {
      if (wanted && document.visibilityState === 'visible') {
        sentinel = null
        void acquire()
      }
    })
  }
  if (active) void acquire()
  else void release()
}
