<script lang="ts">
  import type { ChainView } from '../data/chain-view'
  import type { ForgingRow } from '../data/view/recovery'
  import { m } from '../paraglide/messages.js'
  import Icon from './Icon.svelte'
  import PlanChips from './PlanChips.svelte'

  let {
    view,
    rows,
    ontap,
  }: {
    view: ChainView
    rows: Record<string, ForgingRow>
    ontap: (id: string, at: number) => void
  } = $props()
</script>

<div class="chain-compact">
  {#each view.steps as step (step.id)}
    <div class={['step', { weld: step.kind === 'weld' }]} data-testid="compact-step" data-id={step.id}>
      <div class="item">
        <Icon index={step.icon} size={22} />
        {#if step.times > 1}<b class="count">×{step.times}</b>{/if}
      </div>
      <div class="target-column">
        {#if step.kind === 'forge'}<b class="target" data-testid="compact-target">
            {rows[step.id]?.target}
          </b>{/if}
      </div>
      {#if step.kind === 'forge'}
        {const plan = $derived(rows[step.id])}
        <div class="plan">
          {#if plan?.set}<span class="restart" role="img" aria-label={m.work_unknown_before()}>⟲</span>{/if}
          {#if plan?.hits}<PlanChips
              groups={plan.groups}
              done={plan.done}
              next={plan.next}
              broken={plan.status === 'destroyed'}
              compact
              ontap={(at) => ontap(step.id, at)}
            />{:else}<span>{m.no_plan()}</span>{/if}
        </div>
      {:else}
        <div class="inputs" role="group" aria-label={m.chain_weld_step()}>
          {#each step.inputs as input, i (i)}
            {#if i}<span aria-hidden="true">+</span>{/if}<Icon index={input.icon} size={18} />
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</div>

<style>
  .chain-compact {
    display: grid;
    min-width: 0;
  }
  .step {
    display: grid;
    grid-template-columns: 40px 38px minmax(0, 1fr);
    column-gap: 6px;
    align-items: center;
    padding: 5px 0;
    min-width: 0;
  }
  .step + .step {
    border-top: 1px solid var(--line);
  }
  .item {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1px;
    min-width: 0;
  }
  .count {
    font: 700 12px/1 var(--mono);
  }
  .target {
    border-left: 3px solid var(--pos);
    padding-left: 3px;
    font: 700 20px/1 var(--mono);
  }
  .plan {
    display: flex;
    align-items: start;
    gap: 4px;
    min-width: 0;
  }
  .restart {
    color: var(--accent);
    font: 700 15px/44px var(--mono);
  }
  .inputs {
    display: flex;
    align-items: center;
    gap: 5px;
    color: var(--muted);
  }
  .weld {
    padding: 3px 0;
  }
  @media (min-width: 721px) {
    .step {
      grid-template-columns: 48px 44px minmax(0, 1fr);
    }
  }
</style>
