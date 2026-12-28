<script lang="ts">
  /**
   * Always-visible recipe search (ARIA combobox). Results open in a panel over the page while there is text:
   * every group and every metal, metal names count as search words ("copper axe", "медный топор").
   * Arrows move, Enter picks (the first result when none is highlighted), Escape or a click outside closes.
   */
  import { tick } from 'svelte'
  import {
    favouriteResults,
    metalMatches,
    relaxedSearch,
    searchEntries,
    searchResults,
    type SearchResult,
  } from '../data/entries'
  import { browseMetal, browsePlace } from '../data/select'
  import { altName, isWeld, nameIn, withAlt } from '../data/view/names'
  import type { Dataset, Locale, Metal } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { isMacLike } from '../platform'
  import { useStores } from '../state/stores.svelte'
  import { recentGoals } from '../prefs'
  import Icon from './Icon.svelte'

  const { appState } = useStores()

  /** a real space before the English name: Svelte trims literal ones, and screen readers need it */
  const SP = ' '

  let { dataset, locale, onselect }: { dataset: Dataset; locale: Locale; onselect: (sel: string) => void } =
    $props()

  let query = $state('')
  let showing = $state(false)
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
      showing = true
      input?.focus()
      input?.select()
    }
  }
  let activeIndex = $state(-1)
  const all = $derived(searchEntries(dataset, locale))
  const typing = $derived(query.trim().length > 0)
  const favourites = $derived(favouriteResults(all, appState.favourites))
  /** read when the panel opens: another tab or the card may have added one since */
  let recentIds = $state<string[]>([])
  $effect(() => {
    if (showing) recentIds = recentGoals.get()
  })
  const recents = $derived(
    favouriteResults(
      all,
      recentIds.filter((id) => !appState.isFavourite(id)),
    ),
  )
  const open = $derived(showing && (typing || favourites.length > 0 || recents.length > 0))
  /** the metal being browsed: results made of it come first and open in it */
  const here = $derived(
    ['other', 'fav'].includes(appState.ui.group ?? '') ? undefined : browseMetal(dataset, appState.ui.metal),
  )
  const exact = $derived(typing ? searchResults(all, query, here, appState.favourites) : [])
  /** nothing with every word: the results without the word that matches nothing */
  const relaxed = $derived(
    typing && !exact.length ? relaxedSearch(all, query, here, appState.favourites) : null,
  )
  const PAGE_SIZE = 30
  let list: HTMLElement | undefined = $state()
  let visibleCount = $state(PAGE_SIZE)
  $effect(() => {
    void query
    visibleCount = PAGE_SIZE
    if (list) list.scrollTop = 0
  })
  function revealOnScroll(ev: Event) {
    const el = ev.currentTarget as HTMLElement
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 200) visibleCount += PAGE_SIZE
  }
  const results = $derived(typing ? (relaxed?.results ?? exact) : [...favourites, ...recents])
  /** metals the query names whole: their pages come first ("медь", "кованое железо") */
  const metalRows = $derived(typing ? metalMatches(dataset, query) : [])
  /** every row the keyboard moves through: metal pages, then items */
  const rowCount = $derived(metalRows.length + results.length)
  const metalsByKey = $derived(new Map(dataset.metals.map((x) => [x.key, x])))
  /** the option's metal, unless its title already names it ("Оголовье топора (Медь)" needs no "Медь") */
  function shownMetal(res: SearchResult, title: string): string | undefined {
    const x = res.option.goal.metal ? metalsByKey.get(res.option.goal.metal) : undefined
    if (!x || !res.option.metalName) return undefined
    return title.toLowerCase().includes(nameIn(x.name, locale).toLowerCase())
      ? undefined
      : res.option.metalName
  }

  /**
   * The room above the on-screen keyboard: `dvh` does not shrink for it (iOS, Android by default), the visual
   * viewport does. The panel never reaches below it, so its last rows are not hidden under the keyboard.
   */
  let panel: HTMLElement | undefined = $state()
  let fit = $state<number>()
  $effect(() => {
    const vv = window.visualViewport
    if (!open || !panel || !vv) return
    const el = panel
    const refit = () => (fit = Math.max(160, vv.offsetTop + vv.height - el.getBoundingClientRect().top - 8))
    refit()
    vv.addEventListener('resize', refit)
    vv.addEventListener('scroll', refit)
    return () => {
      vv.removeEventListener('resize', refit)
      vv.removeEventListener('scroll', refit)
    }
  })

  /** the count for screen readers, once typing pauses: announced on every key it interrupts the typing */
  let announced = $state('')
  $effect(() => {
    const text = typing
      ? relaxed
        ? m.search_without({ word: relaxed.without })
        : m.search_found({ count: results.length })
      : ''
    const t = setTimeout(() => (announced = text), 600)
    return () => clearTimeout(t)
  })

  function close() {
    query = ''
    showing = false
    activeIndex = -1
  }

  function pick({ entry, option }: SearchResult) {
    appState.setUi(browsePlace(option.goal))
    onselect(entry.sel)
    close()
  }

  /** a metal row opens that metal's page, as the metal menu does */
  function pickMetal(x: Metal) {
    appState.setUi({ metal: x.key, group: 'tool' })
    close()
  }

  function pickRow(i: number) {
    if (i < metalRows.length) pickMetal(metalRows[i]!)
    else pick(results[i - metalRows.length]!)
  }

  async function onkeydown(ev: KeyboardEvent) {
    if (ev.key === 'Escape') return close()
    if (!open || !rowCount) return
    const n = rowCount
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault()
      const step = ev.key === 'ArrowDown' ? 1 : -1
      activeIndex = activeIndex < 0 ? (step > 0 ? 0 : n - 1) : (activeIndex + step + n) % n
      visibleCount = Math.max(visibleCount, activeIndex - metalRows.length + 1)
      await tick()
      document.getElementById(`recipe-opt-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' })
    } else if (ev.key === 'Enter') {
      ev.preventDefault()
      pickRow(Math.max(activeIndex, 0))
    }
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div
  class="searchbar"
  onfocusout={(ev) => {
    // null: a click on something unfocusable (Safari never focuses buttons on click); the backdrop handles those
    const to = ev.relatedTarget as Node | null
    if (to && !ev.currentTarget.contains(to)) close()
  }}
>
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
        onfocus={() => (showing = true)}
        onclick={() => (showing = true)}
        oninput={() => {
          showing = true
          activeIndex = -1
        }}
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
    <div class="panel" bind:this={panel} style:--fit={fit === undefined ? undefined : `${fit}px`}>
      <p class="found" aria-hidden={typing ? 'true' : undefined} role={typing ? undefined : 'status'}>
        {typing
          ? relaxed
            ? m.search_without({ word: relaxed.without })
            : m.search_found({ count: results.length })
          : favourites.length
            ? m.fav_title()
            : m.search_recent()}
      </p>
      {#if typing}<p class="sr-only" role="status" data-testid="search-announce">{announced}</p>{/if}
      <div
        bind:this={list}
        class="list"
        id="recipe-results"
        role="listbox"
        aria-label={m.search_results()}
        onscroll={revealOnScroll}
      >
        {#each metalRows as x, i (x.key)}
          <button
            class={['item', { active: i === activeIndex }]}
            type="button"
            id="recipe-opt-{i}"
            role="option"
            aria-selected={i === activeIndex}
            tabindex="-1"
            aria-setsize={rowCount}
            aria-posinset={i + 1}
            data-testid="search-metal"
            onclick={() => pickMetal(x)}
          >
            {#if x.icon !== undefined}<Icon index={x.icon} />{/if}
            <span class="nm">
              <span class="title">{withAlt(x.name, locale)}</span>
              <small>{m.search_metal_page()}</small>
            </span>
          </button>
        {/each}
        {#each results.slice(0, visibleCount) as res, j (res.option.goal.id)}
          {const i = $derived(j + metalRows.length)}
          {#if !typing && favourites.length && j === favourites.length}
            <p class="group" role="presentation">{m.search_recent()}</p>
          {/if}
          {const r = $derived(res.option.goal)}
          {const n = $derived(res.entry.options.length)}
          <!-- titled by the item it opens, as in Favourites and on the card -->
          {const title = $derived(nameIn(r.output.name, locale))}
          {const alt = $derived(altName(r.output.name, locale))}
          {const metal = $derived(shownMetal(res, title))}
          <button
            class={['item', { active: i === activeIndex }]}
            type="button"
            id="recipe-opt-{i}"
            role="option"
            aria-selected={i === activeIndex}
            tabindex="-1"
            aria-setsize={rowCount}
            aria-posinset={i + 1}
            data-testid="search-result"
            data-recipe={r.id}
            data-favourite={typing && appState.isFavourite(r.id) ? 'true' : undefined}
            onclick={() => pick(res)}
          >
            <Icon index={r.output.icon} />
            {#if typing && appState.isFavourite(r.id)}
              <span class="sr-only">{m.fav_marker()}</span>
            {/if}
            <span class="nm">
              <span class="title">
                {title}{r.output.count > 1 ? ` ×${r.output.count}` : ''}
              </span>
              {#if alt}{SP}<span class="alt">{alt}</span>{/if}
              <small>
                {isWeld(r)
                  ? m.search_weld({
                      a: nameIn(r.inputs[0].name, locale),
                      b: nameIn(r.inputs[1].name, locale),
                    })
                  : m.picker_from({ input: nameIn(r.input.name, locale) })}{n > 1
                  ? ` · ${m.search_metals({ count: n })}`
                  : ''}
              </small>
            </span>
            <span class="metal">
              {#if metal}{metal}<br />{/if}<span class="tier">{m.tier_short({ tier: r.tier })}</span>
            </span>
          </button>
        {:else}
          {#if !metalRows.length}<p class="note empty">{m.search_empty()}</p>{/if}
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
    max-height: min(70vh, 640px, var(--fit, 100vh));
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
      max-height: min(calc(100dvh - 70px), var(--fit, 100dvh));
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
    /* rows as tall as their content: in the height-limited panel auto rows shrank to the 52 px minimum and overlapped */
    grid-auto-rows: max-content;
    gap: 2px;
    align-content: start;
  }
  .item {
    position: relative;
    min-height: 52px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border: 1px solid transparent;
    border-radius: 6px;
    background-color: var(--bg);
    cursor: pointer;
    text-align: left;
    min-width: 0;
  }
  .item:hover,
  .item.active {
    background-image: linear-gradient(var(--veil), var(--veil));
  }
  .item:hover:not(.active) {
    border-color: var(--hover-edge);
  }
  .item.active {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .item[data-favourite]::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    width: 10px;
    height: 10px;
    background: var(--accent);
    clip-path: polygon(0 0, 100% 0, 0 100%);
    border-top-left-radius: 5px;
    pointer-events: none;
  }
  .nm {
    flex: 1;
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
  .metal {
    flex: none;
    max-width: 40%;
    text-align: right;
    font-size: 12.5px;
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .group {
    margin: 6px 4px 2px;
    font-size: 12px;
    color: var(--muted);
  }
  .tier {
    font-family: var(--mono);
    font-size: 11px;
  }
  .empty {
    padding: 8px;
  }
</style>
