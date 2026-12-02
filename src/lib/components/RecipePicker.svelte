<script lang="ts">
  /**
   * Group tabs, metal chips, fuzzy search and the recipe grid. Emits "family:<key>" or "recipe:<id>".
   * While the search box has text, the search covers every tab and every metal (a match is never hidden),
   * and metal names count as search words: "copper axe", "медь кирка".
   */
  import { rank } from '../core/search'
  import { effectiveMetal, groupMetals } from '../data/select'
  import { GROUPS, nameIn, type Dataset, type Group, type Locale, type Recipe } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { appState } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

  let { dataset, locale, onselect }: { dataset: Dataset; locale: Locale; onselect: (sel: string) => void } =
    $props()

  type Entry = {
    sel: string
    recipe: Recipe
    title: string
    fields: string[]
    metalName?: string
    group: Group
  }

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

  const metalsOf = (g: Group) => groupMetals(dataset, g)
  const metals = $derived(metalsOf(group))
  const metal = $derived(effectiveMetal(dataset, group, appState.ui.metal))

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
            group: 'other' as Group,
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
        group: g,
      })
    }
    return out
  }

  /** Every recipe in every tab and metal, family recipes carrying their metal's names as search words. */
  const allEntries = $derived.by((): Entry[] => {
    const metalByKey = new Map(dataset.metals.map((x, i) => [x.key, { metal: x, order: i }]))
    const out: Entry[] = []
    for (const g of GROUPS) {
      if (g === 'other') {
        out.push(...entriesFor('other', undefined))
        continue
      }
      for (const f of dataset.families.filter((x) => x.group === g)) {
        const name = familyName.get(f.key)!
        const members = dataset.recipes
          .filter((r) => r.family === f.key)
          .sort((a, b) => (metalByKey.get(a.metal!)?.order ?? 0) - (metalByKey.get(b.metal!)?.order ?? 0))
        for (const r of members) {
          const mt = r.metal ? metalByKey.get(r.metal)?.metal : undefined
          out.push({
            sel: `family:${f.key}`,
            recipe: r,
            title: nameIn(name, locale),
            metalName: mt && nameIn(mt.name, locale),
            fields: [
              name.en,
              name.ru ?? '',
              mt?.name.en ?? '',
              mt?.name.ru ?? '',
              r.output.name.en,
              r.output.name.ru ?? '',
            ],
            group: g,
          })
        }
      }
    }
    return out
  })

  const searching = $derived(query.trim().length > 0)
  /** Highlighted search result for keyboard choice; -1 = none. */
  let activeIndex = $state(-1)
  const results = $derived(searching ? rank(allEntries, query, (e) => e.fields) : [])

  function onkeydown(ev: KeyboardEvent) {
    if (ev.key === 'Escape') {
      query = ''
      activeIndex = -1
      return
    }
    if (!searching || !results.length) return
    const n = results.length
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault()
      const step = ev.key === 'ArrowDown' ? 1 : -1
      activeIndex = activeIndex < 0 ? (step > 0 ? 0 : n - 1) : (activeIndex + step + n) % n
      document.getElementById(`recipe-opt-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' })
    } else if (ev.key === 'Enter') {
      ev.preventDefault()
      pick(results[Math.max(activeIndex, 0)]!)
    }
  }

  function pick(e: Entry) {
    if (searching)
      appState.setUi(e.recipe.metal ? { group: e.group, metal: e.recipe.metal } : { group: e.group })
    onselect(e.sel)
  }

  const entries = $derived(searching ? results : entriesFor(group, metal))
</script>

<section class="picker">
  <label class="search">
    <span class="sr-only">{m.search_label()}</span>
    <input
      type="search"
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={searching && results.length > 0}
      aria-controls="recipe-results"
      aria-activedescendant={searching && activeIndex >= 0 ? `recipe-opt-${activeIndex}` : undefined}
      bind:value={query}
      oninput={() => (activeIndex = -1)}
      {onkeydown}
      placeholder={m.search_placeholder()}
      autocomplete="off"
      enterkeyhint="go"
    />
  </label>

  {#if searching}
    <p class="note found" role="status">{m.search_found({ count: results.length })}</p>
  {:else}
    <div class="tabs" role="tablist">
      {#each GROUPS as g (g)}
        {@const n = entriesFor(g, metal).length}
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
  {/if}

  <div class="grid" id="recipe-results" role={searching ? 'listbox' : undefined}>
    {#each entries as e, i (e.recipe.id)}
      <button
        class="item"
        class:active={searching && i === activeIndex}
        type="button"
        id={searching ? `recipe-opt-${i}` : undefined}
        role={searching ? 'option' : undefined}
        aria-selected={searching ? i === activeIndex : undefined}
        tabindex={searching ? -1 : undefined}
        data-testid="recipe-item"
        data-sel={e.sel}
        data-recipe={e.recipe.id}
        aria-pressed={searching
          ? undefined
          : appState.ui.selected === e.sel && (!e.recipe.metal || e.recipe.metal === metal)}
        onclick={() => pick(e)}
      >
        <Icon index={e.recipe.output.icon} />
        <span class="nm">
          {e.title}{e.recipe.output.count > 1 ? ` ×${e.recipe.output.count}` : ''}
          <small>
            {searching && e.metalName ? `${e.metalName} · ` : ''}{m.picker_from({
              input: nameIn(e.recipe.input.name, locale),
            })}
          </small>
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
  .item.active {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, var(--panel));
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
