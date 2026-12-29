<script lang="ts">
  import { tick } from 'svelte'
  import { WORK_LIMIT, type ForgingRow, type FixPanelView, type Correction } from '../data/view/recovery'
  import WorkEditor from './WorkEditor.svelte'
  import FixPanel from './FixPanel.svelte'
  import { stepName } from '../i18n/labels'
  import type { StepView } from '../data/chain-view'
  import { currentLocale } from '../i18n/locale'
  import type { ForgingPlan } from '../data/view/card'
  import { m } from '../paraglide/messages.js'
  import AnvilRuler from './AnvilRuler.svelte'
  import Icon from './Icon.svelte'
  import PlanChips from './PlanChips.svelte'
  import StepDetails from './StepDetails.svelte'
  let {
    step,
    plan,
    row,
    fix,
    undone,
    work,
    onwork,
    onopenwork,
    ontap,
    oncorrect,
    onpress,
    onmark,
    onundo,
    onstartover,
    onclose,
  }: {
    step: StepView
    plan: ForgingPlan
    row: ForgingRow
    fix: { view: FixPanelView; origin: ForgingRow; opening: object; choice: Correction | null } | null
    work: number | null
    onwork: (value: number) => void
    onopenwork: () => void
    undone: 'set' | 'fix' | null
    ontap: (at: number) => void
    oncorrect: (c: Correction) => void
    onpress: (k: number) => void
    onmark: () => void
    onundo: () => void
    onstartover: () => void
    onclose: () => void
  } = $props()
  const target = $derived(row.target)
  const current = $derived(Math.max(0, Math.min(WORK_LIMIT, row.work)))
  const complete = $derived(row.status === 'done')
  let chips = $state<{ focus: (at: number) => void }>()
  let workButton = $state<HTMLButtonElement>()
  let workOrigin: number | null = null
  function openWork() {
    workOrigin = fix?.view.group.start ?? null
    onopenwork()
  }
  function cancelWork() {
    onclose()
    void tick().then(() => (workOrigin === null ? workButton?.focus() : chips?.focus(workOrigin)))
  }
  let alertUndo = $state<HTMLButtonElement>()
  $effect(() => {
    if (row.status === 'destroyed') void tick().then(() => alertUndo?.focus())
  })
  let targetButton = $state<HTMLButtonElement>()
  function focusRow() {
    if (row.groups.length) chips?.focus(0)
    else targetButton?.focus()
  }
  function restore(action: () => void) {
    action()
    void tick().then(focusRow)
  }
  function close(mark = false) {
    const at = fix?.view.group.start ?? 0
    if (mark) onmark()
    else onclose()
    void tick().then(() => chips?.focus(at))
  }
  const status = $derived.by(() => {
    if (row.status === 'done') return m.fix_finished()
    if (undone) return undone === 'set' ? m.work_undone() : m.fix_undone()
    if (row.change.kind === 'set')
      return row.onTarget ? m.work_meet() : m.work_applied({ count: row.change.hits })
    if (row.change.kind !== 'fix') return ''
    const delta = row.change.delta
    return delta > 0
      ? m.fix_longer({ count: delta })
      : delta < 0
        ? m.fix_shorter({ count: -delta })
        : m.fix_same()
  })
  let details = $state(false)
</script>

<div class="head">
  <Icon index={step.icon} size={28} /><b class="name">{stepName(step, currentLocale())}</b>
  {#if step.times > 1}<b class="times">×{step.times}</b>{/if}
  <button
    type="button"
    bind:this={targetButton}
    class="target"
    aria-label={m.chain_target_details({ target })}
    aria-expanded={details}
    onclick={() => (details = !details)}
  >
    <i></i><b data-testid="target">{target}</b><span
      class={['chevron', { open: details }]}
      aria-hidden="true"
    >
      ▾
    </span>
  </button>
</div>
<AnvilRuler {current} {target} {complete} />
<div class={{ 'with-origin': row.set }}>
  {#if row.set}<span class="restart" role="img" aria-label={m.work_unknown_before()}>⟲</span>{/if}
  {#if row.hits}<PlanChips
      bind:this={chips}
      groups={row.groups}
      done={row.done}
      next={row.next}
      {ontap}
      broken={row.status === 'destroyed'}
    />{:else}<p class="err">{m.no_plan()}</p>{/if}
</div>
<div class="status" role="status" aria-live="polite">
  <span>{row.status === 'destroyed' ? '' : status}</span>
  {#if row.canUndo && row.status !== 'destroyed'}<button type="button" onclick={() => restore(onundo)}>
      {m.fix_undo()}
    </button>{/if}
  {#if row.status !== 'destroyed' && (row.canUndo || row.status === 'done')}<button
      type="button"
      onclick={() => restore(onstartover)}
    >
      {step.times > 1 ? m.fix_next_piece() : m.fix_start_over()}
    </button>{/if}
</div>
{#if row.status === 'destroyed'}
  <div class="status destroyed" role="alert">
    <span>{row.broken === 'below' ? m.fix_broken_below() : m.fix_broken_above()}</span>
    <button bind:this={alertUndo} type="button" onclick={() => restore(onundo)}>{m.fix_undo()}</button>
    <button type="button" onclick={() => restore(onstartover)}>{m.fix_start_over()}</button>
  </div>
{:else}
  {#if !fix && work === null && row.status === 'forging'}<div class="rest">
      <p class="recovery-hint">{m.fix_hint()}</p>
      <button type="button" bind:this={workButton} onclick={openWork}>{m.work_open()}</button>
    </div>{/if}
  {#if work !== null}<WorkEditor
      initial={work}
      {target}
      oncancel={cancelWork}
      onapply={(value) => restore(() => onwork(value))}
    />{/if}
  {#if fix}{#key fix.opening}<FixPanel
        view={fix.view}
        choice={fix.choice}
        onopenwork={openWork}
        {oncorrect}
        {onpress}
        onmark={() => close(true)}
        onclose={() => close()}
      />{/key}{/if}
{/if}
{#if details}<StepDetails {step} {plan} />{/if}
{#if step.plateHint}<p class="hint" data-testid="plate-hint">{m.chain_plate_hint()}</p>{/if}

<style>
  .with-origin {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr);
    gap: 4px;
    align-items: start;
  }
  .restart {
    color: var(--accent);
    font: 700 15px/44px var(--mono);
  }
  .rest {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .rest button {
    min-height: 44px;
    padding: 4px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--fg);
    background: var(--panel);
    cursor: pointer;
  }
  .recovery-hint {
    margin: 0;
    font-size: 12px;
    color: var(--muted);
  }
  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .status span {
    flex: 1 1 140px;
  }
  .status button {
    min-width: 44px;
    min-height: 44px;
    padding: 4px 8px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    color: var(--fg);
    cursor: pointer;
  }
  .destroyed {
    color: var(--neg);
    padding: 8px;
    border: 1px solid var(--neg);
    border-radius: 8px;
    background: var(--neg-bg);
  }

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
  .err {
    color: var(--neg);
    margin: 0;
  }
</style>
