<script lang="ts">
  import { onDestroy } from 'svelte'
  import type { StepView } from '../data/chain-view'
  import { nameIn } from '../data/view/names'
  import { currentLocale } from '../i18n/locale'
  import type { ForgingPlan } from '../data/view/card'
  import { anvilLabel, stepLabel } from '../i18n/labels'
  import { m } from '../paraglide/messages.js'
  import RuleList from './RuleList.svelte'
  import Icon from './Icon.svelte'
  let { step, plan }: { step: StepView; plan: ForgingPlan } = $props()
  const anvil = $derived(step.anvil)
  let copied = $state(false)
  let resetCopy: ReturnType<typeof setTimeout> | undefined
  onDestroy(() => clearTimeout(resetCopy))
  async function copy() {
    if (!plan.hits) return
    try {
      await navigator.clipboard.writeText(plan.text)
      copied = true
      clearTimeout(resetCopy)
      resetCopy = setTimeout(() => (copied = false), 1200)
    } catch {
      /* Clipboard may be unavailable. */
    }
  }
</script>

<div class="details">
  {#if plan.hits}<ul class="legend">
      {#each plan.legend as hit (hit.step)}<li>
          <Icon index={hit.icon} size={24} />
          <b>{hit.value > 0 ? '+' : '−'}{Math.abs(hit.value)}</b>
          {stepLabel[hit.step]()}
        </li>{/each}
    </ul>{/if}
  <RuleList rules={plan.rules} />
  {#each step.inputs as input, i (i)}<div data-testid="card-input">
      {m.card_from()}
      <Icon index={input.icon} size={24} />
      {nameIn(input.name, currentLocale())}
      {#if input.count > 1}<span class="x">×{input.count}</span>{/if}
    </div>{/each}
  {#if step.tier !== undefined}<div
      data-testid="card-anvil"
      role="img"
      aria-label={anvilLabel(step.tier, anvil && nameIn(anvil.name, currentLocale()))}
    >
      <Icon index={anvil?.icon} size={24} />{m.card_tier_plus({ tier: step.tier })}
    </div>{/if}
  <code>{step.id}</code>
  {#if plan.hits}<button
      class="btn"
      type="button"
      aria-label={copied ? m.copied() : m.copy_hits()}
      onclick={copy}
    >
      {copied ? m.copied() : m.copy_short()}
    </button>{/if}
</div>

<style>
  .x {
    font: 600 15px/1 var(--mono);
    color: var(--muted);
  }
  .details {
    display: grid;
    gap: 10px;
    border-top: 1px solid var(--line);
    padding-top: 10px;
    font-size: 13px;
    min-width: 0;
  }
  .details > div {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .legend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .legend b {
    font-family: var(--mono);
  }
  code {
    overflow-wrap: anywhere;
    color: var(--muted);
  }
</style>
