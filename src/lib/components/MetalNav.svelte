<script lang="ts">
  /**
   * Browse navigation: every metal with recipes, and "Other" for recipes without a metal. Picking one
   * shows its page. Desktop shows it as a left column, phones in a drawer (onpick closes it).
   */
  import { favouriteGoals, browseMetal, browseMetals } from '../data/select'
  import { altName, nameIn, type Dataset, type Locale, type Metal } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

  const { appState } = useStores()

  let { dataset, locale, onpick }: { dataset: Dataset; locale: Locale; onpick?: () => void } = $props()

  /** a real space before the English name: Svelte trims literal ones, and screen readers need it */
  const SP = ' '

  const metals = $derived(browseMetals(dataset))
  const isOther = $derived(appState.ui.group === 'other')
  const metal = $derived(browseMetal(dataset, appState.ui.metal))
  const otherCount = $derived(dataset.recipes.filter((r) => r.group === 'other' && !r.metal).length)

  /** keep the current metal in view inside a scrolling column or drawer */
  function revealWhen(node: HTMLElement, on: boolean) {
    const reveal = (v: boolean) => v && node.scrollIntoView?.({ block: 'nearest' })
    reveal(on)
    return { update: reveal }
  }

  function chooseMetal(x: Metal) {
    appState.setUi({ metal: x.key, group: 'tool' })
    onpick?.()
  }
  function chooseOther() {
    appState.setUi({ group: 'other' })
    onpick?.()
  }
</script>

<nav class="metal-nav" aria-label={m.nav_metals()}>
  <ul>
    <li class="favourites-item">
      <button
        class="metal favourites"
        type="button"
        aria-current={appState.ui.group === 'fav' ? 'true' : undefined}
        onclick={() => {
          appState.setUi({ group: 'fav', selected: undefined })
          onpick?.()
        }}
      >
        <span class="favourite-icon" aria-hidden="true">★</span>
        <span class="nm">{m.fav_title()}</span><span class="n">
          {favouriteGoals(dataset, appState.favourites).length}
        </span>
      </button>
    </li>
    {#each metals as x (x.key)}
      {@const current = appState.ui.group !== 'fav' && !isOther && metal === x.key}
      <li data-metal={x.key} use:revealWhen={current}>
        <button
          class="metal"
          type="button"
          aria-current={current ? 'true' : undefined}
          onclick={() => chooseMetal(x)}
        >
          <Icon index={x.icon} size={20} />
          <span class="nm">
            {nameIn(x.name, locale)}{#if altName(x.name, locale)}{SP}<span class="alt">
                ({altName(x.name, locale)})
              </span>{/if}
          </span>
          <span class="t">{m.tier_short({ tier: x.tier })}</span>
        </button>
      </li>
    {/each}
    <li class="other-item">
      <button class="metal" type="button" aria-current={isOther ? 'true' : undefined} onclick={chooseOther}>
        <span class="nm">{m.group_other()}</span><span class="n">{otherCount}</span>
      </button>
    </li>
  </ul>
</nav>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 2px;
  }
  .metal {
    width: 100%;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    text-align: left;
    font-size: 14px;
  }
  .metal[aria-current='true'] {
    background: var(--panel);
    border-color: var(--accent);
  }
  .metal.favourites {
    background: color-mix(in srgb, var(--accent) 11%, var(--panel));
  }
  .metal.favourites:hover {
    background: color-mix(in srgb, var(--accent) 17%, var(--panel));
  }
  .metal:hover {
    background: color-mix(in srgb, var(--fg) 6%, var(--panel));
  }
  .favourite-icon {
    flex: none;
    width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    color: var(--accent);
    font-size: 20px;
    line-height: 1;
  }
  .favourites-item {
    margin-bottom: 6px;
    border-bottom: 1px solid var(--line);
    padding-bottom: 6px;
  }
  .nm {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .alt {
    color: var(--muted);
    font-size: 0.86em;
  }
  .t,
  .n {
    flex: none;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
  }
  .other-item {
    margin-top: 6px;
    border-top: 1px solid var(--line);
    padding-top: 6px;
  }
</style>
