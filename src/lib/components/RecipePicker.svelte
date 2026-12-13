<script lang="ts">
  /**
   * Browse recipes. A metal page lists all of that metal's recipes by the input's form (Ingot, Double Ingot...),
   * each split into quiet Tools / Armor / Parts / Other subgroups; "Other" lists the recipes without a metal by
   * input.
   * Emits "family:<key>" or "recipe:<id>". Search lives in SearchBox, the metal list in MetalNav.
   */
  import { favouriteEntries, groupEntries, type Entry } from '../data/entries'
  import { browsePlace, selOf, browseMetal, groupMetals } from '../data/select'
  import { GROUPS, isWeld, withAlt, type Dataset, type Group, type Locale } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import Icon from './Icon.svelte'
  import MetalNav from './MetalNav.svelte'
  import SideDrawer from './SideDrawer.svelte'

  const { appState } = useStores()

  /** a real space before the English name: Svelte trims literal ones, and screen readers need it */
  const SP = ' '

  let { dataset, locale, onselect }: { dataset: Dataset; locale: Locale; onselect: (sel: string) => void } =
    $props()

  const groupLabel: Record<Group, () => string> = {
    tool: m.group_tool,
    armor: m.group_armor,
    part: m.group_part,
    other: m.group_other,
  }
  const isFav = $derived(appState.ui.group === 'fav')
  const favourites = $derived(
    favouriteEntries(dataset, locale, appState.favourites).filter(
      (e) => isFav || e.goal.metal === (isOther ? undefined : metal),
    ),
  )
  const isOther = $derived(appState.ui.group === 'other')
  const metal = $derived(browseMetal(dataset, appState.ui.metal))
  const metalObj = $derived(dataset.metals.find((x) => x.key === metal))
  let navOpen = $state(false)
  /** "Copper", or "Other" */
  const currentLabel = $derived(
    isFav ? m.fav_title() : isOther || !metalObj ? groupLabel.other() : withAlt(metalObj.name, locale),
  )

  /** entries grouped by the input's shown name; on a metal page only the form ("Ingot", "Plate"), since the
   * metal is in the title. A tag and an item may both read "Copper Ingot": they share a group. */
  function byInput(entries: Entry[], formOnly: boolean) {
    const groups: { key: string; label: string; icon?: number; items: Entry[] }[] = []
    for (const e of entries) {
      const input = isWeld(e.goal) ? (e.goal.inputs.find((i) => i.kind) ?? e.goal.inputs[0]) : e.goal.input
      const kind = formOnly ? input.kind : undefined
      const label =
        formOnly && kind
          ? withAlt(kind, locale)
          : formOnly && isWeld(e.goal)
            ? ''
            : withAlt(input.name, locale)
      let g = groups.find((x) => x.key === label)
      if (!g) groups.push((g = { key: label, label, icon: input.icon, items: [] }))
      g.items.push(e)
    }
    return groups
  }

  /** input groups, each split by category (Tools / Armor / Parts / Other, in that order, empty ones left out);
   * the Other page has a single unlabelled category */
  const inputGroups = $derived.by(() => {
    if (isFav) return []
    if (isOther)
      return byInput(groupEntries(dataset, locale, 'other', undefined), false).map((g) => ({
        ...g,
        cats: [{ group: null, items: g.items }],
      }))
    const entries = GROUPS.filter(
      (g) => g === 'other' || groupMetals(dataset, g).some((x) => x.key === metal),
    ).flatMap((g) => groupEntries(dataset, locale, g, metal))
    return byInput(entries, true).map((g) => ({
      ...g,
      cats: GROUPS.map((c) => ({
        group: c as Group | null,
        items: g.items.filter((e) => e.group === c),
      })).filter((c) => c.items.length),
    }))
  })
</script>

