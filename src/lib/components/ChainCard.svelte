<script lang="ts">
  import { SvelteMap } from 'svelte/reactivity'
  import { stepName, cardTitle } from '../i18n/labels'
  import type { Attachment } from 'svelte/attachments'
  import { onDestroy } from 'svelte'
  import {
    START,
    applyWork,
    workGuess,
    forgingRow,
    fixPanel,
    applyCorrection,
    undoCorrection,
    markUpTo,
    type Recovery,
    type ForgingRow,
    type Correction,
  } from '../data/view/recovery'
  import type { CardView } from '../data/chain-view'
  import { planChain, MAX_QUANTITY, capQuantity } from '../data/view/card'
  import { nameIn, metalNote } from '../data/view/names'
  import type { LocalizedName, Dataset } from '../data/schema'
  import { currentLocale } from '../i18n/locale'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import { holdWakeLock } from '../wake-lock'
  import { watchScrolledAbove } from '../offscreen'
  import Icon from './Icon.svelte'
  import ForgeStep from './ForgeStep.svelte'
  import WeldStep from './WeldStep.svelte'
  import ChainCompact from './ChainCompact.svelte'
  let {
    dataset,
    card,
    seed,
    quantity,
    via,
    onquantity,
    onvia,
    onopen,
  }: {
    dataset: Dataset
    card: CardView
    seed: bigint
    quantity: number
    via: readonly string[]
    onquantity: (n: number) => void
    onvia: (id: string) => void
    onopen: (id: string, quantity: number) => void
  } = $props()
  const { appState, nav, view: settings } = useStores()
  const view = $derived(card.chain)
  const favourite = $derived(appState.isFavourite(card.goalId))
  // Progress belongs to the piece on this tab and resets synchronously with every plan input.
  const planKey = $derived(`${nav.cardKey}|${quantity}|${via.join(',')}|${settings.hitOrder}`)
  let recovery = $derived.by(() => {
    void planKey
    return {} as Record<string, Recovery>
  })
  type Panel =
    | {
        kind: 'fix'
        step: string
        at: number
        press: number
        applied: boolean
        row: ForgingRow
        choice: Correction | null
        opening: object
      }
    | { kind: 'work'; step: string; value: number; replace: boolean }
  let panel = $derived.by(() => {
    void planKey
    return null as Panel | null
  })
  let notice = $derived.by(() => {
    void planKey
    return null as { step: string; kind: 'set' | 'fix' } | null
  })
  const sections = new SvelteMap<string, HTMLElement>()
  function bindStep(id: string): Attachment<HTMLElement> {
    return (element) => {
      sections.set(id, element)
      return () => {
        sections.delete(id)
      }
    }
  }
  function tap(id: string, at: number, jump = false) {
    const row = forgingRows[id]
    if (!row?.hits || row.status === 'destroyed' || row.status === 'no-plan') return
    const group = row.groups.find((g) => g.start === at)
    if (!group) return
    const marks = (recovery[id] ?? START).marks
    const press = marks > at && marks < at + group.n ? marks - at + 1 : 1
    panel = { kind: 'fix', step: id, at, press, applied: false, row, choice: null, opening: {} }
    notice = null
    if (jump) sections.get(id)?.scrollIntoView({ block: 'start' })
  }
  function correct(c: Correction) {
    if (!panel || panel.kind !== 'fix') return
    const p = panel
    const rec = applyCorrection(recovery[p.step] ?? START, p.row, p.at, c, p.applied)
    recovery = { ...recovery, [p.step]: rec }
    notice = null
    const step = view.steps.find((s) => s.id === p.step)!
    if (forgingRow(dataset, solved[p.step]!, step, rec, settings.hitOrder).status === 'destroyed')
      panel = null
    else panel = { ...p, applied: true, choice: c }
  }
  function press(k: number) {
    if (!panel || panel.kind !== 'fix') return
    panel = { ...panel, press: k }
    if (panel.choice?.kind === 'instead') {
      const step = panel.choice.step
      const refused = fixPanel(dataset, panel.row, panel.at, k)
        .keys.flat()
        .some((key) => key.step === step && key.caption === 'refused')
      if (refused) {
        const p = panel
        if (p.applied) recovery = { ...recovery, [p.step]: undoCorrection(recovery[p.step] ?? START) }
        panel = { ...p, applied: false, choice: null }
      } else correct({ ...panel.choice, press: k })
    }
  }
  function mark() {
    if (!panel || panel.kind !== 'fix') return
    const p = panel
    recovery = { ...recovery, [p.step]: markUpTo(recovery[p.step] ?? START, p.row, p.at, p.applied) }
    panel = null
    notice = null
  }
  function undo(id: string) {
    const kind = forgingRows[id]?.change.kind === 'set' ? 'set' : 'fix'
    recovery = { ...recovery, [id]: undoCorrection(recovery[id] ?? START) }
    panel = null
    notice = { step: id, kind }
  }
  function restart(id: string) {
    recovery = { ...recovery, [id]: START }
    panel = null
    notice = null
  }
  let editing = $state(false)
  const titleId = $props.id()

  let article = $state<HTMLElement>()
  let rows = $state<HTMLElement>()
  let compact = $state(false)
  let box = $state({ left: 0, width: 0 })
  /** each forging's target and hit plan, solved once here for the steps and the compact view */
  const solved = $derived(planChain(dataset, view, seed, settings.hitOrder))
  const forgingRows = $derived(
    Object.fromEntries(
      view.steps
        .filter((step) => step.kind === 'forge')
        .map((step) => [
          step.id,
          forgingRow(dataset, solved[step.id]!, step, recovery[step.id] ?? START, settings.hitOrder),
        ]),
    ),
  )
  const active = $derived(
    Object.values(forgingRows).some((row) => row.status === 'forging' && (row.done > 0 || row.canUndo)),
  )
  $effect(() => holdWakeLock(active))
  onDestroy(() => holdWakeLock(false))
  $effect(() => (rows ? watchScrolledAbove(rows, (above) => (compact = above)) : undefined))
  $effect(() => {
    if (!compact || !article) return
    const place = () => {
      const r = article!.getBoundingClientRect()
      box = { left: r.left, width: r.width }
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  })
  function focusQuantity(): Attachment<HTMLInputElement> {
    return (input) => {
      input.focus()
      input.select()
    }
  }
  function change(n: number) {
    if (Number.isFinite(n)) onquantity(capQuantity(Math.trunc(n)))
    editing = false
  }
  const joined = (labels: LocalizedName[]) => labels.map((l) => nameIn(l, currentLocale())).join(' + ')
  const shownMetal = $derived(card.title ? metalNote(card.title, card.metal, currentLocale()) : undefined)
</script>

<article aria-labelledby={titleId} class="card" data-testid="chain" bind:this={article}>
  <header>
    <Icon index={card.icon} size={40} />
    <div class="name">
      <b id={titleId} data-testid="card-title">{cardTitle(card, currentLocale())}</b>
      <div class="meta">
        {shownMetal ?? ''}{#if card.tier !== undefined}{shownMetal ? ' · ' : ''}{m.tier_short({
            tier: card.tier,
          })}{/if}
      </div>
    </div>
    <div class="quantity">
      <button
        type="button"
        aria-label={m.chain_quantity_less()}
        disabled={quantity <= 1}
        onclick={() => change(quantity - 1)}
      >
        −
      </button>{#if editing}<input
          {@attach focusQuantity()}
          aria-label={m.chain_quantity()}
          type="number"
          min="1"
          max={MAX_QUANTITY}
          value={quantity}
          onchange={(e) => change(e.currentTarget.valueAsNumber)}
          onkeydown={(e) => {
            if (e.key === 'Enter') change(e.currentTarget.valueAsNumber)
          }}
        />{:else}<button
          type="button"
          aria-label={m.chain_quantity_value({ quantity })}
          onclick={() => (editing = true)}
        >
          {quantity}
        </button>{/if}<button
        type="button"
        aria-label={m.chain_quantity_more()}
        disabled={quantity >= MAX_QUANTITY}
        onclick={() => change(quantity + 1)}
      >
        +
      </button>
    </div>
    {#if !card.custom}<button
        type="button"
        class="favourite"
        aria-label={favourite ? m.fav_remove() : m.fav_add()}
        aria-pressed={favourite}
        onclick={() => appState.toggleFavourite(card.goalId)}
      >
        {favourite ? '★' : '☆'}
      </button>{/if}
  </header>
  {#if view.materials.length || view.welds}<div class="need" data-testid="chain-need">
      <span>{m.chain_need()}</span>{#each view.materials as material, i (i)}
        {#snippet label()}
          <Icon index={material.icon} size={18} /><b>{material.count}</b>
          {nameIn(material.name, currentLocale())}
        {/snippet}
        {#if material.producerGoalId}
          <button
            type="button"
            class="material"
            aria-label={m.chain_open_material({ name: nameIn(material.name, currentLocale()) })}
            onclick={() => onopen(material.producerGoalId!, material.count)}
          >
            {@render label()}
          </button>
        {:else}<span>{@render label()}</span>{/if}
      {/each}{#if view.welds}<span>{m.chain_welds({ count: view.welds })}</span><span>
          {m.chain_flux({ count: view.flux })}
        </span>{/if}
    </div>
  {/if}
  {#each view.steps.filter((s) => s.spare > 0) as step (step.id)}<div class="spare">
      {m.chain_spare({ count: step.spare, item: stepName(step, currentLocale()) })}
    </div>{/each}
  <div class="steps" bind:this={rows}>
    {#each view.steps as step, i (step.id)}
      {#if i}<span class="arrow" aria-hidden="true">▼</span>{/if}
      <section
        class={['step', { weld: step.kind === 'weld', goal: step.isGoal }]}
        data-testid="chain-step"
        data-id={step.id}
        {@attach bindStep(step.id)}
      >
        {#if step.kind === 'forge'}<ForgeStep
            {step}
            plan={solved[step.id]!}
            row={forgingRows[step.id]!}
            fix={panel?.kind === 'fix' && panel.step === step.id
              ? {
                  view: fixPanel(dataset, panel.row, panel.at, panel.press),
                  origin: panel.row,
                  opening: panel.opening,
                  choice: panel.choice,
                }
              : null}
            work={panel?.kind === 'work' && panel.step === step.id ? panel.value : null}
            onopenwork={() => {
              const at = panel?.kind === 'fix' && panel.step === step.id ? panel.at : undefined
              const row = panel?.kind === 'fix' && panel.step === step.id ? panel.row : forgingRows[step.id]!
              const replace = panel?.kind === 'fix' && panel.step === step.id && panel.applied
              panel = { kind: 'work', step: step.id, value: workGuess(row, at), replace }
              notice = null
            }}
            onwork={(value) => {
              recovery = {
                ...recovery,
                [step.id]: applyWork(
                  recovery[step.id] ?? START,
                  value,
                  panel?.kind === 'work' && panel.replace,
                ),
              }
              panel = null
              notice = null
            }}
            undone={notice?.step === step.id ? notice.kind : null}
            ontap={(at) => tap(step.id, at)}
            oncorrect={correct}
            onpress={press}
            onmark={mark}
            onundo={() => undo(step.id)}
            onstartover={() => restart(step.id)}
            onclose={() => {
              panel = null
            }}
          />{:else}<WeldStep {step} />{/if}
        {#if step.isGoal && card.variants.length}<div
            class="variants"
            role="group"
            aria-label={m.chain_variants()}
          >
            {#each card.variants as option (option.id)}<button
                type="button"
                class={{ selected: option.id === step.id }}
                aria-pressed={option.id === step.id}
                onclick={() => onopen(option.id, quantity)}
              >
                {card.variantsByInput ? joined(option.inputs) : nameIn(option.name, currentLocale())}<small>
                  {card.variantsByInput
                    ? m.chain_variant_runs({ forgings: option.forgings, perRun: option.perRun })
                    : m.chain_variant({
                        input: joined(option.inputs),
                        forgings: option.forgings,
                        perRun: option.perRun,
                      })}
                </small>
              </button>{/each}
          </div>
        {:else if !step.isGoal && step.options.length > 1}<div
            class="variants"
            role="group"
            aria-label={m.chain_variants()}
          >
            {#each step.options as option (option.id)}<button
                type="button"
                class={{ selected: option.id === step.id }}
                aria-pressed={option.id === step.id}
                onclick={() => onvia(option.id)}
              >
                {m.chain_variant({
                  input: joined(option.via),
                  forgings: option.forgings,
                  perRun: option.perRun,
                })}
              </button>{/each}
          </div>{/if}
      </section>
    {/each}
  </div>
</article>
{#if compact && Object.keys(solved).length}
  <div class="compact" data-testid="card-compact" style:left="{box.left}px" style:width="{box.width}px">
    <ChainCompact {view} rows={forgingRows} ontap={(id, at) => tap(id, at, true)} />
  </div>
{/if}

<style>
  .card {
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--panel);
    min-width: 0;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding-bottom: 10px;
  }
  .name {
    min-width: 0;
    flex: 1;
  }
  .name > b {
    font: 500 22px/1.15 var(--display);
    overflow-wrap: anywhere;
  }
  .meta {
    color: var(--muted);
    font-size: 12px;
    overflow-wrap: anywhere;
  }
  .quantity {
    display: flex;
    border: 1px solid var(--line);
    background: var(--sunk);
    border-radius: 8px;
    flex: none;
  }
  .quantity button {
    min-width: 44px;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    color: var(--fg);
    font: 700 24px var(--mono);
  }
  .favourite {
    flex: none;
    min-width: 44px;
    min-height: 44px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--sunk);
    color: var(--fg);
    font-size: 28px;
    cursor: pointer;
  }
  .favourite[aria-pressed='true'] {
    color: var(--accent);
  }
  .quantity input {
    width: 54px;
    padding: 2px;
  }
  .quantity button:disabled {
    opacity: 0.4;
  }
  .need {
    border-top: 1px solid var(--line);
    padding: 8px 0 10px;
    display: flex;
    gap: 20px 12px;
    flex-wrap: wrap;
    color: var(--muted);
    font-size: 12px;
  }
  .need > span,
  .material {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .material {
    min-height: 44px;
    min-width: 44px;
    padding: 0;
    margin: -10px 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    text-decoration: underline dotted;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .material:hover,
  .material:focus-visible {
    text-decoration-style: solid;
  }
  .need b {
    color: var(--fg);
  }
  .spare {
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 8px;
  }
  .steps {
    min-width: 0;
  }
  .step {
    scroll-margin-top: calc(var(--search-bar-h) + 12px);
    padding: 9px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: color-mix(in srgb, var(--fg) 3%, var(--panel));
    display: grid;
    gap: 8px;
    min-width: 0;
  }
  .step.weld {
    border-style: dashed;
    border-color: var(--muted);
    background: none;
  }
  /* the goal stands out by a slightly lighter fill, not by a contrasting frame */
  .step.goal {
    background: color-mix(in srgb, var(--fg) 7%, var(--panel));
  }
  .arrow {
    display: block;
    color: var(--muted);
    font-size: 10px;
    height: 14px;
    padding-left: 16px;
  }
  .variants {
    display: flex;
    border: 1px solid var(--line);
    border-radius: 6px;
    overflow: hidden;
  }
  .variants button {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    padding: 5px;
    border: 1px solid transparent;
    background: var(--sunk);
    color: var(--muted);
    font-size: 12px;
    overflow-wrap: anywhere;
    cursor: pointer;
  }
  .variants small {
    display: block;
  }
  .variants button.selected {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, var(--panel));
    color: var(--fg);
  }
  .compact {
    position: fixed;
    top: var(--search-bar-h);
    z-index: 15;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--panel);
    padding: 0 8px;
    display: grid;
    gap: 8px;
  }
  @media (max-width: 400px) {
    .card {
      padding: 8px;
    }
    .step {
      padding: 4px;
    }
    .quantity {
      margin-left: auto;
    }
  }
</style>
