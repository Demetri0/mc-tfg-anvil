<script lang="ts">
  /** Browse recipes: group tabs, metal chips and the grid. Emits "family:<key>" or "recipe:<id>". Search lives in SearchBox. */
  import { groupEntries } from '../data/entries'
  import { effectiveMetal, groupMetals } from '../data/select'
  import { GROUPS, altName, nameIn, withAlt, type Dataset, type Group, type Locale } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { appState } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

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
  const group = $derived<Group>(
    (GROUPS as readonly string[]).includes(appState.ui.group ?? '') ? (appState.ui.group as Group) : 'tool',
  )
  const metals = $derived(groupMetals(dataset, group))
  const metal = $derived(effectiveMetal(dataset, group, appState.ui.metal))
  const entries = $derived(groupEntries(dataset, locale, group, metal))
  /** entries grouped by the material's shown name (a tag and an item may both read "Copper Ingot"),
   * groups in order of first appearance */
  const byInput = $derived.by(() => {
    const groups: { key: string; label: string; items: typeof entries }[] = []
    for (const e of entries) {
      const label = withAlt(e.recipe.input.name, locale)
      let g = groups.find((x) => x.key === label)
      if (!g) groups.push((g = { key: label, label, items: [] }))
      g.items.push(e)
    }
    return groups
  })
</script>

<section class="picker">
  <div class="tabs" role="tablist">
    {#each GROUPS as g (g)}
      <button
        class="tab"
        role="tab"
        type="button"
        aria-selected={group === g}
        onclick={() => appState.setUi({ group: g })}
      >
        {groupLabel[g]()}<span class="n">{groupEntries(dataset, locale, g, metal).length}</span>
      </button>
    {/each}
  </div>

  {#if group !== 'other' && metals.length}
    <div class="metals" role="group" aria-label={m.metal_label()}>
      {#each metals as x (x.key)}
        <button
          class="metal"
          type="button"
          aria-pressed={metal === x.key}
          onclick={() => appState.setUi({ metal: x.key })}
        >
          <Icon index={x.icon} size={20} />
          <span>
            {nameIn(x.name, locale)}{#if altName(x.name, locale)}{SP}<span class="alt">
                ({altName(x.name, locale)})
              </span>{/if}
          </span>
          <span class="t">{m.tier_short({ tier: x.tier })}</span>
        </button>
      {/each}
    </div>
  {/if}

  {#each byInput as g (g.key)}
    <div class="input-group" role="group" aria-label={m.picker_from_group({ input: g.label })}>
      <h3 class="input-head">{m.picker_from_group({ input: g.label })}</h3>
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
                {e.title}{e.recipe.output.count > 1 ? ` ×${e.recipe.output.count}` : ''}{#if e.alt}
                  {SP}<span class="alt">({e.alt})</span>{/if}
              </span>
            </span>
          </button>
        {/each}
      </div>
    </div>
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
  .tabs,
  .metals {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .tab {
    min-height: var(--tap);
    border: 1px solid var(--line);
    background: transparent;
    border-radius: 999px;
    padding: 5px 14px;
    cursor: pointer;
  }
  .tab[aria-selected='true'] {
    background: var(--fg);
    color: var(--bg);
    border-color: var(--fg);
  }
  .tab .n {
    margin-left: 6px;
    font-family: var(--mono);
    font-size: 12px;
    opacity: 0.65;
  }
  .metal {
    min-height: var(--tap);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px 4px 8px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--panel);
    cursor: pointer;
    font-size: 13px;
  }
  .metal[aria-pressed='true'],
  .item[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .metal .t {
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
  }
  .input-group {
    display: grid;
    gap: 6px;
  }
  .input-head {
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
  .alt {
    color: var(--muted);
    font-size: 0.86em;
  }
  .empty {
    grid-column: 1 / -1;
  }
</style>
