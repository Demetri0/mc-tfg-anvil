<script lang="ts">
  /** Compact top bar: the title, a chip with the active seed, and the menu button. Both buttons open the menu. */
  import { reduceMotion } from '../platform'
  import GithubStars from './GithubStars.svelte'
  import { m } from '../paraglide/messages.js'
  import { currentSeedLabel } from '../i18n/labels'
  import { useStores } from '../state/stores.svelte'

  const { appState, datasetState } = useStores()

  let menuButton: HTMLButtonElement = $state()!

  function openMenu() {
    const active = document.activeElement
    onmenu(active instanceof HTMLElement && active !== document.body ? active : menuButton)
  }

  let { onmenu, brand = true }: { onmenu: (opener: HTMLElement) => void; brand?: boolean } = $props()
</script>

<header class="top">
  {#if brand}
    <!-- the calculator is the only page with the title: going "home" is going to its top, not a new step -->
    <a
      class="brand"
      href="#/"
      onclick={(e) => {
        e.preventDefault()
        window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' })
      }}
    >
      <span class="title">{m.app_title()}</span>
      <!-- on a narrow screen the pack name shortens, its version stays whole -->
      <span class="tag">
        <span class="pack-name">{m.app_tagline()}</span>{#if datasetState.packVersion}<span
            class="pack"
            data-testid="pack-version"
          >
            {datasetState.packVersion}
          </span>{/if}
      </span>
    </a>
  {:else}
    <span></span>
  {/if}
  <div class="controls">
    <!-- the header has no room for it on a phone; the menu shows it there -->
    <span class="wide-only"><GithubStars /></span>
    {#if appState.seed}
      {const cur = $derived(appState.seed)}
      {const label = $derived(currentSeedLabel(cur))}
      <button class={['chip', { link: cur.fromLink && !cur.entry }]} type="button" onclick={openMenu}>
        <span class="dot" aria-hidden="true"></span>
        <span class="name">{label}</span>
        {#if cur.fromLink && !cur.entry}
          <svg class="from" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
          </svg>
          <span class="sr-only">{m.seed_from_link()}</span>
        {/if}
      </button>
    {/if}
    <button bind:this={menuButton} class="menu" type="button" onclick={openMenu} aria-label={m.nav_menu()}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
    </button>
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
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
  }
  .brand {
    flex: 1 1 auto;
    overflow: hidden;
    display: grid;
    color: inherit;
    text-decoration: none;
    min-height: var(--tap);
    align-content: center;
    min-width: 0;
  }
  .title,
  .pack-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title {
    font-family: var(--display);
    font-size: clamp(18px, 5vw, 24px);
    line-height: 1.1;
  }
  .tag {
    display: flex;
    gap: 0.35em;
    align-items: baseline;
    min-width: 0;
    color: var(--muted);
    font-size: 12px;
  }
  .pack {
    flex: none;
    font-family: var(--mono);
    font-size: 11px;
  }
  .controls {
    flex: none;
    display: flex;
    gap: 6px;
    align-items: center;
    min-width: 0;
  }
  .wide-only {
    display: contents;
  }
  @media (max-width: 599px) {
    .wide-only {
      display: none;
    }
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
    max-width: min(42vw, 220px);
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--panel);
    cursor: pointer;
    font-size: 14px;
  }
  .chip .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--brand);
    box-shadow: 0 0 6px var(--brand);
  }
  .chip.link .dot {
    background: var(--muted);
    box-shadow: none;
  }
  .chip .from {
    flex: none;
    color: var(--muted);
  }
  .chip .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .menu {
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--panel);
    cursor: pointer;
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
