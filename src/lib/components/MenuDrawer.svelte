<script lang="ts">
  /** The menu drawer: seed library, language, theme and the about link. Slides in from the right. */
  import { onMount, tick } from 'svelte'
  import { parseSeed } from '../core/seed'
  import { m } from '../paraglide/messages.js'
  import { navigate } from '../router.svelte'
  import { seedLabel } from '../state/seed-label'
  import { useStores } from '../state/stores.svelte'
  import { getTheme, setTheme, type Theme } from '../theme'
  import type { HitOrder } from '../core/solver'
  import type { RulerLook } from '../prefs'
  import LocaleSwitch from './LocaleSwitch.svelte'
  import PackSwitch from './PackSwitch.svelte'
  import GithubStars from './GithubStars.svelte'

  const { appState, view } = useStores()

  let { onclose }: { onclose: () => void } = $props()

  let input = $state('')
  let name = $state('')
  let tried = $state(false)
  let confirmDuplicate = $state(false)
  let editing = $state<string | null>(null)
  let editName = $state('')
  let deleting = $state<string | null>(null)
  let adding = $state(false)
  let theme = $state<Theme>(getTheme())
  const rulers: { value: RulerLook; label: () => string }[] = [
    { value: 'standard', label: m.ruler_standard },
    { value: 'simple', label: m.ruler_simple },
  ]
  const orders: { value: HitOrder; label: () => string }[] = [
    { value: 'runs', label: m.order_runs },
    { value: 'pairs', label: m.order_pairs },
  ]
  const themes: { value: Theme; label: () => string }[] = [
    { value: 'system', label: m.theme_system },
    { value: 'light', label: m.theme_light },
    { value: 'dark', label: m.theme_dark },
  ]

  const parsed = $derived(parseSeed(input))
  const duplicate = $derived(
    parsed ? appState.seeds.some((s) => parseSeed(s.input)?.value === parsed.value) : false,
  )

  function add(e: SubmitEvent) {
    e.preventDefault()
    tried = true
    if (!parsed) return
    if (duplicate && !confirmDuplicate) {
      confirmDuplicate = true
      return
    }
    appState.addSeed(input, name)
    closeAdd()
  }

  function closeAdd() {
    adding = false
    input = ''
    name = ''
    tried = false
    confirmDuplicate = false
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose()
  }

  // Modal behaviour: focus moves in on open, Tab stays inside, focus returns to the opener on close.
  let sheet: HTMLElement | undefined = $state()
  const focusables = () =>
    [...(sheet?.querySelectorAll<HTMLElement>('button, input, select, a[href]') ?? [])].filter(
      (el) => !(el as HTMLButtonElement).disabled,
    )

  function trapTab(e: KeyboardEvent) {
    if (e.key !== 'Tab') return
    const els = focusables()
    if (!els.length) return
    const first = els[0]!
    const last = els[els.length - 1]!
    if (e.shiftKey && (document.activeElement === first || !sheet?.contains(document.activeElement))) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (document.activeElement === last || !sheet?.contains(document.activeElement))) {
      e.preventDefault()
      first.focus()
    }
  }

  onMount(() => {
    // the element that opened the menu; a click on a touch screen may not focus it, so fall back to the menu button
    const active = document.activeElement
    const opener =
      active instanceof HTMLElement && active !== document.body
        ? active
        : document.querySelector<HTMLElement>('[data-menu-button]')
    sheet?.querySelector<HTMLElement>('.head button')?.focus()
    return () => {
      void tick().then(() => opener?.isConnected && opener.focus())
    }
  })
</script>

<svelte:window {onkeydown} />

<div class="backdrop" role="presentation" onclick={onclose}></div>
<div
  class="sheet"
  role="dialog"
  aria-modal="true"
  aria-labelledby="menu-title"
  tabindex="-1"
  bind:this={sheet}
  onkeydown={trapTab}
