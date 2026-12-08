<script lang="ts">
  import { onDestroy } from 'svelte'
  import type { StepView } from '../data/chain-view'
  import { nameIn } from '../data/schema'
  import { currentLocale } from '../i18n/locale'
  import { parseRule } from '../core/rules'
  import { formatPlan } from '../core/solver'
  import type { StepId } from '../core/steps'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import RuleList from './RuleList.svelte'
  import Icon from './Icon.svelte'
  let { step, plan }: { step: StepView; plan: StepId[] | null } = $props()
  const { datasetState } = useStores()
  const goal = $derived(datasetState.dataset?.recipes.find((r) => r.id === step.id))
  const anvil = $derived(datasetState.dataset?.anvils?.[String(goal?.tier)])
  const rules = $derived(step.rules.map(parseRule).filter((r) => r !== null))
  let copied = $state(false)
  let resetCopy: ReturnType<typeof setTimeout> | undefined
  onDestroy(() => clearTimeout(resetCopy))
  async function copy() {
    if (!plan) return
    try {
      await navigator.clipboard.writeText(formatPlan(plan))
      copied = true
      clearTimeout(resetCopy)
      resetCopy = setTimeout(() => (copied = false), 1200)
    } catch {
      /* Clipboard may be unavailable. */
    }
  }
</script>

<div class="details">
  <RuleList {rules} tail={plan?.slice(-3).reverse() ?? null} />
  {#each step.inputs as input, i (i)}<div data-testid="card-input">
      {m.card_from()}
      <Icon index={input.icon} size={24} />
      {nameIn(input.name, currentLocale())}
    </div>{/each}
  {#if goal}<div
      data-testid="card-anvil"
      role="img"
      aria-label={m.card_anvil_label({
        anvil: anvil ? nameIn(anvil.name, currentLocale()) : '',
        tier: goal.tier,
      })}
    >
      <Icon index={anvil?.icon} size={24} />{m.card_tier_plus({ tier: goal.tier })}
    </div>{/if}
  <code>{step.id}</code>
  {#if plan}<button class="btn" type="button" aria-label={copied ? m.copied() : m.copy_hits()} onclick={copy}>
      {copied ? m.copied() : m.copy_short()}
    </button>{/if}
</div>

<style>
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
  code {
    overflow-wrap: anywhere;
    color: var(--muted);
  }
</style>
