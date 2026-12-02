<script lang="ts">
  import CustomRecipe from '../lib/components/CustomRecipe.svelte'
  import ForgingCard from '../lib/components/ForgingCard.svelte'
  import RecipePicker from '../lib/components/RecipePicker.svelte'
  import SearchBox from '../lib/components/SearchBox.svelte'
  import { altName, nameIn, withAlt } from '../lib/data/schema'
  import { resolveSelection } from '../lib/data/select'
  import { currentLocale } from '../lib/i18n/locale'
  import { m } from '../lib/paraglide/messages.js'
  import { buildHash } from '../lib/share'
  import { appState, datasetState } from '../lib/state/stores.svelte'
  import { MediaQuery } from 'svelte/reactivity'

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
  const custom = $derived(appState.ui.selected === 'custom' ? appState.ui.custom : undefined)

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
      icon: recipe.output.icon,
      tier: recipe.tier,
    }
  })

  // Keep the address shareable: the chosen recipe and the active seed (replace, so Back is not flooded).
  $effect(() => {
    const seed = appState.activeSeed?.input
    if (!card || !seed) return
    const hash = buildHash({ recipeId: card.recipeId, seed, rules: custom ? card.rules : undefined })
    if (location.hash !== hash) history.replaceState(history.state, '', hash)
  })
</script>

<div class="calc" data-testid="calculator-screen">
  <SearchBox {dataset} {locale} onselect={choose} />

  {#if card && appState.activeSeedValue !== null}
    {#key `${appState.activeSeedValue}|${card.recipeId}|${card.rules.join(',')}`}
      <ForgingCard {...card} seed={appState.activeSeedValue} />
    {/key}
  {:else}
    <p class="note">{m.card_pick()}</p>
  {/if}

  {#if narrow.current && card && !pickerOpen}
    <button class="btn change" type="button" onclick={() => (pickerOpen = true)}>{m.picker_change()}</button>
  {:else}
    <RecipePicker {dataset} {locale} onselect={choose} />
    <CustomRecipe initial={appState.ui.custom} onsubmit={(c) => choose('custom', c)} />
  {/if}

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
  .change {
    width: 100%;
  }
  footer p {
    margin: 0 0 6px;
  }
</style>
