<script lang="ts">
  import type { StepView } from '../data/chain-view'
  import { nameIn } from '../data/schema'
  import { currentLocale } from '../i18n/locale'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import Icon from './Icon.svelte'
  let { step }: { step: StepView } = $props()
  const { datasetState } = useStores()
  const goal = $derived(datasetState.dataset?.welds.find((w) => w.id === step.id))
  const anvil = $derived(datasetState.dataset?.anvils?.[String(goal?.tier)])
</script>

<div class="weld" aria-label={m.chain_weld_step()}>
  <Icon index={step.icon} size={24} /><b class="name">{nameIn(step.name, currentLocale())}</b>
  {#if step.times > 1}<b class="times">×{step.times}</b>{/if}
  <span
    class="inputs"
    title={m.search_weld({
      a: nameIn(step.inputs[0]!.name, currentLocale()),
      b: nameIn(step.inputs[1]!.name, currentLocale()),
    })}
  >
    {#if goal}<span
        class="anvil"
        data-testid="weld-anvil"
        role="img"
        aria-label={m.card_anvil_label({
          anvil: anvil ? nameIn(anvil.name, currentLocale()) : '',
          tier: goal.tier,
        })}
        title={anvil ? nameIn(anvil.name, currentLocale()) : undefined}
      >
        <Icon index={anvil?.icon} size={18} /><b aria-hidden="true">
          {m.card_tier_plus({ tier: goal.tier })}
        </b>
      </span>{/if}
    {#each step.inputs as input, i (i)}{#if i}<span aria-hidden="true">+</span>{/if}<Icon
        index={input.icon}
        size={18}
      />{/each}
  </span>
</div>

<style>
  .weld {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    min-height: 24px;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 14px;
  }
  .times {
    background: var(--line);
    border-radius: 5px;
    padding: 1px 4px;
    font: 600 12px var(--mono);
  }
  /* the anvil the weld needs at least: the card's old tier badge, smaller */
  .anvil {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-right: 6px;
    padding: 2px 6px 2px 4px;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: var(--bg);
  }
  .anvil b {
    font: 700 12px/1 var(--mono);
    color: var(--fg);
  }
  .inputs {
    display: flex;
    align-items: center;
    gap: 3px;
    color: var(--muted);
    flex: none;
  }
</style>
