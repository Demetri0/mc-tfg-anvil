<script lang="ts">
  import { onMount } from 'svelte'
  import Header from './lib/components/Header.svelte'
  import LoadState from './lib/components/LoadState.svelte'
  import MenuDrawer from './lib/components/MenuDrawer.svelte'
  import { route } from './lib/router.svelte'
  import { parseHash, type Link } from './lib/share'
  import { applyLinkRecipe, applyLinkSeed } from './lib/state/links'
  import { appState, datasetState } from './lib/state/stores.svelte'
  import Calculator from './routes/Calculator.svelte'
  import Welcome from './routes/Welcome.svelte'

  let menuOpen = $state(false)
  const screen = $derived(appState.seeds.length === 0 || route.name === 'welcome' ? 'welcome' : 'calculator')

  // A shared link: its seed applies at once (so the welcome screen is skipped), its recipe once data is loaded.
  let pending = $state<Link | null>(parseHash(location.hash))
  applyLinkSeed(appState, pending!)

  $effect(() => {
    if (pending && datasetState.status === 'ready' && datasetState.dataset) {
      applyLinkRecipe(appState, datasetState.dataset, pending)
      pending = null
    }
  })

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
  {#if screen === 'welcome'}
    <Welcome />
  {:else}
    <LoadState />
    {#if datasetState.status === 'ready' && !pending}
      <Calculator />
    {/if}
  {/if}
  {#if menuOpen}
    <MenuDrawer onclose={() => (menuOpen = false)} />
  {/if}
</div>
