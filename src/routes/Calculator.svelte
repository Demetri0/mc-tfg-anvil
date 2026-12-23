<script lang="ts">
  import { buildHash } from '../lib/share'
  import { APP_VERSION, CHANGELOG_URL } from '../lib/version'
  import { chainTo } from '../lib/core/chain'
  import CustomRecipe from '../lib/components/CustomRecipe.svelte'
  import ChainCard from '../lib/components/ChainCard.svelte'
  import { chainView, type ChainView } from '../lib/data/chain-view'
  import MetalNav from '../lib/components/MetalNav.svelte'
  import RecipePicker from '../lib/components/RecipePicker.svelte'
  import SearchBox from '../lib/components/SearchBox.svelte'
  import { nameIn } from '../lib/data/schema'
  import {
    browseMetal,
    goalsOf,
    graphOf,
    producerOfGoal,
    resolveSelection,
    siblingsOf,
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

  const recipe = $derived(
    resolveSelection(dataset, appState.ui.selected, appState.ui.metal, appState.ui.group),
  )
  /** Select a recipe; on a phone, fold the picker away and bring the card into view. */
  function choose(sel: string, custom?: { id: string; rules: string[] }) {
    appState.setUi(custom ? { selected: sel, custom } : { selected: sel })
    pickerOpen = false
    if (narrow.current) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  /** Siblings make the same item: navigate once with the current output quantity. */
  function openRecipe(r: NonNullable<typeof recipe>, quantity = appState.chain.quantity) {
    location.hash = buildHash({
      recipeId: r.id,
      seed: appState.seed!.input,
      quantity: Math.max(1, Math.min(999, quantity)),
      fav: appState.ui.group === 'fav',
    })
    pickerOpen = false
    if (narrow.current) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  /** The chosen item when the browsed metal does not make it: its name and the metal's, for the note. */
  const missing = $derived.by(() => {
    const sel = appState.ui.selected ?? ''
    if (recipe) return null
    const metalName = (key: string | undefined) => dataset.metals.find((x) => x.key === key)?.name
    const browsed =
      appState.ui.group === 'other' ? undefined : metalName(browseMetal(dataset, appState.ui.metal))
    if (sel.startsWith('recipe:')) {
      // a recipe without a family, browsed away from its own page: say where it is made
      const goal = resolveSelection(dataset, sel, appState.ui.metal)
      if (!goal) return null
      const own = metalName(goal.metal)
      const item = nameIn(goal.output.name, locale)
      if (own) return m.card_made_from({ item, metal: nameIn(own, locale) })
      return browsed ? m.card_not_in_metal({ item, metal: nameIn(browsed, locale) }) : null
    }
    if (!sel.startsWith('family:')) return null
    const family = dataset.families.find((f) => f.key === sel.slice(7))
    return family && browsed
      ? m.card_not_in_metal({ item: nameIn(family.name, locale), metal: nameIn(browsed, locale) })
      : null
  })
  const custom = $derived(appState.ui.selected === 'custom' ? appState.ui.custom : undefined)

  const card = $derived.by(() => {
    if (custom)
      return {
        goalName: { en: m.custom_title() },
        view: {
          steps: [
            {
              kind: 'forge',
              id: custom.id,
              rules: custom.rules,
              name: { en: m.custom_title() },
              times: appState.chain.quantity,
              made: appState.chain.quantity,
              spare: 0,
              inputs: [],
              options: [],
              isGoal: true,
              plateHint: false,
            },
          ],
          materials: [],
          welds: 0,
          forgings: appState.chain.quantity,
          flux: 0,
        } as ChainView,
        siblings: [],
      }
    if (!recipe) return null
    return {
      // the item the chain makes, as in Favourites and the tab title (not the family's metal-less name)
      goalName: recipe.output.name,
      goalIcon: recipe.output.icon,
      metalName: dataset.metals.find((m) => m.key === recipe.metal)?.name,
      tier: recipe.tier,
      view: chainView(dataset, recipe, appState.chain),
      siblings: siblingsOf(dataset, recipe).map((g) => ({ id: g.id, name: g.output.name })),
    }
  })
  $effect(() => {
    const goal =
      card && appState.seed
        ? nameIn(custom ? card.goalName : recipe!.output.name, currentLocale())
        : undefined
    document.title = goal ? m.title_with_goal({ goal, app: m.app_title() }) : m.app_title()
    return () => {
      document.title = m.app_title()
    }
  })
  function via(id: string) {
    const selected = goalsOf(dataset).find((g) => g.id === id)
    if (!selected) return
    const keep = appState.chain.via.filter(
      (v) => goalsOf(dataset).find((g) => g.id === v)?.output.item !== selected.output.item,
    )
    const goal = recipe
    if (!goal) return
    const defaultStep = chainTo(graphOf(dataset), producerOfGoal(goal), {
      quantity: appState.chain.quantity,
      via: keep,
    }).steps.find((s) => s.producer.output === selected.output.item)
    appState.setChain({ via: defaultStep?.producer.id === id ? keep : [...keep, id] })
  }
</script>

<div class="calc" data-testid="calculator-screen">
  <SearchBox {dataset} {locale} onselect={choose} />

  <div class="layout">
    <aside class="side">
      <MetalNav {dataset} {locale} />
    </aside>
    <div class="content">
      {#if card && appState.seed}
        {#key `${appState.seed.value}|${recipe?.id ?? custom?.id}|${custom?.rules.join(',')}`}
          <ChainCard
            {...card}
            seed={appState.seed.value}
            quantity={appState.chain.quantity}
            progressKey={`${appState.chain.quantity}|${appState.chain.via.join(',')}`}
            onquantity={(quantity) => appState.setChain({ quantity })}
            onvia={via}
            onmaterial={(id, count) => {
              const g = goalsOf(dataset).find((g) => g.id === id)
              if (g) openRecipe(g, count)
            }}
            onsibling={(id) => {
              const g = goalsOf(dataset).find((g) => g.id === id)
              if (g) openRecipe(g)
            }}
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
          <p>{missing}</p>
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
    <p>
      {m.footer_version({ version: APP_VERSION })} ·
      <a href={CHANGELOG_URL} target="_blank" rel="noopener">{m.footer_changes()}</a>
    </p>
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
    /* keep the scrollbar off the items: a classic one gets its own gutter, an overlay one the padding */
    scrollbar-gutter: stable;
    padding-right: 8px;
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
