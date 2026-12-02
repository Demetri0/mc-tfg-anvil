<script lang="ts">
  import { parseSeed } from '../lib/core/seed'
  import { m } from '../lib/paraglide/messages.js'
  import { navigate } from '../lib/router.svelte'
  import { appState, datasetState } from '../lib/state/stores.svelte'

  let seed = $state('')
  let name = $state('')
  let tried = $state(false)
  const parsed = $derived(parseSeed(seed))
  const invalid = $derived(tried && !parsed)
  const hasSeeds = $derived(appState.seeds.length > 0)

  function submit(e: SubmitEvent) {
    e.preventDefault()
    tried = true
    if (!appState.addSeed(seed, name).ok) return
    navigate('calculator')
  }
</script>

<section class="welcome" data-testid="welcome-screen">
  <h1>{m.welcome_title()}</h1>
  <p>{m.welcome_intro()}</p>
  {#if datasetState.source}
    <p class="note">{m.welcome_versions({ pack: datasetState.source.packVersion })}</p>
  {/if}

  {#if hasSeeds}
    <button class="btn primary" type="button" onclick={() => navigate('calculator')}>
      {m.welcome_back()}
    </button>
  {:else}
    <form class="seed-form" onsubmit={submit} novalidate>
      <label>
        <span>{m.seed_label()}</span>
        <input
          bind:value={seed}
          inputmode="text"
          autocomplete="off"
          spellcheck="false"
          aria-invalid={invalid}
          aria-describedby="seed-hint"
        />
      </label>
      <p class="hint" id="seed-hint">
        {#if invalid}
          <span class="err">{m.seed_invalid()}</span>
        {:else if parsed?.fromText}
          {m.seed_text_hint({ value: String(parsed.value) })}
        {/if}
      </p>
      <label>
        <span>{m.seed_name_label()}</span>
        <input bind:value={name} autocomplete="off" />
      </label>
      <p class="note">{m.welcome_seed_help()}</p>
      <button class="btn primary" type="submit">{m.welcome_start()}</button>
    </form>
  {/if}

  <p class="note">{m.welcome_unofficial()}</p>
</section>

<style>
  .welcome {
    display: grid;
    gap: 12px;
    max-width: 60ch;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 18px;
  }
  h1 {
    font-size: 26px;
    line-height: 1.15;
  }
  p {
    margin: 0;
  }
  .seed-form {
    display: grid;
    gap: 10px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  label span {
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  input {
    font-family: var(--mono);
    width: 100%;
  }
  .hint {
    min-height: 1.3em;
    font-size: 13px;
    color: var(--muted);
  }
  .err {
    color: var(--neg);
  }
</style>
