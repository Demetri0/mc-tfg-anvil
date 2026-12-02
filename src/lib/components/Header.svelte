<script lang="ts">
  import { m } from '../paraglide/messages.js'
  import { appState } from '../state/stores.svelte'
  import LocaleSwitch from './LocaleSwitch.svelte'
  import SeedSwitcher from './SeedSwitcher.svelte'

  let { onmanage, brand = true }: { onmanage: () => void; brand?: boolean } = $props()
</script>

<header class="top">
  {#if brand}
    <a class="brand" href="#/">
      <span class="title">{m.app_title()}</span>
      <span class="tag">{m.app_tagline()}</span>
    </a>
  {:else}
    <span></span>
  {/if}
  <div class="controls">
    {#if appState.seeds.length}
      <SeedSwitcher {onmanage} />
    {/if}
    <LocaleSwitch />
    <a class="about" href="#/welcome">{m.nav_about()}</a>
  </div>
</header>
{#if appState.newerVersion}
  <p class="notice" role="status">{m.state_newer()}</p>
{:else if !appState.persistent}
  <p class="notice" role="status">{m.storage_unavailable()}</p>
{/if}

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
  }
  .brand {
    display: grid;
    color: inherit;
    text-decoration: none;
    min-height: 44px;
    align-content: center;
  }
  .title {
    font-family: var(--display);
    font-size: 24px;
    line-height: 1.1;
  }
  .tag {
    color: var(--muted);
    font-size: 12px;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    min-width: 0;
  }
  .about {
    color: var(--accent);
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
  .notice {
    margin: 0;
    padding: 8px 12px;
    border-radius: 6px;
    background: var(--neg-bg);
    color: var(--neg);
    font-size: 13px;
  }
</style>
