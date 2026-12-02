<script lang="ts">
  import { onMount } from 'svelte'
  import Header from './lib/components/Header.svelte'
  import LoadState from './lib/components/LoadState.svelte'
  import { route } from './lib/router.svelte'
  import { appState, datasetState } from './lib/state/stores.svelte'
  import Calculator from './routes/Calculator.svelte'
  import Welcome from './routes/Welcome.svelte'

  const screen = $derived(appState.seeds.length === 0 || route.name === 'welcome' ? 'welcome' : 'calculator')

  onMount(() => {
    void datasetState.reload()
  })
</script>

<div class="wrap" data-testid="app-root">
  <Header onmanage={() => {}} />
  {#if screen === 'welcome'}
    <Welcome />
  {:else}
    <LoadState />
    {#if datasetState.status === 'ready'}
      <Calculator />
    {/if}
  {/if}
</div>
