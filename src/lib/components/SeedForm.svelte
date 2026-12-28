<script lang="ts">
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'

  let {
    onadded,
    oncancel,
    welcome = false,
  }: {
    onadded: () => void
    oncancel?: () => void
    welcome?: boolean
  } = $props()
  const { appState } = useStores()
  let input = $state('')
  let name = $state('')
  let tried = $state(false)
  let confirmDuplicate = $state(false)
  const check = $derived(appState.checkSeed(input))
  const invalid = $derived(tried && check.kind === 'invalid')
  function submit(e: SubmitEvent) {
    e.preventDefault()
    tried = true
    if (check.kind === 'invalid') return
    if (check.kind === 'duplicate' && !confirmDuplicate) {
      confirmDuplicate = true
      return
    }
    if (appState.addSeed(input, name).ok) onadded()
  }
</script>

<form class={welcome ? 'seed-card' : 'add'} onsubmit={submit} novalidate>
  {#if welcome}<h2>{m.welcome_form_title()}</h2>{/if}
  <label>
    <span>{m.seed_label()}</span>
    <!-- svelte-ignore a11y_autofocus -->
    <input
      class={{ seed: welcome }}
      bind:value={input}
      autofocus={!welcome}
      oninput={() => (confirmDuplicate = false)}
      inputmode="text"
      autocomplete="off"
      spellcheck="false"
      placeholder={welcome ? '1234567890' : undefined}
      aria-invalid={invalid}
      aria-describedby={welcome ? 'seed-hint' : undefined}
    />
  </label>
  {#if welcome}
    <p class="hint" id="seed-hint">
      {#if invalid}<span class="err">{m.seed_invalid()}</span>
      {:else if confirmDuplicate}{m.seed_duplicate()}
      {:else if check.kind !== 'invalid' && check.fromText}{m.seed_text_hint({ value: String(check.value) })}
      {:else}{m.welcome_seed_help()}{/if}
    </p>
  {/if}
  <label><span>{m.seed_name_label()}</span><input bind:value={name} autocomplete="off" /></label>
  {#if !welcome}
    {#if invalid}<p class="err">{m.seed_invalid()}</p>
    {:else if confirmDuplicate}<p class="warn">{m.seed_duplicate()}</p>
    {:else if check.kind !== 'invalid' && check.fromText}<p class="note">
        {m.seed_text_hint({ value: String(check.value) })}
      </p>{/if}
  {/if}
  {#if welcome}<button class="btn cta" type="submit">{m.welcome_start()}</button>
  {:else}<div class="actions">
      <button class="btn primary" type="submit">{m.save()}</button>
      {#if oncancel}<button class="btn" type="button" onclick={oncancel}>{m.cancel()}</button>{/if}
    </div>{/if}
</form>

<style>
  .seed-card {
    width: min(100%, 440px);
    display: grid;
    gap: 12px;
    text-align: left;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 22px;
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--brand) 12%, transparent),
      0 18px 50px -20px color-mix(in srgb, var(--brand) 45%, transparent);
  }
  .seed-card h2 {
    text-align: center;
    font-size: 13px;
  }
  .seed-card label {
    display: grid;
    gap: 6px;
  }
  .seed-card label span {
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .seed-card input {
    width: 100%;
  }
  .seed {
    font-family: var(--mono);
    font-size: 18px;
    text-align: center;
    padding: 10px;
  }
  .seed::placeholder {
    color: var(--muted);
    opacity: 0.45;
  }
  .hint {
    margin: -4px 0 0;
    min-height: 1.3em;
    font-size: 13px;
    color: var(--muted);
    text-align: center;
  }
  .err {
    color: var(--neg);
  }
  .cta {
    min-height: 52px;
    font-family: var(--display);
    font-size: 18px;
    letter-spacing: 0.04em;
    border: 0;
    color: var(--on-brand);
    background: linear-gradient(90deg, var(--brand-hot), var(--brand) 55%, var(--brand-gold));
    box-shadow: 0 8px 24px -10px color-mix(in srgb, var(--brand) 80%, transparent);
  }
  .cta:hover {
    filter: brightness(1.06);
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

  .note {
    margin: 0;
    font-size: 13px;
    color: var(--muted);
  }
</style>
