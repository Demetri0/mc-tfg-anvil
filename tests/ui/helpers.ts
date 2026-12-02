import { STATE_KEY, emptyState } from '../../src/lib/state/storage'
import { MemoryStorage, setLocalStorage } from '../state/helpers'
import { minimalDataset } from '../data/fixtures'

/** Fresh module graph + storage, so App starts from a clean state. */
export async function freshApp(
  opts: {
    seeds?: { input: string; name?: string }[]
    fetch?: typeof fetch
    hash?: string
    locale?: 'en' | 'ru'
  } = {},
) {
  vi.resetModules()
  document.body.innerHTML = '' // auto-cleanup belongs to the pre-reset Testing Library instance
  const store = new MemoryStorage()
  setLocalStorage(store)
  store.setItem('PARAGLIDE_LOCALE', opts.locale ?? 'en')
  if (opts.seeds?.length) {
    const s = emptyState()
    s.seeds = opts.seeds.map((x, i) => ({ id: `s${i}`, name: x.name ?? '', input: x.input, createdAt: 'x' }))
    s.activeSeedId = 's0'
    store.setItem(STATE_KEY, JSON.stringify(s))
  }
  vi.stubGlobal('fetch', opts.fetch ?? vi.fn(async () => new Response(JSON.stringify(minimalDataset()))))
  window.location.hash = opts.hash ?? ''
  // Import Testing Library after the reset too, so it shares the same Svelte runtime as the fresh App.
  const tl = await import('@testing-library/svelte')
  const { default: App } = await import('../../src/App.svelte')
  return { App, store, ...tl }
}
