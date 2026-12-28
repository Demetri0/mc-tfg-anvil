<script lang="ts">
  import { stepName } from '../i18n/labels'
  import type { Attachment } from 'svelte/attachments'
  import { onDestroy } from 'svelte'
  import { chainView, inputLabels, type ChainView, type Solved } from '../data/chain-view'
  import { nameIn } from '../data/view/names'
  import type { LocalizedName } from '../data/schema'
  import { goalsOf } from '../data/select'
  import { currentLocale } from '../i18n/locale'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import { computeTarget } from '../core/target'
  import { parseRule } from '../core/rules'
  import { solve } from '../core/solver'
  import { holdWakeLock } from '../wake-lock'
  import { watchScrolledAbove } from '../offscreen'
  import Icon from './Icon.svelte'
  import ForgeStep from './ForgeStep.svelte'
  import WeldStep from './WeldStep.svelte'
  import ChainCompact from './ChainCompact.svelte'
  let {
    view,
    goalName,
    goalIcon,
    metalName,
    tier,
    seed,
    quantity,
    progressKey,
    onquantity,
    onvia,
    siblings,
    onsibling,
    onmaterial,
  }: {
    view: ChainView
    goalName: LocalizedName | null
    goalIcon?: number
    metalName?: LocalizedName
    tier?: number
    seed: bigint
    quantity: number
    progressKey: string
    onquantity: (n: number) => void
    onvia: (id: string) => void
    siblings: { id: string; name: LocalizedName }[]
    onsibling: (id: string) => void
    onmaterial: (id: string, count: number) => void
  } = $props()
  const { datasetState, appState, view: settings } = useStores()
  const goalId = $derived(view.steps.find((step) => step.isGoal)?.id)
  const canFavourite = $derived(
    datasetState.dataset && goalsOf(datasetState.dataset).some((goal) => goal.id === goalId),
  )
  const favourite = $derived(goalId !== undefined && appState.isFavourite(goalId))
  let done = $state<Record<string, number>>({})
  // marks count hits of a plan: a new plan (another order of hits included) starts over
  $effect(() => {
    void progressKey
    void settings.hitOrder
    done = {}
  })
  let editing = $state(false)
  const titleId = $props.id()

  let article = $state<HTMLElement>()
  let rows = $state<HTMLElement>()
  let compact = $state(false)
  let box = $state({ left: 0, width: 0 })
  /** each forging's target and hit plan, solved once here for the steps and the compact view */
  const solved = $derived(
    Object.fromEntries(
      view.steps
        .filter((s) => s.kind === 'forge')
        .map((s) => {
          const target = computeTarget(seed, s.id)
          return [
            s.id,
            {
              target,
              plan: solve(
                target,
                s.rules.map(parseRule).filter((r) => r !== null),
                0,
                [],
                settings.hitOrder,
              ),
            },
          ]
        }),
    ) as Record<string, Solved>,
  )
  const active = $derived(
    Object.entries(solved).some(
      ([id, { plan }]) => plan && (done[id] ?? 0) > 0 && (done[id] ?? 0) < plan.length,
    ),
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
    if (Number.isFinite(n)) onquantity(Math.max(1, Math.min(999, Math.trunc(n))))
    editing = false
  }
  const joined = (labels: LocalizedName[]) => labels.map((l) => nameIn(l, currentLocale())).join(' + ')
  const goalOptions = $derived(
    datasetState.dataset
      ? goalsOf(datasetState.dataset).filter(
          (g) => g.id === view.steps.find((s) => s.isGoal)?.id || siblings.some((s) => s.id === g.id),
        )
      : [],
  )
  /** siblings that all make the same item (bars from an ingot or a double ingot) are told apart by their input */
  const sameOutput = $derived(
    new Set(goalOptions.map((g) => nameIn(g.output.name, currentLocale()))).size === 1,
  )
  function goalVariant(id: string) {
    const d = datasetState.dataset
    const g = d && goalsOf(d).find((g) => g.id === id)
    if (!g || !d) return ''
    return m.chain_variant({
      input: joined(inputLabels(g)),
      forgings: chainView(d, g, { quantity }).forgings,
      perRun: g.output.count,
    })
  }
  /** the metal under the title, unless the title already names it ("Steel Ingot" needs no "Steel ·") */
  const shownMetal = $derived.by(() => {
    if (!metalName) return undefined
    const metal = nameIn(metalName, currentLocale())
    return stepName({ name: goalName }, currentLocale()).toLowerCase().includes(metal.toLowerCase())
      ? undefined
      : metal
  })
</script>

<article aria-labelledby={titleId} class="card" data-testid="chain" bind:this={article}>
  <header>
    <Icon index={goalIcon} size={40} />
    <div class="name">
      <b id={titleId} data-testid="card-title">{stepName({ name: goalName }, currentLocale())}</b>
      <div class="meta">
        {shownMetal ?? ''}{#if tier !== undefined}{shownMetal ? ' · ' : ''}{m.tier_short({ tier })}{/if}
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
          max="999"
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
        disabled={quantity >= 999}
        onclick={() => change(quantity + 1)}
      >
        +
      </button>
    </div>
    {#if canFavourite}<button
        type="button"
        class="favourite"
        aria-label={favourite ? m.fav_remove() : m.fav_add()}
        aria-pressed={favourite}
        onclick={() => goalId && appState.toggleFavourite(goalId)}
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
            onclick={() => onmaterial(material.producerGoalId!, material.count)}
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
      >
        {#if step.kind === 'forge'}<ForgeStep
            {step}
            target={solved[step.id]!.target}
            plan={solved[step.id]!.plan}
            done={done[step.id] ?? 0}
            onmark={(n) => (done[step.id] = n)}
          />{:else}<WeldStep {step} />{/if}
        {#if step.isGoal && siblings.length}<div
            class="variants"
            role="group"
            aria-label={m.chain_variants()}
          >
            {#each goalOptions as option (option.id)}<button
                type="button"
                class={{ selected: option.id === step.id }}
                aria-pressed={option.id === step.id}
                onclick={() => onsibling(option.id)}
              >
                {sameOutput
                  ? joined(inputLabels(option))
                  : nameIn(option.output.name, currentLocale())}<small>
                  {goalVariant(option.id)}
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
    <ChainCompact {view} {solved} {done} onmark={(id, n) => (done[id] = n)} />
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
