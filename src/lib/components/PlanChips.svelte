<script lang="ts">
  /** The hit plan as chips; repeats collapse to ×N. Tapping marks the next hit; tapping a finished chip undoes it. */
  import { stepValue, type StepId } from '../core/steps'
  import { stepLabel } from '../i18n/labels'
  import { useStores } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

  const { datasetState } = useStores()

  let {
    plan,
    done,
    onmark,
    compact = false,
  }: {
    plan: StepId[]
    done: number
    onmark: (done: number) => void
    /** one scrollable row of smaller chips, without the legend (the sticky compact card) */
    compact?: boolean
  } = $props()

  const groups = $derived.by(() => {
    const out: { step: StepId; start: number; n: number }[] = []
    plan.forEach((step, i) => {
      const g = out[out.length - 1]
      if (g && g.step === step) g.n++
      else out.push({ step, start: i, n: 1 })
    })
    return out
  })
  const used = $derived([...new Set(plan)])
  const sg = (v: number) => (v > 0 ? '+' : '−') + Math.abs(v)

  function tap(start: number, n: number) {
    const end = start + n
    onmark(done >= end ? start : Math.max(done, start) + 1)
  }
</script>

<div class="seq" class:compact>
  {#each groups as g, k (g.start)}
    {#if k}<span class="sep" aria-hidden="true">›</span>{/if}
    <button
      class="chip"
      class:neg={stepValue(g.step) < 0}
      class:done={done >= g.start + g.n}
      type="button"
      data-testid="chip"
      aria-label="{stepLabel[g.step]()} {sg(stepValue(g.step))}{g.n > 1 ? ` ×${g.n}` : ''}"
      onclick={() => tap(g.start, g.n)}
    >
      <Icon index={datasetState.dataset?.steps[g.step]?.icon} size={compact ? 20 : 26} />
      <span class="v">{sg(stepValue(g.step))}</span>
      {#if g.n > 1}<span class="x">×{g.n}</span>{/if}
      {#if g.n > 1}
        <span class="dots">
          {#each { length: g.n } as _, j (j)}<span class="dot" class:on={done > g.start + j}></span>{/each}
        </span>
      {/if}
    </button>
  {/each}
</div>
{#if !compact}
  <ul class="legend">
    {#each used as s (s)}
      <li><b>{sg(stepValue(s))}</b> {stepLabel[s]()}</li>
    {/each}
  </ul>
{/if}

<style>
  .seq {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 6px;
  }
  .seq.compact {
    flex-wrap: nowrap;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    gap: 4px;
    padding-bottom: 2px;
  }
  .seq.compact .chip {
    flex: none;
    min-height: var(--tap);
    padding: 0 9px 0 6px;
    gap: 5px;
  }
  .seq.compact .v {
    font-size: 17px;
  }
  .seq.compact .x {
    font-size: 12px;
  }
  .seq.compact .dots {
    bottom: 3px;
  }
  .sep {
    color: var(--muted);
    font-size: 13px;
    user-select: none;
  }
  .chip {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    min-width: 48px;
    padding: 0 12px 0 8px;
    border: 0;
    border-radius: 9px;
    cursor: pointer;
    background: var(--pos-bg);
    color: var(--pos);
    touch-action: manipulation;
  }
  .chip.neg {
    background: var(--neg-bg);
    color: var(--neg);
  }
  .chip.done {
    opacity: 0.38;
  }
  .v {
    font: 700 22px/1 var(--mono);
    letter-spacing: -0.02em;
  }
  .x {
    font: 600 15px/1 var(--mono);
    color: var(--fg);
    opacity: 0.6;
  }
  .dots {
    position: absolute;
    left: 9px;
    right: 9px;
    bottom: 5px;
    display: flex;
    gap: 2px;
  }
  .dot {
    flex: 1;
    height: 3px;
    border-radius: 2px;
    background: currentColor;
    opacity: 0.22;
  }
  .dot.on {
    opacity: 0.9;
  }
  .legend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    font-size: 13px;
    color: var(--muted);
  }
  .legend b {
    color: var(--fg);
    font-family: var(--mono);
    font-weight: 600;
  }
</style>
