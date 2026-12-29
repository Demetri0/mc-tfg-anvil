<script lang="ts">
  /** The hit plan as chips; repeats collapse to ×N. Tapping marks the next hit; tapping a finished chip undoes it. */
  import type { ForgingPlan } from '../data/view/card'
  import { stepLabel } from '../i18n/labels'
  import { m } from '../paraglide/messages.js'
  import Icon from './Icon.svelte'

  let {
    groups,
    done,
    onmark,
    compact = false,
  }: {
    groups: ForgingPlan['groups']
    done: number
    onmark: (done: number) => void
    /** one scrollable row of smaller chips (the sticky compact card) */
    compact?: boolean
  } = $props()

  const next = $derived(groups.find((g) => done < g.start + g.n)?.start)

  const sg = (v: number) => (v > 0 ? '+' : '−') + Math.abs(v)

  function tap(start: number, n: number) {
    const end = start + n
    onmark(done >= end ? start : Math.max(done, start) + 1)
  }
</script>

<div class={['seq', { compact }]} role="group" aria-label={m.chain_hit_plan()}>
  {#each groups as g, k (g.start)}
    {#if k}<span class="sep" aria-hidden="true">›</span>{/if}
    <button
      class={['chip', { neg: g.value < 0, done: done >= g.start + g.n, next: g.start === next }]}
      type="button"
      data-testid="chip"
      aria-pressed={done >= g.start + g.n ? 'true' : done > g.start ? 'mixed' : 'false'}
      title="{stepLabel[g.step]()} {sg(g.value)}{g.n > 1 ? ` ×${g.n}` : ''}"
      aria-label="{stepLabel[g.step]()} {sg(g.value)}{g.n > 1 ? ` ×${g.n}` : ''}"
      onclick={() => tap(g.start, g.n)}
    >
      {#if done >= g.start + g.n}<span class="check" aria-hidden="true">✓</span>{/if}
      <Icon index={g.icon} size={compact ? 20 : 26} />
      <span class="v">{sg(g.value)}</span>
      {#if g.n > 1}<span class="x">×{g.n}</span>{/if}
      {#if g.n > 1}
        <span class="dots">
          {#each { length: g.n } as _, j (j)}<span class={['dot', { on: done > g.start + j }]}></span>{/each}
        </span>
      {/if}
    </button>
  {/each}
</div>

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
    padding: 2px;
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
    background: var(--panel);
    color: var(--muted);
    box-shadow: inset 0 0 0 1px var(--line);
  }
  /* Off-plan hits get a source when corrections are introduced in R2. */
  .chip:global(.off) {
    box-shadow: inset 0 0 0 1.5px var(--accent);
    outline: 1.5px dashed var(--accent);
    outline-offset: -1.5px;
  }
  .chip.next {
    box-shadow: 0 0 0 2px var(--fg);
  }
  .check {
    font: 700 13px var(--mono);
    margin-right: -4px;
  }
  .v {
    font: 700 22px/1 var(--mono);
    letter-spacing: -0.02em;
  }
  .x {
    font: 600 15px/1 var(--mono);
    color: var(--muted);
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
</style>
