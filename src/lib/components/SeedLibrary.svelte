<script lang="ts">
  /** Add, rename, delete and choose seeds. A bottom sheet on phones, a centered dialog on wide screens. */
  import { parseSeed } from '../core/seed'
  import { m } from '../paraglide/messages.js'
  import { seedLabel } from '../state/seed-label'
  import { appState } from '../state/stores.svelte'

  let { onclose }: { onclose: () => void } = $props()

  let input = $state('')
  let name = $state('')
  let tried = $state(false)
  let confirmDuplicate = $state(false)
  let editing = $state<string | null>(null)
  let editName = $state('')
  let deleting = $state<string | null>(null)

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
    input = ''
    name = ''
    tried = false
    confirmDuplicate = false
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose()
  }
</script>

<svelte:window {onkeydown} />

<div class="backdrop" role="presentation" onclick={onclose}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="seed-library-title">
  <div class="head">
    <h1 id="seed-library-title">{m.seed_library_title()}</h1>
    <button class="btn" type="button" onclick={onclose}>{m.close()}</button>
  </div>

  <ul class="list">
    {#each appState.seeds as s (s.id)}
      {@const active = s.id === appState.activeSeed?.id}
      <li class:active>
        {#if editing === s.id}
          <form
            class="row"
            onsubmit={(e) => {
              e.preventDefault()
              appState.renameSeed(s.id, editName)
              editing = null
            }}
          >
            <input bind:value={editName} aria-label={m.seed_name_label()} />
            <button class="btn primary" type="submit">{m.save()}</button>
            <button class="btn" type="button" onclick={() => (editing = null)}>{m.cancel()}</button>
          </form>
        {:else if deleting === s.id}
          <div class="row">
            <span class="grow">{m.seed_delete_confirm({ name: seedLabel(s) })}</span>
            <button
              class="btn danger"
              type="button"
              onclick={() => {
                appState.deleteSeed(s.id)
                deleting = null
                if (!appState.seeds.length) onclose()
              }}
            >
              {m.seed_delete()}
            </button>
            <button class="btn" type="button" onclick={() => (deleting = null)}>{m.cancel()}</button>
          </div>
        {:else}
          <div class="row">
            <span class="grow">
              <b>{seedLabel(s)}</b>
              {#if active}<span class="badge">{m.seed_active()}</span>{/if}
              <small>{s.input}</small>
            </span>
            {#if !active}
              <button class="btn" type="button" onclick={() => appState.setActiveSeed(s.id)}>
                {m.seed_use()}
              </button>
            {/if}
            <button
              class="btn"
              type="button"
              onclick={() => {
                editing = s.id
                editName = s.name
              }}
            >
              {m.seed_rename()}
            </button>
            <button class="btn" type="button" onclick={() => (deleting = s.id)}>{m.seed_delete()}</button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>

  <form class="add" onsubmit={add} novalidate>
    <label>
      <span>{m.seed_label()}</span>
      <input
        bind:value={input}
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
    <button class="btn primary" type="submit">{m.seed_add()}</button>
  </form>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 0.45);
    z-index: 10;
  }
  .sheet {
    position: fixed;
    z-index: 11;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(560px, calc(100vw - 32px));
    max-height: 85dvh;
    overflow: auto;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 16px;
    display: grid;
    gap: 14px;
  }
  @media (max-width: 640px) {
    .sheet {
      left: 0;
      right: 0;
      top: auto;
      bottom: 0;
      transform: none;
      width: 100%;
      border-radius: 14px 14px 0 0;
      padding-bottom: max(16px, env(safe-area-inset-bottom));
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
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  li {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 8px;
  }
  li.active {
    border-color: var(--accent);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .grow {
    flex: 1 1 160px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .grow small {
    display: block;
    font-family: var(--mono);
    color: var(--muted);
    font-size: 12px;
  }
  .row input {
    flex: 1 1 140px;
    min-width: 0;
  }
  .badge {
    font-size: 11px;
    color: var(--accent);
    margin-left: 6px;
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
  .danger {
    border-color: var(--neg);
    color: var(--neg);
  }
</style>
