<script lang="ts">
  /**
   * Browse recipes. A metal page lists all of that metal's recipes in Tools / Armor / Parts sections, each
   * split by the input's form (Ingot, Double Ingot...); "Other" lists the recipes without a metal by input.
   * Emits "family:<key>" or "recipe:<id>". Search lives in SearchBox, the metal list in MetalNav.
   */
  import { groupEntries, type Entry } from '../data/entries'
  import { browseMetal, groupMetals } from '../data/select'
  import { GROUPS, withAlt, type Dataset, type Group, type Locale } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { appState } from '../state/stores.svelte'
  import Icon from './Icon.svelte'
  import MetalNav from './MetalNav.svelte'
  import SideDrawer from './SideDrawer.svelte'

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
  const isOther = $derived(appState.ui.group === 'other')
  const metal = $derived(browseMetal(dataset, appState.ui.metal))
  const metalObj = $derived(dataset.metals.find((x) => x.key === metal))
  let navOpen = $state(false)
  /** "Copper", or "Other" */
  const currentLabel = $derived(isOther || !metalObj ? groupLabel.other() : withAlt(metalObj.name, locale))

  /** entries grouped by the input's shown name; on a metal page only the form ("Ingot", "Plate"), since the
   * metal is in the title. A tag and an item may both read "Copper Ingot": they share a group. */
  function byInput(entries: Entry[], formOnly: boolean) {
    const groups: { key: string; label: string; icon?: number; items: Entry[] }[] = []
    for (const e of entries) {
      const kind = formOnly ? e.recipe.input.kind : undefined
      const label = withAlt(kind ?? e.recipe.input.name, locale)
      let g = groups.find((x) => x.key === label)
      if (!g) groups.push((g = { key: label, label, icon: e.recipe.input.icon, items: [] }))
      g.items.push(e)
    }
    return groups
  }

  /** the sections to show: Tools / Armor / Parts of the metal (non-empty), or the single Other list */
  const sections = $derived.by(() => {
    if (isOther)
      return [{ group: 'other' as Group, entries: groupEntries(dataset, locale, 'other', undefined) }]
    // Tools / Armor / Parts of the metal, then its standalone recipes as "Other"
    return GROUPS.filter((g) => g === 'other' || groupMetals(dataset, g).some((x) => x.key === metal))
      .map((g) => ({ group: g, entries: groupEntries(dataset, locale, g, metal) }))
      .filter((x) => x.entries.length)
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

  {#each sections as sec (sec.group)}
    <section class="section" aria-label={groupLabel[sec.group]()}>
      {#if !isOther}<h3 class="section-head">
          {groupLabel[sec.group]()}<span class="n">{sec.entries.length}</span>
        </h3>{/if}
      {#each byInput(sec.entries, !isOther) as g (g.key)}
        <div class="input-group" role="group" aria-label={m.picker_from_group({ input: g.label })}>
          <h3 class="input-head">
            {#if g.icon !== undefined}<Icon index={g.icon} size={20} />{/if}
            <span>{g.label}</span>
          </h3>
          <div class="grid">
            {#each g.items as e (e.recipe.id)}
              <button
                class="item"
                type="button"
                data-testid="recipe-item"
                data-sel={e.sel}
                data-recipe={e.recipe.id}
                aria-pressed={appState.ui.selected === e.sel && (!e.recipe.metal || e.recipe.metal === metal)}
                onclick={() => onselect(e.sel)}
              >
                <Icon index={e.recipe.output.icon} />
                <span class="nm">
                  <span class="title">
                    {e.title}{e.recipe.output.count > 1 ? ` ×${e.recipe.output.count}` : ''}
                  </span>
                  {#if e.alt}{SP}<span class="alt">{e.alt}</span>{/if}
                </span>
              </button>
            {/each}
          </div>
        </div>
      {/each}
    </section>
  {:else}
    <p class="note empty">{m.picker_empty()}</p>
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
  .section {
    display: grid;
    gap: 6px;
  }
  .section + .section {
    margin-top: 12px;
  }
  .section-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 4px 0 0;
    font-family: var(--display);
    font-size: 16px;
    color: var(--fg);
  }
  .section-head .n {
    font-family: var(--mono);
    font-size: 12px;
    color: var(--muted);
  }
  .input-group {
    display: grid;
    gap: 6px;
  }
  .input-head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 8px 0 0;
    font-family: var(--body);
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
  }
  .grid {
    display: grid;
    /* at most 5 columns: each column is at least a fifth of the row (minus gaps) and at least 170 px */
    grid-template-columns: repeat(auto-fill, minmax(max(170px, (100% - 4 * 6px) / 5), 1fr));
    gap: 6px;
  }
  .item {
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