<section class="picker">
  <div class="current">
    <h2 class="current-label">{currentLabel}</h2>
    <button class="btn nav-toggle" type="button" aria-haspopup="dialog" onclick={() => (navOpen = true)}>
      <span>{currentLabel}</span><span aria-hidden="true">▾</span>
    </button>
  </div>
  {#if navOpen}
    <SideDrawer title={m.nav_metals()} onclose={() => (navOpen = false)}>
      <MetalNav {dataset} {locale} onpick={() => (navOpen = false)} />
    </SideDrawer>
  {/if}

  {#if favourites.length}
    <div class="cat" role="group" aria-label={m.fav_title()}>
      {#if !isFav}<h3 class="input-head">{m.fav_title()}</h3>{/if}
      <div class="grid">
        {#each favourites as e (e.goal.id)}
          <button
            class="item"
            class:weld={isWeld(e.goal)}
            type="button"
            data-testid="recipe-item"
            data-sel={e.sel}
            data-recipe={e.goal.id}
            aria-pressed={appState.ui.selected === e.sel && (!e.goal.metal || e.goal.metal === metal)}
            onclick={() => {
              if (isFav) appState.setUi({ selected: selOf(e.goal), ...browsePlace(e.goal), group: 'fav' })
              onselect(e.sel)
            }}
          >
            <Icon index={e.goal.output.icon} />
            {#if appState.isFavourite(e.goal.id)}<span role="img" aria-label={m.fav_marker()}>★</span>{/if}
            {#if isWeld(e.goal)}
              <span class="weld-badge" role="img" aria-label={m.chain_weld_step()}>
                <Icon index={dataset.anvils?.[String(e.goal.tier)]?.icon} size={18} />
              </span>
            {/if}
            <span class="nm">
              <span class="title">
                {e.title}{e.goal.output.count > 1 ? ` ×${e.goal.output.count}` : ''}
              </span>
              {#if e.alt}{SP}<span class="alt">{e.alt}</span>{/if}
            </span>
          </button>
        {/each}
      </div>
    </div>
  {:else if isFav}
    <p class="note empty">{m.fav_empty()}</p>
  {/if}
  {#each inputGroups as g (g.key)}
    <div
      class="input-group"
      role="group"
      aria-label={g.label ? m.picker_from_group({ input: g.label }) : undefined}
    >
      {#if g.label}<h3 class="input-head">
          {#if g.icon !== undefined}<Icon index={g.icon} size={20} />{/if}
          <span>{g.label}</span>
        </h3>{/if}
      {#each g.cats as c (c.group)}
        <div class="cat" role="group" aria-label={c.group ? groupLabel[c.group]() : undefined}>
          {#if c.group}<h4 class="cat-head">
              {groupLabel[c.group]()}<span class="n">{c.items.length}</span>
            </h4>{/if}
          <div class="grid">
            {#each c.items as e (e.goal.id)}
              <button
                class="item"
                class:weld={isWeld(e.goal)}
                type="button"
                data-testid="recipe-item"
                data-sel={e.sel}
                data-recipe={e.goal.id}
                aria-pressed={appState.ui.selected === e.sel && (!e.goal.metal || e.goal.metal === metal)}
                onclick={() => {
                  if (isFav) appState.setUi({ selected: selOf(e.goal), ...browsePlace(e.goal), group: 'fav' })
                  onselect(e.sel)
                }}
              >
                <Icon index={e.goal.output.icon} />
                {#if appState.isFavourite(e.goal.id)}<span role="img" aria-label={m.fav_marker()}>
                    ★
                  </span>{/if}
                {#if isWeld(e.goal)}
                  <span class="weld-badge" role="img" aria-label={m.chain_weld_step()}>
                    <Icon index={dataset.anvils?.[String(e.goal.tier)]?.icon} size={18} />
                  </span>
                {/if}
                <span class="nm">
                  <span class="title">
                    {e.title}{e.goal.output.count > 1 ? ` ×${e.goal.output.count}` : ''}
                  </span>
                  {#if e.alt}{SP}<span class="alt">{e.alt}</span>{/if}
                </span>
              </button>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <p class="note empty">
      {#if !isFav}{m.picker_empty()}{/if}
    </p>
  {/each}
</section>

<style>
  .picker {
    display: grid;
    gap: 12px;
    min-width: 0;
  }
  .item[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .current-label {
    font-family: var(--display);
    font-size: 18px;
    text-transform: none;
    letter-spacing: 0;
    color: var(--fg);
    margin: 0;
  }
  .nav-toggle {
    display: none;
    width: 100%;
    justify-content: space-between;
    align-items: center;
    font-size: 15px;
  }
  /* phones and narrow windows: no left column, the metals open in a drawer */
  @media (max-width: 900px) {
    .current-label {
      display: none;
    }
    .nav-toggle {
      display: flex;
    }
  }
  .input-group {
    display: grid;
    gap: 6px;
  }
  .input-group + .input-group {
    margin-top: 10px;
  }
  .cat {
    display: grid;
    gap: 4px;
  }
  /* second level: a quiet label, so the input stays the main heading */
  .cat-head {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin: 4px 0 0 2px;
    font-family: var(--body);
    font-size: 11px;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: color-mix(in srgb, var(--muted) 75%, transparent);
  }
  .cat-head .n {
    font-family: var(--mono);
    letter-spacing: 0;
  }
  .input-head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 8px 0 0;
    font-family: var(--body);
    font-size: 15px;
    font-weight: 600;
    color: var(--fg);
  }
  .grid {
    display: grid;
    /* at most 5 columns: each column is at least a fifth of the row (minus gaps) and at least 170 px */
    grid-template-columns: repeat(auto-fill, minmax(max(170px, (100% - 4 * 6px) / 5), 1fr));
    gap: 6px;
  }
  .weld-badge {
    position: absolute;
    right: 2px;
    top: 2px;
    display: flex;
    pointer-events: none;
  }
  .item {
    position: relative;
    min-height: 52px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: var(--panel);
    cursor: pointer;
    text-align: left;
    min-width: 0;
  }
  .item.weld {
    padding-right: 26px;
  }
  .item:hover {
    border-color: var(--line);
  }
  .nm {
    min-width: 0;
    line-height: 1.2;
    font-size: 13.5px;
    overflow-wrap: anywhere;
  }
  .title {
    display: block;
  }
  .alt {
    display: block;
    color: var(--muted);
    font-size: 12px;
  }
  .empty {
    grid-column: 1 / -1;
  }
</style>
