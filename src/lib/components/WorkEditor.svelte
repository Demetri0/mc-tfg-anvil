<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { WORK_LIMIT } from '../data/view/recovery'
  import { m } from '../paraglide/messages.js'
  import AnvilRuler from './AnvilRuler.svelte'
  let {
    initial,
    target,
    showNumber = true,
    onapply,
    oncancel,
  }: {
    initial: number
    target: number
    showNumber?: boolean
    onapply: (value: number) => void
    oncancel: () => void
  } = $props()
  let value = $state(untrack(() => initial))
  let slider: HTMLInputElement
  function nudge(amount: number) {
    value = Math.max(0, Math.min(WORK_LIMIT, value + amount))
    if (value === 0 || value === WORK_LIMIT) slider.focus()
  }
  const headingId = $props.id()
  onMount(() => slider.focus({ preventScroll: true }))
</script>

<div
  class="editor"
  role="region"
  aria-labelledby={headingId}
  {@attach (element) => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        oncancel()
      }
    }
    element.addEventListener('keydown', keydown)
    return () => element.removeEventListener('keydown', keydown)
  }}
>
  <h3 id={headingId}>{m.work_title()}</h3>
  <p>{m.work_help()}</p>
  <div class="bar">
    <AnvilRuler current={value} {target} complete={false} />
    <input
      bind:this={slider}
      type="range"
      min="0"
      max={WORK_LIMIT}
      step="1"
      bind:value
      onkeydown={(event) => {
        if (event.key === 'PageUp' || event.key === 'PageDown') {
          event.preventDefault()
          value = Math.max(0, Math.min(WORK_LIMIT, value + (event.key === 'PageUp' ? 10 : -10)))
        }
      }}
      aria-label={m.work_value()}
      aria-valuetext={m.work_valuetext({ value, target })}
    />
  </div>
  <div class="stepper">
    <button type="button" aria-label={m.work_less()} disabled={value === 0} onclick={() => nudge(-1)}>
      −1
    </button>
    {#if showNumber}<output>{value}</output>{/if}
    <button type="button" aria-label={m.work_more()} disabled={value === WORK_LIMIT} onclick={() => nudge(1)}>
      +1
    </button>
  </div>
  <p>{m.work_rules_note()}</p>
  <div class="footer">
    <button type="button" onclick={oncancel}>{m.work_cancel()}</button>
    <button type="button" onclick={() => onapply(value)}>{m.work_apply()}</button>
  </div>
</div>

<style>
  .editor {
    padding: 10px;
    border: 1px solid var(--accent);
    border-radius: 10px;
    background: var(--panel);
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-size: 15px;
  }
  p {
    color: var(--muted);
    font-size: 12px;
    margin: 6px 0;
  }
  .bar {
    position: relative;
    padding: 14px 0;
  }
  .bar :global([role='meter']) {
    transform: scaleY(1.4);
  }
  input {
    position: absolute;
    inset: 0 11px;
    width: calc(100% - 22px);
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: ew-resize;
  }
  .bar:focus-within {
    outline: 2px solid var(--accent);
    border-radius: 4px;
  }
  .stepper,
  .footer {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 8px;
  }
  output {
    min-width: 40px;
    text-align: center;
    font: 700 20px var(--mono);
  }
  button {
    min-width: 44px;
    min-height: 44px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--sunk);
    color: var(--fg);
    cursor: pointer;
    padding: 4px 10px;
  }
  .footer button {
    flex: 1;
  }
</style>