>
  <div class="head">
    <h1 id="menu-title">{m.nav_menu()}</h1>
    <button class="btn" type="button" onclick={onclose}>{m.close()}</button>
  </div>

  <h2>{m.seed_library_title()}</h2>

  {#if appState.seed?.fromLink && !appState.seed.entry}
    <div class="linkseed">
      <span class="grow-text">
        {m.seed_from_link_title()}
        <small>{appState.seed.input}</small>
      </span>
      <button class="btn primary" type="button" onclick={() => appState.saveLinkSeed()}>
        {m.seed_save_link()}
      </button>
    </div>
  {/if}

  <ul class="list">
    {#each appState.seeds as s (s.id)}
      {const active = $derived(s.id === appState.seed?.entry?.id)}
      <li class={{ active }}>
        {#if editing === s.id}
          <form
            class="edit"
            onsubmit={(e) => {
              e.preventDefault()
              appState.renameSeed(s.id, editName)
              editing = null
            }}
          >
            <!-- svelte-ignore a11y_autofocus -->
            <input
              bind:value={editName}
              aria-label={m.seed_name_label()}
              placeholder={seedLabel({ ...s, name: '' })}
              autocomplete="off"
              autofocus
              onkeydown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  editing = null
                }
              }}
            />
            <button class="icon ok" type="submit" aria-label={m.save()} title={m.save()}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              class="icon"
              type="button"
              aria-label={m.cancel()}
              title={m.cancel()}
              onclick={() => (editing = null)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                />
              </svg>
            </button>
          </form>
        {:else if deleting === s.id}
          <div class="confirm">
            <p>{m.seed_delete_confirm({ name: seedLabel(s) })}</p>
            <div class="pair">
              <button
                class="btn danger"
                type="button"
                onclick={() => {
                  appState.deleteSeed(s.id)
                  deleting = null
                }}
              >
                {m.seed_delete()}
              </button>
              <button class="btn" type="button" onclick={() => (deleting = null)}>{m.cancel()}</button>
            </div>
          </div>
        {:else}
          <div class="row">
            <button
              class="pick"
              type="button"
              aria-label={active ? undefined : m.seed_use_named({ name: seedLabel(s) })}
              aria-current={active ? 'true' : undefined}
              disabled={active}
              onclick={() => appState.setActiveSeed(s.id)}
            >
              <b>{seedLabel(s)}</b>
              {#if active}<span class="badge">{m.seed_active()}</span>{/if}
              <small>{s.input}</small>
            </button>
            <button
              class="icon"
              type="button"
              aria-label={m.seed_rename()}
              title={m.seed_rename()}
              onclick={() => {
                editing = s.id
                editName = s.name
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              class="icon"
              type="button"
              aria-label={m.seed_delete()}
              title={m.seed_delete()}
              onclick={() => (deleting = s.id)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13M10 11v6M14 11v6"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>

  {#if !adding}
    <button class="btn add-open" type="button" onclick={() => (adding = true)}>
      <span aria-hidden="true">＋</span>
      {m.seed_add()}
    </button>
  {:else}
    <form class="add" onsubmit={add} novalidate>
      <label>
        <span>{m.seed_label()}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          bind:value={input}
          autofocus
          oninput={() => (confirmDuplicate = false)}
          autocomplete="off"
          spellcheck="false"
          aria-invalid={tried && !parsed}
        />
      </label>
      <label>
        <span>{m.seed_name_label()}</span>
        <input bind:value={name} autocomplete="off" />
      </label>
      {#if tried && !parsed}
        <p class="err">{m.seed_invalid()}</p>
      {:else if confirmDuplicate}
        <p class="warn">{m.seed_duplicate()}</p>
      {:else if parsed?.fromText}
        <p class="note">{m.seed_text_hint({ value: String(parsed.value) })}</p>
      {/if}
      <div class="actions">
        <button class="btn primary" type="submit">{m.save()}</button>
        <button class="btn" type="button" onclick={closeAdd}>{m.cancel()}</button>
      </div>
    </form>
  {/if}

  <section class="settings">
    <h2>{m.settings_title()}</h2>
    <LocaleSwitch />
    <PackSwitch />
    <fieldset class="theme">
      <legend>{m.theme_label()}</legend>
      <div class="segs">
        {#each themes as t (t.value)}
          <label class="seg">
            <input
              type="radio"
              name="theme"
              value={t.value}
              checked={theme === t.value}
              onchange={() => {
                theme = t.value
                setTheme(t.value)
              }}
            />
            <span>{t.label()}</span>
          </label>
        {/each}
      </div>
    </fieldset>
    <fieldset class="theme" data-testid="ruler-look">
      <legend>{m.ruler_label()}</legend>
      <div class="segs" style:grid-template-columns="repeat({rulers.length}, minmax(0, 1fr))">
        {#each rulers as r (r.value)}
          <label class="seg">
            <input
              type="radio"
              name="ruler"
              value={r.value}
              checked={view.rulerLook === r.value}
              onchange={() => (view.rulerLook = r.value)}
            />
            <span>{r.label()}</span>
          </label>
        {/each}
      </div>
    </fieldset>
    <fieldset class="theme" data-testid="hit-order">
      <legend>{m.order_label()}</legend>
      <div class="segs" style:grid-template-columns="repeat({orders.length}, minmax(0, 1fr))">
        {#each orders as o (o.value)}
          <label class="seg">
            <input
              type="radio"
              name="order"
              value={o.value}
              checked={view.hitOrder === o.value}
              onchange={() => (view.hitOrder = o.value)}
            />
            <span>{o.label()}</span>
          </label>
        {/each}
      </div>
      <p class="hint">{view.hitOrder === 'pairs' ? m.order_pairs_hint() : m.order_runs_hint()}</p>
    </fieldset>
    <!-- not last: github-buttons draws it in a closed shadow root that trapTab cannot see, so the last item must be
         one it can -->
    <GithubStars />
    <a
      class="about"
      href="#/welcome"
      onclick={(e) => {
        e.preventDefault()
        onclose()
        navigate('welcome')
      }}
    >
      {m.nav_about()}
    </a>
  </section>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 0.45);
    z-index: 100; /* above the sticky search bar (20) */
  }
  .sheet {
    position: fixed;
    z-index: 101;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(400px, 92vw);
    overflow: auto;
    overscroll-behavior: contain;
    background: var(--panel);
    border-left: 1px solid var(--line);
    padding: max(14px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
      max(16px, env(safe-area-inset-bottom)) 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    box-shadow: -18px 0 40px -20px rgb(0 0 0 / 0.5);
  }
  @media (prefers-reduced-motion: no-preference) {
    .sheet {
      animation: slide-in 0.18s ease-out;
    }
  }
  @keyframes slide-in {
    from {
      transform: translateX(100%);
    }
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  h1 {
    font-size: 20px;
  }
  .list {
    min-width: 0;
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  li {
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 6px;
  }
  .edit {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .edit input {
    flex: 1 1 auto;
    width: 0; /* let flex size it: the default input width would push the row past the drawer */
    min-width: 0;
  }
  .icon.ok {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-fg);
  }
  .confirm {
    display: grid;
    gap: 8px;
    padding: 2px;
  }
  .confirm p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }
  li.active {
    border-color: var(--accent);
  }
  .row {
    display: flex;
    flex-wrap: nowrap;
    gap: 6px;
    align-items: center;
  }
  .pick {
    flex: 1 1 auto;
    min-width: 0;
    min-height: var(--tap);
    text-align: left;
    background: none;
    border: 0;
    padding: 2px 4px;
    cursor: pointer;
    border-radius: 6px;
    overflow-wrap: anywhere;
  }
  .pick:disabled {
    cursor: default;
    color: inherit;
  }
  .pick small {
    display: block;
    font-family: var(--mono);
    color: var(--muted);
    font-size: 12px;
  }
  .icon {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    border: 1px solid var(--line);
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
  }
  .icon:hover {
    border-color: var(--muted);
  }
  .badge {
    font-size: 11px;
    color: var(--accent);
    margin-left: 6px;
  }
  .add-open {
    width: 100%;
    border-style: dashed;
    color: var(--accent);
  }
  .actions {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 6px;
  }
  .add {
    display: grid;
    gap: 8px;
    border-top: 1px solid var(--line);
    padding-top: 12px;
  }
  .add label {
    display: grid;
    gap: 4px;
  }
  .add label span {
    font-size: 12px;
    color: var(--muted);
  }
  .add input {
    width: 100%;
    font-family: var(--mono);
  }
  .err,
  .warn {
    margin: 0;
    font-size: 13px;
    color: var(--neg);
  }
  .settings {
    display: grid;
    gap: 12px;
    border-top: 1px solid var(--line);
    padding-top: 12px;
  }
  .settings :global(select) {
    width: 100%;
  }
  .theme {
    border: 0;
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  .theme legend {
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: 6px;
    padding: 0;
  }
  .segs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border: 1px solid var(--line);
    border-radius: 8px;
    overflow: hidden;
  }
  .seg {
    position: relative;
    display: grid;
    place-items: center;
    min-height: var(--tap);
    cursor: pointer;
    font-size: 14px;
    text-align: center;
    padding: 0 4px;
  }
  .seg + .seg {
    border-left: 1px solid var(--line);
  }
  .seg input {
    position: absolute;
    opacity: 0;
    inset: 0;
    margin: 0;
    cursor: pointer;
  }
  .seg:has(input:checked) {
    background: var(--fg);
    color: var(--bg);
  }
  .seg:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .hint {
    margin: 6px 0 0;
    font-size: 13px;
    color: var(--muted);
  }
  .about {
    color: var(--accent);
    min-height: var(--tap);
    display: inline-flex;
    align-items: center;
  }
  .linkseed {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border: 1px dashed var(--accent);
    border-radius: 8px;
  }
  .grow-text {
    flex: 1 1 140px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .grow-text small {
    display: block;
    font-family: var(--mono);
    color: var(--muted);
    font-size: 12px;
  }
  .danger {
    border-color: var(--neg);
    color: var(--neg);
  }
</style>
