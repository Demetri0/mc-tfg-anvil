<script lang="ts">
  import type { StepView } from '../data/chain-view'
  import { nameIn } from '../data/schema'
  import { currentLocale } from '../i18n/locale'
  import { computeTarget } from '../core/target'
  import { parseRule } from '../core/rules'
  import { solve } from '../core/solver'
  import { m } from '../paraglide/messages.js'
  import Icon from './Icon.svelte'
  import HitTiles from './HitTiles.svelte'
  import StepDetails from './StepDetails.svelte'
  let {
    step,
    seed,
    done,
    onmark,
    cols,
    single = false,
  }: {
    step: StepView
    seed: bigint
    done: number
    onmark: (n: number) => void
    cols: number
    single?: boolean
  } = $props()
  const target = $derived(computeTarget(seed, step.id))
  const plan = $derived(
    solve(
      target,
      step.rules.map(parseRule).filter((r) => r !== null),
    ),
  )
  let details = $state(false)
</script>

<div class="head">
  <Icon index={step.icon} size={28} /><b class="name">{nameIn(step.name, currentLocale())}</b>
  {#if step.times > 1}<b class="times">×{step.times}</b>{/if}
  <button
    type="button"
    class="target"
    aria-label={m.chain_target_details({ target })}
    aria-expanded={details}
    onclick={() => (details = !details)}
  >
    <i></i><b data-testid="target">{target}</b>
  </button>
</div>
{#if single}<div class="track"><i style:left="{(target / 150) * 100}%"></i></div>{/if}
{#if plan}<HitTiles {plan} {done} {onmark} {cols} size="full" />{:else}<p class="err">{m.no_plan()}</p>{/if}
{#if details}<StepDetails {step} {plan} />{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 15px;
  }
  .times {
    background: var(--line);
    border-radius: 5px;
    padding: 1px 5px;
    font: 600 13px var(--mono);
    white-space: nowrap;
  }
  .target {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 44px;
    min-height: 44px;
    border: 0;
    background: none;
    cursor: pointer;
    padding: 0 2px;
  }
  .target b {
    font: 700 25px var(--mono);
  }
  i {
    display: block;
    width: 3px;
    height: 23px;
    background: var(--pos);
    border-radius: 2px;
  }
  .track {
    position: relative;
    height: 4px;
    background: var(--line);
    margin: 4px 0 8px;
  }
  .track i {
    position: absolute;
    top: -3px;
    height: 10px;
  }
  .err {
    color: var(--neg);
    margin: 0;
  }
</style>
