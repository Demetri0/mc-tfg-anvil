<script lang="ts">
  import { onMount } from 'svelte'
  import Header from './lib/components/Header.svelte'
  import LoadState from './lib/components/LoadState.svelte'
  import MenuDrawer from './lib/components/MenuDrawer.svelte'
  import { route } from './lib/router.svelte'
  import { currentLocale } from './lib/i18n/locale'
  import { m } from './lib/paraglide/messages.js'
  import { parseHash, type Link } from './lib/share'
  import { applyLinkRecipe, applyLinkSeed } from './lib/state/links'
  import { appState, datasetState } from './lib/state/stores.svelte'
  import Calculator from './routes/Calculator.svelte'
  import Welcome from './routes/Welcome.svelte'

  let menuOpen = $state(false)

  /** The page behind the open menu is inert: no focus, no clicks, hidden from screen readers. */
  function inertWhen(node: HTMLElement, on: boolean) {
    node.toggleAttribute('inert', on)
    return { update: (next: boolean) => node.toggleAttribute('inert', next) }
  }
  const screen = $derived(appState.seeds.length === 0 || route.name === 'welcome' ? 'welcome' : 'calculator')

  // A shared link: its seed applies at once (so the welcome screen is skipped), its recipe once data is loaded.
  const initial = parseHash(location.hash)
  applyLinkSeed(appState, initial)
  let pending = $state<Link | null>(initial)
  /** a recipe id from a link that the data does not have */
  let unknownRecipe = $state<string | null>(null)

  $effect(() => {
    if (pending && datasetState.status === 'ready' && datasetState.dataset) {
      unknownRecipe =
        applyLinkRecipe(appState, datasetState.dataset, pending) === 'unknown' ? pending.recipeId! : null
      pending = null
    }
  })

  // With no active seed (all deleted) the address must not keep the old seed: a reload would re-add it.
  $effect(() => {
    if (!appState.activeSeed && location.hash.startsWith('#/r/'))
      history.replaceState(history.state, '', '#/')
  })

  // The page language and title follow the UI language (screen readers, hyphenation, tab title).
  document.documentElement.lang = currentLocale()
  document.title = m.app_title()

  onMount(() => {
    void datasetState.reload()
    const onHash = () => {
      const link = parseHash(location.hash)
      if (!link.recipeId) return
      applyLinkSeed(appState, link)
      pending = link
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  })
</script>

<div class="wrap" data-testid="app-root">
  <Header onmenu={() => (menuOpen = true)} brand={screen !== 'welcome'} />
  <div class="main" data-testid="main-content" use:inertWhen={menuOpen}>
    {#if screen === 'welcome'}
      <Welcome />
    {:else}
      <LoadState />
      {#if unknownRecipe}
        <p class="notice" role="status">{m.link_unknown_recipe({ id: unknownRecipe })}</p>
      {/if}
      {#if datasetState.status === 'ready' && !pending}
        <Calculator />
      {/if}
    {/if}
  </div>
  {#if menuOpen}
    <MenuDrawer onclose={() => (menuOpen = false)} />
  {/if}
</div>

<style>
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
