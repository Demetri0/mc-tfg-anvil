<script lang="ts">
  import { stepValue, type StepId } from '../core/steps'
  import { stepLabel } from '../i18n/labels'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

  const { datasetState } = useStores()
  let {
    plan,
    done,
    onmark,
    cols,
    size,
  }: {
    plan: StepId[]
    done: number
    onmark?: (done: number) => void
    cols: number
    size: 'full' | 'compact'
  } = $props()

  const groups = $derived.by(() => {
    const out: { step: StepId; start: number; n: number }[] = []
    plan.forEach((step, start) => {
      const previous = out[out.length - 1]
      if (previous?.step === step) previous.n++
      else out.push({ step, start, n: 1 })
    })
    return out
  })
  const columns = $derived(Math.max(1, Math.floor(cols)))
  const rows = $derived(
    Array.from({ length: Math.ceil(groups.length / columns) }, (_, row) =>
      groups.slice(row * columns, (row + 1) * columns),
    ),
  )
  const signed = (value: number) => (value > 0 ? '+' : '−') + Math.abs(value)

  function tap(start: number, n: number) {
    onmark?.(done >= start + n ? start : Math.max(done, start) + 1)
  }
</script>

<div class="plan" class:compact={size === 'compact'} style:--cols={columns} data-testid="hit-tiles">
  {#each rows as row, r (r)}
    <div class="row" data-testid="hit-row">
      <span class="lead" data-testid="hit-lead" aria-hidden="true">
        {r ? m.hit_tiles_continuation() : ''}
      </span>
      {#each row as g (g.start)}
        {#snippet content()}
          <Icon index={datasetState.dataset?.steps[g.step]?.icon} size={18} />
          <span class="value" aria-hidden="true">{signed(stepValue(g.step))}</span>
          <span class="band" aria-hidden="true">
            {#if g.n > 1}{m.hit_tile_count({ count: g.n })}{/if}
          </span>
        {/snippet}
        {@const label = m.hit_tile_label({
          step: stepLabel[g.step](),
          value: signed(stepValue(g.step)),
          count: g.n,
        })}
        {#if onmark}
          <button
            type="button"
            class="tile"
            class:neg={stepValue(g.step) < 0}
            class:done={done >= g.start + g.n}
            data-last={g.start + g.n === plan.length ? '' : undefined}
            aria-label={label}
            onclick={() => tap(g.start, g.n)}
          >
            {@render content()}
          </button>
        {:else}
          <div
            class="tile"
            class:neg={stepValue(g.step) < 0}
            class:done={done >= g.start + g.n}
            data-last={g.start + g.n === plan.length ? '' : undefined}
            aria-label={label}
          >
            {@render content()}
          </div>
        {/if}
      {/each}
    </div>
  {/each}
</div>

<style>
  .plan {
    display: grid;
    gap: 6px;
    min-width: 0;
    --lead: 14px;
    --gap: 5px;
  }
  .row {
    display: grid;
    grid-template-columns: var(--lead) repeat(var(--cols), minmax(0, 1fr));
    column-gap: var(--gap);
  }
  .lead {
    display: grid;
    place-items: center;
    color: var(--muted);
    font-size: 15px;
  }
  .tile {
    position: relative;
    min-width: 0;
    min-height: var(--tap);
    padding: 6px 0 0;
    border: 0;
    border-radius: 8px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    background: var(--pos-bg);
    color: var(--pos);
  }
  .tile :global(.ico) {
    filter: drop-shadow(0 1px 1px rgb(0 0 0 / 90%)) drop-shadow(0 0 1px rgb(0 0 0 / 80%));
  }
  button.tile {
    cursor: pointer;
    touch-action: manipulation;
  }
  .neg {
    background: var(--neg-bg);
    color: var(--neg);
  }
  .done {
    opacity: 0.3;
  }
  .value {
    font: 700 24px/1 var(--mono);
    letter-spacing: -0.06em;
    white-space: nowrap;
  }
  .band {
    align-self: stretch;
    margin-top: auto;
    height: 25px;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 65%);
    color: #fff;
    font: 700 19px/1 var(--mono);
    white-space: nowrap;
  }
  .band:empty {
    background: transparent;
  }
  .tile[data-last]::after {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    border-style: solid;
    border-width: 0 10px 10px 0;
    border-color: transparent var(--accent) transparent transparent;
    opacity: 0.8;
  }
  .compact {
    --lead: 12px;
    --gap: 4px;
    gap: 4px;
  }
  .compact .tile {
    padding-top: 4px;
    gap: 2px;
  }
  .compact div.tile {
    min-height: 0;
  }
  .compact .tile :global(.ico) {
    display: none;
  }
  .compact .value {
    font-size: 18px;
  }
  .compact .band {
    height: 17px;
    font-size: 14px;
  }
  .compact .tile[data-last]::after {
    border-width: 0 7px 7px 0;
  }
</style>
