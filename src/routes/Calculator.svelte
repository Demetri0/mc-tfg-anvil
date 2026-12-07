<script lang="ts">
  import type { Stage } from '../lib/components/ChainStages.svelte'
  import CustomRecipe from '../lib/components/CustomRecipe.svelte'
  import ForgingCard from '../lib/components/ForgingCard.svelte'
  import MetalNav from '../lib/components/MetalNav.svelte'
  import RecipePicker from '../lib/components/RecipePicker.svelte'
  import SearchBox from '../lib/components/SearchBox.svelte'
  import { altName, nameIn, withAlt } from '../lib/data/schema'
  import {
    browseMetal,
    browsePlace,
    chainOf,
    producerOf,
    resolveSelection,
    selectionOf,
  } from '../lib/data/select'
  import { currentLocale } from '../lib/i18n/locale'
  import { m } from '../lib/paraglide/messages.js'
  import { useStores } from '../lib/state/stores.svelte'
  import { MediaQuery } from 'svelte/reactivity'

  const { appState, datasetState } = useStores()

  const locale = currentLocale()
  const narrow = new MediaQuery('max-width: 720px')
  let pickerOpen = $state(false)
  const dataset = $derived(datasetState.dataset!)

  const recipe = $derived(resolveSelection(dataset, appState.ui.selected, appState.ui.metal))
  /** Select a recipe; on a phone, fold the picker away and bring the card into view. */
  function choose(sel: string, custom?: { id: string; rules: string[] }) {
    appState.setUi(custom ? { selected: sel, custom } : { selected: sel })
    pickerOpen = false
    if (narrow.current) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  /** Open the recipe that makes the current input, browsing its metal like a search pick does. */
  function openRecipe(r: NonNullable<typeof recipe>) {
    appState.setUi(browsePlace(r))
    choose(selectionOf(r))
  }
  /** The chosen item when the browsed metal does not make it: its name and the metal's, for the note. */
  const missing = $derived.by(() => {
    const sel = appState.ui.selected ?? ''
    if (recipe || !sel.startsWith('family:')) return null
    const family = dataset.families.find((f) => f.key === sel.slice(7))
    const metal = dataset.metals.find((x) => x.key === browseMetal(dataset, appState.ui.metal))
    return family && metal ? { item: nameIn(family.name, locale), metal: nameIn(metal.name, locale) } : null
  })
  const custom = $derived(appState.ui.selected === 'custom' ? appState.ui.custom : undefined)

  /** the anvil stages before the open recipe, earliest first (none for a custom recipe) */
  const chain = $derived(recipe && !custom ? chainOf(dataset, recipe) : [])
  const stages = $derived(
    chain.map((r): Stage => ({
      recipeId: r.id,
      rules: r.rules,
      title: nameIn(r.output.name, locale) + (r.output.count > 1 ? ` ×${r.output.count}` : ''),
      input: nameIn(r.input.name, locale),
      icon: r.output.icon,
    })),
  )

  const card = $derived.by(() => {
    if (custom) return { recipeId: custom.id, rules: custom.rules, title: m.custom_title(), subtitle: '' }
    if (!recipe) return null
    const family = recipe.family ? dataset.families.find((f) => f.key === recipe.family) : undefined
    const metal = recipe.metal ? dataset.metals.find((x) => x.key === recipe.metal) : undefined
    const named = family ? family.name : recipe.output.name
    const name = nameIn(named, locale)
    const count = recipe.output.count > 1 ? ` ×${recipe.output.count}` : ''
    return {
      recipeId: recipe.id,
      rules: recipe.rules,
      title: name + count,
      titleAlt: altName(named, locale),
      subtitle: metal ? withAlt(metal.name, locale) : '',
      input: nameIn(recipe.input.name, locale),
      inputAlt: altName(recipe.input.name, locale),
      inputIcon: recipe.input.icon,
      onopeninput: (() => {
        const from = producerOf(dataset, recipe.input.item)
        return from && (() => openRecipe(from))
      })(),
      icon: recipe.output.icon,
      tier: recipe.tier,
      anvil: (() => {
        const a = dataset.anvils?.[String(recipe.tier)]
        return a && { name: withAlt(a.name, locale), icon: a.icon }
      })(),
    }
  })
</script>

<div class="calc" data-testid="calculator-screen">
  <SearchBox {dataset} {locale} onselect={choose} />

  <div class="layout">
    <aside class="side">
      <MetalNav {dataset} {locale} />
    </aside>
    <div class="content">
      {#if card && appState.seed}
        {#key `${appState.seed.value}|${card.recipeId}|${card.rules.join(',')}`}
          <ForgingCard
            {...card}
            seed={appState.seed.value}
            {stages}
            onopenstage={(i) => openRecipe(chain[i]!)}
          />
        {/key}
      {:else if missing}
        <div class="alert" role="status" data-testid="not-in-metal">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path
              d="M12 3 2 20h20L12 3Z"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path d="M12 10v4.5M12 17.2v.3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          </svg>
          <p>{m.card_not_in_metal(missing)}</p>
        </div>
      {:else}
        <p class="note">{m.card_pick()}</p>
      {/if}

      {#if narrow.current && card && !pickerOpen}
        <button class="btn change" type="button" onclick={() => (pickerOpen = true)}>
          {m.picker_change()}
        </button>
      {:else}
        <RecipePicker {dataset} {locale} onselect={choose} />
        <CustomRecipe initial={appState.ui.custom} onsubmit={(c) => choose('custom', c)} />
      {/if}
    </div>
  </div>

  <footer class="note">
    <p>{m.footer_formula()}</p>
    <p>{m.footer_limits()}</p>
    <p>{m.footer_credits()}</p>
  </footer>
</div>

<style>
  .calc {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .layout {
    display: grid;
    grid-template-columns: 250px minmax(0, 1fr);
    gap: 18px;
    align-items: start;
  }
  .side {
    position: sticky;
    top: var(--search-bar-h);
    max-height: calc(100dvh - var(--search-bar-h) - 12px);
    overflow: auto;
    overscroll-behavior: contain;
  }
  .content {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  @media (max-width: 900px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
    }
    .side {
      display: none;
    }
  }
  /* the chosen item is not made from this metal */
  .alert {
    /* stays under the search bar while the list below it scrolls */
    position: sticky;
    top: var(--search-bar-h);
    z-index: 5;
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 14px 16px;
    border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
    border-left-width: 4px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--accent) 10%, var(--panel));
    color: var(--fg);
  }
  .alert svg {
    flex: none;
    color: var(--accent);
  }
  .alert p {
    margin: 0;
    line-height: 1.45;
  }
  .change {
    width: 100%;
  }
  footer p {
    margin: 0 0 6px;
  }
</style>
