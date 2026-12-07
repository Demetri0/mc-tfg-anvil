<script lang="ts">
  /** Target, rules and hit plan for one recipe and seed, with tap-to-mark progress. */
  import { parseRule } from '../core/rules'
  import { formatPlan, simulate, solve } from '../core/solver'
  import { onDestroy } from 'svelte'
  import { fly } from 'svelte/transition'
  import { computeTarget } from '../core/target'
  import { m } from '../paraglide/messages.js'
  import { reduceMotion, watchScrolledAbove } from '../offscreen'
  import { holdWakeLock } from '../wake-lock'
  import ChainStages, { type Stage } from './ChainStages.svelte'
  import HeatScale from './HeatScale.svelte'
  import Icon from './Icon.svelte'
  import PlanChips from './PlanChips.svelte'
  import RuleList from './RuleList.svelte'

  /** a real space before the English name: Svelte trims literal ones, and screen readers need it */
  const SP = ' '

  let {
    recipeId,
    rules: rawRules,
    seed,
    title,
    subtitle = '',
    input,
    titleAlt,
    anvil,
    inputAlt,
    inputIcon,
    onopeninput,
    icon,
    tier,
    stages = [],
    onopenstage = () => {},
  }: {
    recipeId: string
    rules: string[]
    seed: bigint
    title: string
    subtitle?: string
    /** the material to put on the anvil */
    input?: string
    /** English names in brackets after translated ones */
    titleAlt?: string
    /** the anvil the tier needs at least: its name and icon */
    anvil?: { name: string; icon?: number }
    inputAlt?: string
    inputIcon?: number
    /** set when a recipe in the data makes the input: the badge becomes a button that opens it */
    onopeninput?: () => void
    icon?: number
    tier?: number
    /** the anvil stages before this recipe, earliest first, shown above the card and in the compact card */
    stages?: Stage[]
    onopenstage?: (i: number) => void
  } = $props()

  /** hits marked on each earlier stage */
  let stageDone = $state<number[]>([])

  let done = $state(0)
  let copied = $state(false)
  const rules = $derived(rawRules.map(parseRule).filter((r) => r !== null))
  const goal = $derived(computeTarget(seed, recipeId))
  const plan = $derived(solve(goal, rules))
  const work = $derived(plan ? simulate(plan, done) : 0)
  const tail = $derived(plan ? plan.slice(-3).reverse() : null)

  // keep the screen on while hammering; released when the plan is done, reset or the card goes away
  $effect(() => holdWakeLock(plan !== null && done > 0 && done < plan.length))
  onDestroy(() => holdWakeLock(false))

  // Compact sticky card: shown while the hit plan is scrolled up under the search bar.
  let article: HTMLElement | undefined = $state()
  let planEl: HTMLElement | undefined = $state()
  let compact = $state(false)
  let box = $state({ left: 0, width: 0 })
  // watch the row of chips: it is what the compact card stands in for
  $effect(() => {
    const row = planEl?.querySelector('.seq')
    return row ? watchScrolledAbove(row, (above) => (compact = above)) : undefined
  })
  // the bar is fixed, so it copies the card's horizontal place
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

  function mark(n: number) {
    done = n
  }

  async function copy() {
    try {
      if (!plan) return
      await navigator.clipboard.writeText(formatPlan(plan))
      copied = true
      setTimeout(() => (copied = false), 1200)
    } catch {
      // clipboard blocked: the chips stay visible
    }
  }
</script>

