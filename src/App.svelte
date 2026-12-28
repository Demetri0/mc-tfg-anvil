<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte'
  import type { Attachment } from 'svelte/attachments'
  import Header from './lib/components/Header.svelte'
  import LoadState from './lib/components/LoadState.svelte'
  import MenuDrawer from './lib/components/MenuDrawer.svelte'
  import { route } from './lib/router.svelte'
  import { currentLocale } from './lib/i18n/locale'
  import { m } from './lib/paraglide/messages.js'
  import { buildHash, parseHash, type Link } from './lib/share'
  import { applyLink, applyLinkSeed, linkOf } from './lib/state/links'
  import { createStores, provideStores, type Stores } from './lib/state/stores.svelte'
  import Calculator from './routes/Calculator.svelte'
  import Welcome from './routes/Welcome.svelte'

  /** the app's state; a test may pass its own */
  let { stores = createStores() }: { stores?: Stores } = $props()
  // svelte-ignore state_referenced_locally
  const { appState, datasetState } = provideStores(stores)
  onDestroy(() => appState.dispose())

  let menuOpen = $state(false)

  /** The page behind the open menu is inert: no focus, no clicks, hidden from screen readers. */
  function inertWhen(on: boolean): Attachment<HTMLElement> {
    return (node) => {
      node.toggleAttribute('inert', on)
    }
  }
  const screen = $derived(!appState.seed || route.name === 'welcome' ? 'welcome' : 'calculator')

  /*
   * The address is the screen's state (docs/superpowers/specs/2026-12-05-address-is-the-state-design.md).
   * Read: on load and on every hashchange (Back, Forward, an edited address) the address is applied to the state;
   * its seed at once (so a link skips the welcome screen), the rest once data is loaded.
   * Write: after every state change the address is set to match, as a new history entry; right after applying
   * an address it is only rewritten in place, so a bare or old-style address never adds a step Back bounces off.
   */
  const initial = parseHash(location.hash)
  applyLinkSeed(appState, initial)
  let pending = $state<Link | null>(initial)
  /** the next address write replaces the entry instead of adding one (not reactive on purpose) */
  let rewriteInPlace = true

  let previousGoal: string | undefined

  function apply(link: Link) {
    const d = datasetState.dataset!
    const result = applyLink(appState, d, link)
    previousGoal = linkOf(d, appState.ui, appState.seed?.input).recipeId
    rewriteInPlace = result === 'ok'
  }

  let appliedDataset: typeof datasetState.dataset = null
  $effect(() => {
    const d = datasetState.dataset
    if (d && datasetState.status === 'ready' && appliedDataset !== d) {
      if (appliedDataset) pending = parseHash(location.hash)
      appliedDataset = d
    }
    if (pending && datasetState.status === 'ready' && datasetState.dataset) {
      const link = pending
      pending = null
      untrack(() => apply(link))
    }
  })

  $effect(() => {
    if (screen !== 'calculator' || pending || datasetState.status !== 'ready' || !datasetState.dataset) return
    if (appState.unavailable) return
    const seed = appState.seed?.input
    if (!seed) return
    const goal = linkOf(datasetState.dataset, appState.ui, seed).recipeId
    if (goal !== previousGoal) {
      untrack(() => appState.setChain({ quantity: 1, via: [] }))
      previousGoal = goal
    }
    const hash = buildHash(linkOf(datasetState.dataset, appState.ui, seed, appState.chain))
    if (location.hash !== hash) {
      if (rewriteInPlace) history.replaceState(history.state, '', hash)
      else history.pushState(null, '', hash)
    }
    rewriteInPlace = false
  })

  // The page language and title follow the UI language (screen readers, hyphenation, tab title).
  document.documentElement.lang = currentLocale()
  document.title = m.app_title()

  onMount(() => {
    void datasetState.reload()
    const onHash = () => {
      const link = parseHash(location.hash)
      if (link.route === 'welcome') return
      if (datasetState.status === 'ready' && datasetState.dataset && !pending) apply(link)
      else {
        applyLinkSeed(appState, link)
        pending = link
        rewriteInPlace = true
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  })
</script>

<div class="wrap" data-testid="app-root">
  <!-- everything behind the open menu, the header included, is inert; display: contents keeps the layout -->
  <div class="behind" {@attach inertWhen(menuOpen)}>
    <Header onmenu={() => (menuOpen = true)} brand={screen !== 'welcome'} />
    <div class="main" data-testid="main-content" {@attach inertWhen(menuOpen)}>
      {#if screen === 'welcome'}
        <Welcome />
      {:else}
        <LoadState />
        {#if appState.unavailable}
          <p class="notice" role="status">{m.link_unknown_recipe({ id: appState.unavailable })}</p>
        {/if}
        {#if datasetState.status === 'ready' && !pending}
          <Calculator />
        {/if}
      {/if}
    </div>
  </div>
  {#if menuOpen}
    <MenuDrawer onclose={() => (menuOpen = false)} />
  {/if}
</div>

<style>
  .behind {
    display: contents;
  }
  .main {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .notice {
    margin: 0;
    padding: 8px 12px;
    border-radius: 6px;
    background: var(--neg-bg);
    color: var(--neg);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
</style>
