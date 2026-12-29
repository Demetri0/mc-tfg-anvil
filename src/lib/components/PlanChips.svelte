<script lang="ts">
  import { SvelteMap } from 'svelte/reactivity'
  /** Repeated hits share a chip; a tap reports where the plan went wrong. */
  import type { Attachment } from 'svelte/attachments'
  import type { ChipGroup } from '../data/view/recovery'
  import { stepLabel } from '../i18n/labels'
  import { m } from '../paraglide/messages.js'
  import Icon from './Icon.svelte'

  let {
    groups,
    done,
    next = null,
    ontap,
    compact = false,
    broken = false,
  }: {
    groups: readonly ChipGroup[]
    done: number
    next?: number | null
    ontap: (at: number, n: number) => void
    compact?: boolean
    broken?: boolean
  } = $props()
  const buttons = new SvelteMap<number, HTMLButtonElement>()
  function bindChip(at: number): Attachment<HTMLButtonElement> {
    return (button) => {
      buttons.set(at, button)
      return () => {
        buttons.delete(at)
      }
    }
  }
  export function focus(at: number) {
    const group = groups.find((g) => at >= g.start && at < g.start + g.n) ?? groups[0]
    if (group) buttons.get(group.start)?.focus({ preventScroll: true })
  }
  const sg = (v: number) => (v > 0 ? '+' : '−') + Math.abs(v)
  const isBroken = (g: ChipGroup) => broken && g === groups.at(-1)
  const isDone = (g: ChipGroup) => !isBroken(g) && done >= g.start + g.n
  const label = (g: ChipGroup) =>
    [
      m.fix_chip_label({ hit: `${stepLabel[g.step]()} ${sg(g.value)}${g.n > 1 ? ` ×${g.n}` : ''}` }),
      ...(isBroken(g) ? [m.chip_destroyed()] : isDone(g) ? [m.chip_done()] : []),
      ...(g.off ? [m.chip_off()] : []),
    ].join(', ')
</script>

<div class={['seq', { compact }]} role="group" aria-label={m.chain_hit_plan()}>
  {#each groups as g, k (g.start)}
    {#if k}<span class="sep" aria-hidden="true">›</span>{/if}
    <button
      class={[
        'chip',
        {
          neg: g.value < 0,
          done: isDone(g),
          off: g.off,
          next: g.start === next,
          broken: broken && k === groups.length - 1,
        },
      ]}
      type="button"
      data-testid="chip"
      {@attach bindChip(g.start)}
      disabled={broken}
      aria-current={g.start === next ? 'step' : undefined}
      aria-pressed={isBroken(g) ? 'false' : isDone(g) ? 'true' : done > g.start ? 'mixed' : 'false'}
      title={label(g)}
      aria-label={label(g)}
      onclick={() => ontap(g.start, g.n)}
    >
      {#if isDone(g)}<span class="check" aria-hidden="true">✓</span>{/if}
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
  .chip.off {
    box-shadow: inset 0 0 0 1px var(--line);
    outline: 2px dashed var(--accent);
    outline-offset: -2px;
  }
  .chip.done :global(.ico) {
    filter: grayscale(1);
  }
  .chip.broken {
    background: var(--neg-bg);
    color: var(--neg);
    box-shadow: inset 0 0 0 2px var(--neg);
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
