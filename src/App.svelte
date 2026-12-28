<script lang="ts">
  import type { Dataset } from './lib/data/schema'
  import { onDestroy, onMount, untrack } from 'svelte'
  import type { Attachment } from 'svelte/attachments'
  import Header from './lib/components/Header.svelte'
  import LoadState from './lib/components/LoadState.svelte'
  import MenuDrawer from './lib/components/MenuDrawer.svelte'
  import { cardTitle } from './lib/i18n/labels'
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
  const { appState, datasetState, nav, router, view, modal } = provideStores(stores)
  onDestroy(() => {
    appState.dispose()
    view.dispose()
  })

  let menuOpen = $state(false)
  let menuOpener: HTMLElement | undefined = $state()

  function openMenu(opener: HTMLElement) {
    menuOpener = opener
    menuOpen = true
  }

  /** The page behind either drawer is inert: no focus, no clicks, hidden from screen readers. */
  function inertWhen(on: boolean): Attachment<HTMLElement> {
    return (node) => {
      node.toggleAttribute('inert', on)
    }
  }
  const screen = $derived(!appState.seed || router.name === 'welcome' ? 'welcome' : 'calculator')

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
  /** A deferred initial write must replace the seedless or welcome entry. */
  let inPlace = $state(true)

  function canWrite() {
    return (
      screen === 'calculator' &&
      !pending &&
      datasetState.status === 'ready' &&
      !!datasetState.dataset &&
      !nav.unavailable &&
      !!appState.seed?.input
    )
  }

  function apply(link: Link, dataset: Dataset) {
    const result = applyLink(appState, nav, link, dataset)
    if (result.kind !== 'ok') {
      inPlace = false
      return
    }
    if (canWrite()) {
      const hash = buildHash(linkOf(nav, appState.seed!.input))
      history.replaceState(history.state, '', hash)
      inPlace = false
    } else inPlace = true
  }

  let appliedDataset: typeof datasetState.dataset = null
  $effect(() => {
    const d = datasetState.dataset
    if (d && datasetState.status === 'ready' && appliedDataset !== d) {
      if (appliedDataset) pending = parseHash(location.hash)
      appliedDataset = d
    }
    if (pending && datasetState.status === 'ready' && d) {
      const link = pending
      pending = null
      untrack(() => apply(link, d))
    }
  })

  function readAddress() {
    const link = parseHash(location.hash)
    if (link.route === 'welcome') return
    const d = datasetState.dataset
    if (datasetState.status === 'ready' && d && !pending) apply(link, d)
    else {
      applyLinkSeed(appState, link)
      pending = link
    }
  }

  // Router navigation without a hashchange (leaving an initial welcome) also applies the address.
  // The real event records its route before this effect, so it is applied only once.
  let handledRoute = router.name
  $effect(() => {
    const name = router.name
    if (name === handledRoute) return
    handledRoute = name
    if (name === 'calculator') untrack(readAddress)
  })

  $effect(() => {
    if (!canWrite()) return
    const hash = buildHash(linkOf(nav, appState.seed!.input))
    if (location.hash !== hash) {
      if (inPlace) history.replaceState(history.state, '', hash)
      else history.pushState(null, '', hash)
    }
    inPlace = false
  })

  // The page language and title follow the UI language (screen readers, hyphenation, tab title).
  document.documentElement.lang = currentLocale()
  $effect(() => {
    const shown =
      screen === 'calculator' &&
      datasetState.status === 'ready' &&
      !pending &&
      !nav.unavailable &&
      appState.seed
    const view = shown ? nav.view : null
    document.title = view
      ? m.title_with_goal({ goal: cardTitle(view, currentLocale()), app: m.app_title() })
      : m.app_title()
  })

  onMount(() => {
    void datasetState.reload()
    const onHash = () => {
      router.sync()
      handledRoute = router.name
      readAddress()
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  })
</script>

<div class="wrap" data-testid="app-root">
  <!-- Both drawers leave this subtree; display: contents keeps the layout. -->
  <div class="behind" {@attach inertWhen(modal.open)}>
    <Header onmenu={openMenu} brand={screen !== 'welcome'} />
    <div class="main" data-testid="main-content">
      {#if screen === 'welcome'}
        <Welcome />
      {:else}
        <LoadState />
        {#if nav.unavailable}
          <p class="notice" role="status">{m.link_unknown_recipe({ id: nav.unavailable })}</p>
        {/if}
        {#if datasetState.status === 'ready' && !pending}
          <Calculator />
        {/if}
      {/if}
    </div>
  </div>
  {#if menuOpen && menuOpener}
    <MenuDrawer opener={menuOpener} onclose={() => (menuOpen = false)} />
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
