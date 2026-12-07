<script lang="ts" module>
  export interface Stage {
    recipeId: string
    rules: string[]
    title: string
    input: string
    icon?: number
  }
</script>

<script lang="ts">
  /**
   * The anvil stages before the open recipe (raw bloom → refined bloom before the wrought iron ingot), one compact
   * row each: its own target and hit plan, marked right here, so every stage is in view at once. Tapping a stage's
   * name opens it as the main card.
   */
  import { parseRule } from '../core/rules'
  import { solve } from '../core/solver'
  import { computeTarget } from '../core/target'
  import { m } from '../paraglide/messages.js'
  import Icon from './Icon.svelte'
  import PlanChips from './PlanChips.svelte'

  let {
    stages,
    seed,
    onopen,
    done = $bindable([]),
    compact = false,
  }: {
    stages: Stage[]
    seed: bigint
    onopen: (i: number) => void
    /** hits marked per stage, shared by the full list and the compact one */
    done?: number[]
    /** the rows only, for the compact sticky card */
    compact?: boolean
  } = $props()

  const rows = $derived(
    stages.map((s) => {
      const goal = computeTarget(seed, s.recipeId)
      const rules = s.rules.map(parseRule).filter((r) => r !== null)
      return { ...s, goal, plan: solve(goal, rules) }
    }),
  )
</script>

<section class="chain" class:compact aria-label={m.chain_title()} data-testid={compact ? undefined : 'chain'}>
  {#if !compact}<h2>{m.chain_title()}</h2>{/if}
  <ol>
    {#each rows as s, i (s.recipeId)}
      {@const finished = !!s.plan && (done[i] ?? 0) >= s.plan.length}
      <li class="stage" class:finished data-testid="chain-stage">
        <div class="head">
          <span class="n" aria-hidden="true">{finished ? '✓' : i + 1}</span>
          <button class="name" type="button" title={m.chain_open()} onclick={() => onopen(i)}>
            <Icon index={s.icon} size={24} />
            <span class="nm">
              <b>{s.title}</b>
              <small>{m.picker_from({ input: s.input })}</small>
            </span>
          </button>
          <span class="target">
            <span>{m.card_target()}</span>
            <b data-testid="chain-target">{s.goal}</b>
          </span>
        </div>
        {#if s.plan}
          <PlanChips plan={s.plan} done={done[i] ?? 0} onmark={(n) => (done[i] = n)} compact />
        {:else}
          <p class="err">{m.no_plan()}</p>
        {/if}
      </li>
    {/each}
  </ol>
</section>

<style>
  .chain {
    display: grid;
    gap: 8px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--panel);
    min-width: 0;
  }
  /* inside the sticky card: no box of its own, tighter rows */
  .chain.compact {
    padding: 0 0 8px;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    background: none;
  }
  .compact ol {
    gap: 6px;
  }
  .compact .name {
    min-height: 0;
    padding: 2px 4px;
  }
  .compact .nm small {
    display: none;
  }
  h2 {
    margin: 0;
    font-family: var(--display);
    font-size: 13px;
    font-weight: 400;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .stage {
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  .stage.finished {
    opacity: 0.6;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .n {
    flex: none;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    border: 1px solid var(--line);
    font: 600 12px/1 var(--mono);
    color: var(--muted);
  }
  .finished .n {
    color: var(--pos, var(--accent));
    border-color: currentColor;
  }
  .name {
    flex: 1;
    min-width: 0;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 6px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .name:hover {
    border-color: var(--line);
  }
  .nm {
    display: grid;
    min-width: 0;
    line-height: 1.2;
  }
  .nm b {
    font-weight: 600;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .nm small {
    color: var(--muted);
    font-size: 12px;
    overflow-wrap: anywhere;
  }
  .target {
    flex: none;
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .target span {
    font-size: 12px;
    color: var(--muted);
  }
  .target b {
    font: 600 18px/1 var(--mono);
  }
  .err {
    margin: 0;
    color: var(--neg);
  }
</style>
