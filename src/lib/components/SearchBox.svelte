<script lang="ts">
  /**
   * Always-visible recipe search (ARIA combobox). Results open in a panel over the page while there is text:
   * every tab and every metal, metal names count as search words ("copper axe", "медный топор").
   * Arrows move, Enter picks (the first result when none is highlighted), Escape or a click outside closes.
   */
  import { rank } from '../core/search'
  import { allEntries, type Entry } from '../data/entries'
  import { browsePlace } from '../data/select'
  import { nameIn, type Dataset, type Locale } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { isMacLike } from '../platform'
  import { useStores } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

  const { appState } = useStores()

  /** a real space before the English name: Svelte trims literal ones, and screen readers need it */
  const SP = ' '

  let { dataset, locale, onselect }: { dataset: Dataset; locale: Locale; onselect: (sel: string) => void } =
    $props()

  let query = $state('')
  let input: HTMLInputElement | undefined = $state()
  const isMac = isMacLike()

  /**
   * Ctrl+K / Cmd+K from anywhere on the page focuses the search. Matched by the physical key (`code`), so it
   * also works on non-Latin layouts, where `key` is e.g. "л".
   */
  function onWindowKeydown(ev: KeyboardEvent) {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (ev.code === 'KeyK' || ev.key.toLowerCase() === 'k')) {
      if (document.querySelector('[aria-modal="true"]')) return // a modal (the menu) is open: leave the page alone
      ev.preventDefault()
      input?.focus()
      input?.select()
    }
  }
  let activeIndex = $state(-1)
  const all = $derived(allEntries(dataset, locale))
  const open = $derived(query.trim().length > 0)
  const results = $derived(open ? rank(all, query, (e) => e.fields) : [])

  function close() {
    query = ''
    activeIndex = -1
  }

  function pick(e: Entry) {
    appState.setUi(browsePlace(e.recipe))
    onselect(e.sel)
    close()
  }

  function onkeydown(ev: KeyboardEvent) {
    if (ev.key === 'Escape') return close()
    if (!open || !results.length) return
    const n = results.length
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault()
      const step = ev.key === 'ArrowDown' ? 1 : -1
      activeIndex = activeIndex < 0 ? (step > 0 ? 0 : n - 1) : (activeIndex + step + n) % n
      document.getElementById(`recipe-opt-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' })
    } else if (ev.key === 'Enter') {
      ev.preventDefault()
      pick(results[Math.max(activeIndex, 0)]!)
    }
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div class="searchbar">
  <div class="field">
    <label>
      <span class="sr-only">{m.search_label()}</span>
      <svg class="lens" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2" />
        <path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
      <input
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls="recipe-results"
        aria-activedescendant={open && activeIndex >= 0 ? `recipe-opt-${activeIndex}` : undefined}
        bind:this={input}
        bind:value={query}
        aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
        oninput={() => (activeIndex = -1)}
        {onkeydown}
        placeholder={m.search_placeholder()}
        autocomplete="off"
        enterkeyhint="go"
      />
    </label>
    {#if !query}
      <kbd class="kbd" aria-hidden="true">{isMac ? m.search_shortcut_mac() : m.search_shortcut()}</kbd>
    {/if}
  </div>

  {#if open}
    <div class="backdrop" role="presentation" onclick={close}></div>
    <div class="panel">
      <p class="found" role="status">{m.search_found({ count: results.length })}</p>
      <div class="list" id="recipe-results" role="listbox" aria-label={m.search_results()}>
        {#each results as e, i (e.recipe.id)}
          <button
            class="item"
            class:active={i === activeIndex}
            type="button"
            id="recipe-opt-{i}"
            role="option"
            aria-selected={i === activeIndex}
            tabindex="-1"
            data-testid="search-result"
            data-recipe={e.recipe.id}
            onclick={() => pick(e)}
          >
            <Icon index={e.recipe.output.icon} />
            <span class="nm">
              <span class="title">
                {e.title}{e.recipe.output.count > 1 ? ` ×${e.recipe.output.count}` : ''}
              </span>
              {#if e.alt}{SP}<span class="alt">{e.alt}</span>{/if}
              <small>
                {e.metalName ? `${e.metalName} · ` : ''}{m.picker_from({
                  input: nameIn(e.recipe.input.name, locale),
                })}
              </small>
            </span>
          </button>
        {:else}
          <p class="note empty">{m.picker_empty()}</p>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .searchbar {
    position: sticky;
    top: 0;
    z-index: 20;
    padding: 6px 0;
    margin: -6px 0;
    background: var(--bg);
  }
  .field,
  .field label {
    position: relative;
    display: block;
  }
  .lens {
    position: absolute;
    left: 12px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--muted);
    pointer-events: none;
    z-index: 3;
  }
  input {
    width: 100%;
    padding-left: 38px;
    border-radius: 10px;
    position: relative;
    z-index: 2;
  }
  .kbd {
    position: absolute;
    right: 10px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 3;
    pointer-events: none;
    font: 600 12px/1 var(--mono);
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 4px 6px;
    background: var(--bg);
  }
  @media (pointer: coarse) {
    .kbd {
      display: none;
    }
  }
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 1;
    background: rgb(0 0 0 / 0.35);
  }
  .panel {
    position: absolute;
    z-index: 2;
    left: 0;
    right: 0;
    top: calc(100% - 2px);
    max-height: min(70vh, 640px);
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    box-shadow: 0 18px 40px -16px rgb(0 0 0 / 0.55);
    overflow: hidden;
  }
  @media (max-width: 720px) {
    /* phone: the results fill the screen below the search bar */
    .panel {
      max-height: calc(100dvh - 70px);
      border-radius: 10px 10px 0 0;
    }
  }
  .found {
    margin: 0;
    padding: 8px 12px;
    font-size: 13px;
    color: var(--muted);
    border-bottom: 1px solid var(--line);
  }
  .list {
    overflow: auto;
    overscroll-behavior: contain;
    padding: 6px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
    gap: 6px;
    align-content: start;
  }
  .item {
    min-height: 52px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: var(--bg);
    cursor: pointer;
    text-align: left;
    min-width: 0;
  }
  .item:hover {
    border-color: var(--line);
  }
  .item.active {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, var(--panel));
  }
  .nm {
    min-width: 0;
    line-height: 1.2;
    font-size: 13.5px;
    overflow-wrap: anywhere;
  }
  .title {
    display: block;
  }
  .alt {
    display: block;
    color: var(--muted);
    font-size: 12px;
  }
  .nm small {
    display: block;
    color: var(--muted);
    font-size: 12px;
  }
  .empty {
    grid-column: 1 / -1;
    padding: 8px;
  }
</style>