{#if stages.length}
  <ChainStages {stages} {seed} onopen={onopenstage} bind:done={stageDone} />
{/if}

<article class="card" bind:this={article}>
  <div class="what">
    <Icon index={icon} size={48} />
    <div class="nm">
      <div class="title" data-testid="card-title">
        {title}{#if titleAlt}{SP}<span class="alt">({titleAlt})</span>{/if}
      </div>
      <div class="sub">
        {subtitle}
      </div>
    </div>
  </div>

  <div class="badges">
    {#if input}
      <svelte:element
        this={onopeninput ? 'button' : 'div'}
        class="input"
        class:link={!!onopeninput}
        data-testid="card-input"
        type={onopeninput ? 'button' : undefined}
        title={onopeninput ? m.card_from_open() : undefined}
        onclick={onopeninput}
        role={onopeninput ? undefined : 'group'}
      >
        <span class="legend">{m.card_from()}</span>
        <Icon index={inputIcon} size={32} />
        <span class="in-name">
          <b>{input}</b>
          {#if inputAlt}{SP}<span class="alt">{inputAlt}</span>{/if}
        </span>
        {#if onopeninput}<span class="go" aria-hidden="true">›</span>{/if}
      </svelte:element>
    {/if}
    {#if tier !== undefined}
      <div
        class="anvil"
        data-testid="card-anvil"
        role="img"
        aria-label={m.card_anvil_label({ anvil: anvil?.name ?? '', tier })}
        title={anvil?.name}
      >
        <span class="legend" aria-hidden="true">{m.card_tier_legend()}</span>
        <Icon index={anvil?.icon} size={32} />
        <b>{m.card_tier_plus({ tier })}</b>
      </div>
    {/if}
  </div>

  <div class="target">
    <h2>{m.card_target()}</h2>
    <div class="num"><b data-testid="target">{goal}</b><span>{m.card_target_of()}</span></div>
    <HeatScale {goal} current={done ? work : null} />
  </div>

  <RuleList {rules} {tail} />

  <div class="plan" bind:this={planEl}>
    <div class="plan-head">
      <h2>{m.card_plan()}</h2>
      {#if plan}
        <span class="count">
          {m.hits_count({ count: plan.length })}
          <button class="copy" type="button" onclick={copy} aria-label={copied ? m.copied() : m.copy_hits()}>
            {copied ? m.copied() : m.copy_short()}
          </button>
        </span>
      {/if}
    </div>
    {#if plan}
      <PlanChips {plan} {done} onmark={mark} />
      <div class="progress">
        <span data-testid="progress">
          {done ? m.card_progress({ done, total: plan.length, work }) : m.card_progress_hint()}
        </span>
        {#if done}<button class="btn" type="button" onclick={() => mark(0)}>{m.card_reset()}</button>{/if}
      </div>
    {:else}
      <p class="err">{m.no_plan()}</p>
    {/if}
  </div>

  <div class="rid"><code>{recipeId}</code></div>
</article>

{#if compact && plan}
  <div
    class="compact"
    data-testid="card-compact"
    style:left="{box.left}px"
    style:width="{box.width}px"
    transition:fly={{ y: -14, duration: reduceMotion() ? 0 : 180 }}
  >
    {#if stages.length}
      <ChainStages {stages} {seed} onopen={onopenstage} bind:done={stageDone} compact />
    {/if}
    <div class="c-head">
      <Icon index={icon} size={28} />
      <div class="c-name">
        <b>{title}</b>
        {#if subtitle}<span>{subtitle}</span>{/if}
      </div>
      <div class="c-target">
        <span>{m.card_target()}</span>
        <b data-testid="compact-target">{goal}</b>
      </div>
    </div>
    <PlanChips {plan} {done} onmark={mark} compact />
  </div>
{/if}

<style>
  /* the compact sticky card: name, target and the hit plan, just below the search bar */
  .compact {
    position: fixed;
    top: var(--search-bar-h);
    z-index: 15;
    display: grid;
    gap: 8px;
    padding: 10px 12px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    box-shadow: 0 14px 30px -18px rgb(0 0 0 / 0.6);
    min-width: 0;
  }
  .c-head {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .c-name {
    display: grid;
    min-width: 0;
    flex: 1;
    line-height: 1.2;
  }
  .c-name b {
    font-family: var(--display);
    font-size: 16px;
    font-weight: 400;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .c-name span {
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .c-target {
    display: flex;
    align-items: baseline;
    gap: 6px;
    flex: none;
  }
  .c-target span {
    font-family: var(--display);
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  .c-target b {
    font: 700 26px/1 var(--mono);
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 16px;
    display: grid;
    gap: 16px 28px;
    min-width: 0;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: 'what badges' 'target rules' 'plan plan' 'rid rid';
  }
  @media (max-width: 720px) {
    .card {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'what' 'badges' 'target' 'plan' 'rules' 'rid';
    }
  }
  .anvil {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px 6px 8px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--bg);
  }
  .anvil b {
    font: 700 18px/1 var(--mono);
  }
  .what {
    grid-area: what;
    display: flex;
    gap: 12px;
    align-items: center;
    min-width: 0;
  }
  .nm {
    min-width: 0;
  }
  .title {
    font-family: var(--display);
    font-size: 21px;
    line-height: 1.15;
    overflow-wrap: anywhere;
  }
  .alt {
    font-family: var(--body);
    font-weight: 400;
    font-size: 0.7em;
    color: var(--muted);
  }
  .sub {
    color: var(--muted);
    font-size: 13px;
  }
  .badges {
    grid-area: badges;
    justify-self: end;
    align-self: start;
    display: flex;
    flex-wrap: nowrap; /* side by side; a long material name wraps inside its badge instead */
    justify-content: flex-end;
    gap: 8px;
    min-width: 0;
    padding-top: 8px; /* room for the legends on the borders */
  }
  .input,
  .anvil {
    position: relative;
  }
  .input {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px 6px 8px;
    border-radius: 10px;
    border: 1px solid color-mix(in srgb, var(--accent) 55%, transparent);
    background: color-mix(in srgb, var(--accent) 14%, var(--panel));
    min-width: 0;
  }
  /* a label sitting on the badge's top border, like a fieldset legend */
  .legend {
    position: absolute;
    top: 0;
    left: 10px;
    transform: translateY(-50%);
    padding: 0 4px;
    background: var(--panel);
    font-family: var(--display);
    font-size: 11px;
    line-height: 1.2;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  /* the input is made by another recipe: the whole badge opens it */
  .input.link {
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
    min-height: var(--tap);
  }
  .input.link:hover,
  .input.link:focus-visible {
    border-color: var(--accent);
  }
  .go {
    color: var(--accent);
    font-size: 20px;
    line-height: 1;
    margin-left: 2px;
  }
  .input .legend {
    color: var(--accent);
  }
  .in-name {
    display: grid;
    line-height: 1.2;
    min-width: 0;
  }
  .in-name b {
    font-size: 15px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .in-name .alt {
    font-size: 12px;
    color: var(--muted);
  }
  .target {
    grid-area: target;
    display: grid;
    gap: 8px;
  }
  .num {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
  }
  .num b {
    font: 700 44px/1 var(--mono);
  }
  .num span {
    color: var(--muted);
    font-size: 13px;
  }
  .card > :global(.rules) {
    grid-area: rules;
  }
  .plan {
    grid-area: plan;
    display: grid;
    gap: 10px;
  }
  .plan-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .progress {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--muted);
  }
  .err {
    color: var(--neg);
    margin: 0;
  }
  .rid {
    grid-area: rid;
    display: flex;
    gap: 6px;
    align-items: center;
    font-family: var(--mono);
    font-size: 12px;
    color: var(--muted);
    min-width: 0;
  }
  .rid code {
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .count {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .copy {
    min-height: var(--tap);
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: transparent;
    color: var(--accent);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
  }
  .copy:hover {
    border-color: var(--accent);
  }
  /* phone: the badges go on their own line under the title, so the title keeps the full width
     (after the base rules so it wins) */
  @media (max-width: 720px) {
    .badges {
      justify-self: start;
      justify-content: flex-start;
      flex-wrap: wrap;
      margin-top: -8px;
      margin-left: 60px; /* lines up with the title, past the 48 px item icon */
    }
    .what {
      align-items: flex-start;
    }
  }
</style>
