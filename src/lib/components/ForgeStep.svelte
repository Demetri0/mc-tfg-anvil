<script lang="ts">
  import type { StepView } from '../data/chain-view'
  import { nameIn } from '../data/schema'
  import { currentLocale } from '../i18n/locale'
  import { computeTarget } from '../core/target'
  import { parseRule } from '../core/rules'
  import { stepValue } from '../core/steps'
  import { solve } from '../core/solver'
  import { m } from '../paraglide/messages.js'
  import Icon from './Icon.svelte'
  import PlanChips from './PlanChips.svelte'
  import StepDetails from './StepDetails.svelte'
  let {
    step,
    seed,
    done,
    onmark,
  }: {
    step: StepView
    seed: bigint
    done: number
    onmark: (n: number) => void
  } = $props()
  const target = $derived(computeTarget(seed, step.id))
  const plan = $derived(
    solve(
      target,
      step.rules.map(parseRule).filter((r) => r !== null),
    ),
  )
  const current = $derived(plan?.slice(0, done).reduce((work, hit) => work + stepValue(hit), 0) ?? 0)
  const complete = $derived(!!plan && done === plan.length && current === target)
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
    <i></i><b data-testid="target">{target}</b><span class="chevron" class:open={details} aria-hidden="true">
      ▾
    </span>
  </button>
</div>
<div
  class="track"
  class:complete
  role="meter"
  aria-label={m.chain_work({ current, target })}
  aria-valuemin="0"
  aria-valuemax="150"
  aria-valuenow={current}
  aria-valuetext={m.chain_work({ current, target })}
>
  <span class="fill" style:width="{(current / 150) * 100}%"></span>
  <span class="notch" style:left="{(target / 150) * 100}%"></span>
  <span class="marker" style:left="{(current / 150) * 100}%"></span>
</div>
{#if plan}<PlanChips {plan} {done} {onmark} />{:else}<p class="err">{m.no_plan()}</p>{/if}
{#if details}<StepDetails {step} {plan} />{/if}
{#if step.plateHint}<p class="hint" data-testid="plate-hint">{m.chain_plate_hint()}</p>{/if}

<style>
  .hint {
    margin: 8px 0 0;
    padding: 6px 10px;
    border-left: 3px solid var(--accent);
    border-radius: 4px;
    background-color: var(--panel);
    color: var(--muted);
    font-size: 13px;
  }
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
  .target:hover,
  .target:focus-visible {
    background: var(--line);
  }
  .target {
    border-radius: 6px;
    color: var(--fg);
  }
  .chevron {
    color: var(--muted);
    font-size: 14px;
  }
  .chevron.open {
    transform: rotate(180deg);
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
  .fill {
    display: block;
    height: 100%;
    background: var(--muted);
    border-radius: inherit;
  }
  .notch,
  .marker {
    position: absolute;
    transform: translateX(-50%);
  }
  .notch {
    top: -4px;
    width: 3px;
    height: 12px;
    background: var(--pos);
  }
  .marker {
    top: -2px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--fg);
  }
  .complete .fill,
  .complete .marker {
    background: var(--pos);
  }
  .err {
    color: var(--neg);
    margin: 0;
  }
</style>
