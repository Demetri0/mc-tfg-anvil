<script lang="ts">
  import CustomRecipe from '../lib/components/CustomRecipe.svelte'
  import ForgingCard from '../lib/components/ForgingCard.svelte'
  import RecipePicker from '../lib/components/RecipePicker.svelte'
  import { nameIn, type Recipe } from '../lib/data/schema'
  import { currentLocale } from '../lib/i18n/locale'
  import { m } from '../lib/paraglide/messages.js'
  import { appState, datasetState } from '../lib/state/stores.svelte'

  const locale = currentLocale()
  const dataset = $derived(datasetState.dataset!)

  /** The selected recipe: a family follows the active metal chip. */
  const recipe = $derived.by((): Recipe | null => {
    const sel = appState.ui.selected ?? ''
    if (sel.startsWith('recipe:')) return dataset.recipes.find((r) => r.id === sel.slice(7)) ?? null
    if (sel.startsWith('family:')) {
      const members = dataset.recipes.filter((r) => r.family === sel.slice(7))
      return members.find((r) => r.metal === appState.ui.metal) ?? members[0] ?? null
    }
    return null
  })
  const custom = $derived(appState.ui.selected === 'custom' ? appState.ui.custom : undefined)

  const card = $derived.by(() => {
    if (custom) return { recipeId: custom.id, rules: custom.rules, title: m.custom_title(), subtitle: '' }
    if (!recipe) return null
    const family = recipe.family ? dataset.families.find((f) => f.key === recipe.family) : undefined
    const metal = recipe.metal ? dataset.metals.find((x) => x.key === recipe.metal) : undefined
    const name = family ? nameIn(family.name, locale) : nameIn(recipe.output.name, locale)
    const count = recipe.output.count > 1 ? ` ×${recipe.output.count}` : ''
    return {
      recipeId: recipe.id,
      rules: recipe.rules,
      title: name + count,
      subtitle: [
        metal && nameIn(metal.name, locale),
        m.picker_from({ input: nameIn(recipe.input.name, locale) }),
      ]
        .filter(Boolean)
        .join(' · '),
      icon: recipe.output.icon,
      tier: recipe.tier,
    }
  })
</script>

<div class="calc" data-testid="calculator-screen">
  {#if card && appState.activeSeedValue !== null}
    {#key `${appState.activeSeedValue}|${card.recipeId}|${card.rules.join(',')}`}
      <ForgingCard {...card} seed={appState.activeSeedValue} />
    {/key}
  {:else}
    <p class="note">{m.card_pick()}</p>
  {/if}

  <RecipePicker {dataset} {locale} onselect={(sel) => appState.setUi({ selected: sel })} />

  <CustomRecipe
    initial={appState.ui.custom}
    onsubmit={(c) => appState.setUi({ selected: 'custom', custom: c })}
  />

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
  footer p {
    margin: 0 0 6px;
  }
</style>
