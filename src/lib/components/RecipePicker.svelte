<script lang="ts">
  /** Group tabs, metal chips, fuzzy search and the recipe grid. Emits "family:<key>" or "recipe:<id>". */
  import { rank } from '../core/search'
  import { GROUPS, nameIn, type Dataset, type Group, type Locale, type Recipe } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { appState } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

  let { dataset, locale, onselect }: { dataset: Dataset; locale: Locale; onselect: (sel: string) => void } =
    $props()

  type Entry = { sel: string; recipe: Recipe; title: string; fields: string[] }

  let query = $state('')
  const groupLabel: Record<Group, () => string> = {
    tool: m.group_tool,
    armor: m.group_armor,
    part: m.group_part,
    other: m.group_other,
  }
  const group = $derived<Group>(
    (GROUPS as readonly string[]).includes(appState.ui.group ?? '') ? (appState.ui.group as Group) : 'tool',
  )

  const familyName = $derived(new Map(dataset.families.map((f) => [f.key, f.name])))
  const familyGroup = $derived(new Map(dataset.families.map((f) => [f.key, f.group])))

  function metalsOf(g: Group) {
    const used = new Set(
      dataset.recipes.filter((r) => r.family && familyGroup.get(r.family) === g).map((r) => r.metal),
    )
    return dataset.metals.filter((x) => used.has(x.key))
  }
  const metals = $derived(metalsOf(group))
  const metal = $derived(metals.find((x) => x.key === appState.ui.metal)?.key ?? metals[0]?.key)

  function entriesFor(g: Group, metalKey: string | undefined): Entry[] {
    if (g === 'other')
      return dataset.recipes
        .filter((r) => r.group === 'other')
        .map((r) => {
          const title = nameIn(r.output.name, locale)
          return {
            sel: `recipe:${r.id}`,
            recipe: r,
            title,
            fields: [r.output.name.en, r.output.name.ru ?? '', r.id],
          }
        })
    const useMetal = metalsOf(g).some((x) => x.key === metalKey)
    const out: Entry[] = []
    for (const f of dataset.families) {
      if (f.group !== g || out.some((e) => e.sel === `family:${f.key}`)) continue
      const r =
        dataset.recipes.find((x) => x.family === f.key && (!useMetal || x.metal === metalKey)) ??
        (useMetal ? undefined : dataset.recipes.find((x) => x.family === f.key))
      if (!r) continue
      const name = familyName.get(f.key)!
      out.push({
        sel: `family:${f.key}`,
        recipe: r,
        title: nameIn(name, locale),
        fields: [name.en, name.ru ?? '', f.key],
      })
    }
    return out
  }

  const count = (g: Group) => rank(entriesFor(g, metal), query, (e) => e.fields).length
  const entries = $derived(rank(entriesFor(group, metal), query, (e) => e.fields))
</script>

<section class="picker">
  <label class="search">
    <span class="sr-only">{m.search_label()}</span>
    <input type="search" bind:value={query} placeholder={m.search_placeholder()} autocomplete="off" />
  </label>

  <div class="tabs" role="tablist">
    {#each GROUPS as g (g)}
      {@const n = count(g)}
      <button
        class="tab"
        class:zero={!n}
        role="tab"
        type="button"
        aria-selected={group === g}
        onclick={() => appState.setUi({ group: g })}
      >
        {groupLabel[g]()}<span class="n">{n}</span>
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
          <span>{nameIn(x.name, locale)}</span>
          <span class="t">T{x.tier}</span>
        </button>
      {/each}
    </div>
  {/if}

  <div class="grid">
    {#each entries as e (e.sel)}
      <button
        class="item"
        type="button"
        data-testid="recipe-item"
        data-sel={e.sel}
        aria-pressed={appState.ui.selected === e.sel}
        onclick={() => onselect(e.sel)}
      >
        <Icon index={e.recipe.output.icon} />
        <span class="nm">
          {e.title}{e.recipe.output.count > 1 ? ` ×${e.recipe.output.count}` : ''}
          <small>{m.picker_from({ input: nameIn(e.recipe.input.name, locale) })}</small>
        </span>
      </button>
    {:else}
      <p class="note empty">{m.picker_empty()}</p>
    {/each}
  </div>
</section>

<style>
  .picker {
    display: grid;
    gap: 12px;
    min-width: 0;
  }
  .search input {
    width: 100%;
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
  .tab.zero:not([aria-selected='true']) {
    opacity: 0.45;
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
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 170px), 1fr));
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
  .nm small {
    display: block;
    color: var(--muted);
    font-size: 12px;
  }
  .empty {
    grid-column: 1 / -1;
  }
</style>
