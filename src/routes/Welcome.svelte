<script lang="ts">
  import AnvilArt from '../lib/components/AnvilArt.svelte'
  import { parseSeed } from '../lib/core/seed'
  import { m } from '../lib/paraglide/messages.js'
  import { navigate } from '../lib/router.svelte'
  import { useStores } from '../lib/state/stores.svelte'

  const { appState, datasetState } = useStores()

  let seed = $state('')
  let name = $state('')
  let tried = $state(false)
  const parsed = $derived(parseSeed(seed))
  const invalid = $derived(tried && !parsed)
  const hasSeeds = $derived(appState.seed !== null)
  const steps = [m.welcome_step_seed, m.welcome_step_item, m.welcome_step_hits]

  function submit(e: SubmitEvent) {
    e.preventDefault()
    tried = true
    if (!appState.addSeed(seed, name).ok) return
    navigate('calculator')
  }
</script>

<section class="welcome" data-testid="welcome-screen">
  <div class="hero">
    <AnvilArt />
    <h1>{m.app_title()}</h1>
    <p class="tagline">{m.welcome_tagline()}</p>
    <p class="intro">{m.welcome_intro()}</p>
    <ol class="steps">
      {#each steps as step, i (i)}
        <li><span class="num">{i + 1}</span>{step()}</li>
      {/each}
    </ol>
  </div>

  {#if hasSeeds}
    <button class="btn cta" type="button" onclick={() => navigate('calculator')}>{m.welcome_back()}</button>
  {:else}
    <form class="seed-card" onsubmit={submit} novalidate>
      <h2>{m.welcome_form_title()}</h2>
      <label>
        <span>{m.seed_label()}</span>
        <input
          class="seed"
          bind:value={seed}
          inputmode="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="1234567890"
          aria-invalid={invalid}
          aria-describedby="seed-hint"
        />
      </label>
      <p class="hint" id="seed-hint">
        {#if invalid}
          <span class="err">{m.seed_invalid()}</span>
        {:else if parsed?.fromText}
          {m.seed_text_hint({ value: String(parsed.value) })}
        {:else}
          {m.welcome_seed_help()}
        {/if}
      </p>
      <label>
        <span>{m.seed_name_label()}</span>
        <input bind:value={name} autocomplete="off" />
      </label>
      <button class="btn cta" type="submit">{m.welcome_start()}</button>
    </form>
  {/if}

  <footer class="foot">
    {#if datasetState.dataset}
      <p>{m.welcome_versions({ pack: datasetState.dataset.packVersion })}</p>
    {/if}
    <p>{m.welcome_unofficial()}</p>
  </footer>
</section>

<style>
  .welcome {
    display: grid;
    justify-items: center;
    gap: 28px;
    padding: clamp(8px, 4vh, 48px) 0 24px;
    text-align: center;
    position: relative;
  }
  .welcome::before {
    content: '';
    position: absolute;
    inset: -40px -12px auto;
    height: 420px;
    background: radial-gradient(closest-side, color-mix(in srgb, var(--brand) 18%, transparent), transparent);
    pointer-events: none;
    z-index: -1;
  }
  .hero {
    display: grid;
    gap: 10px;
    max-width: 640px;
  }
  h1 {
    font-family: var(--display);
    font-size: clamp(36px, 8vw, 60px);
    line-height: 1;
    letter-spacing: 0.01em;
    background: linear-gradient(90deg, var(--fg) 20%, var(--brand) 60%, var(--brand-gold));
    background-clip: text;
    color: transparent;
    margin-top: 6px;
  }
  .tagline {
    margin: 0;
    font-family: var(--display);
    font-size: clamp(16px, 3.5vw, 20px);
    color: var(--muted);
    letter-spacing: 0.04em;
  }
  .intro {
    margin: 6px auto 0;
    max-width: 52ch;
    font-size: 16px;
    line-height: 1.55;
  }
  .steps {
    list-style: none;
    padding: 0;
    margin: 10px 0 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px 18px;
    font-size: 14px;
  }
  .steps li {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .num {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--accent-fg);
    font: 600 13px/1 var(--mono);
  }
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
  label {
    display: grid;
    gap: 6px;
  }
  label span {
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  input {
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
  .foot {
    font-size: 12.5px;
    color: var(--muted);
    max-width: 52ch;
  }
  .foot p {
    margin: 0 0 4px;
  }
</style>
