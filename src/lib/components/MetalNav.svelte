<script lang="ts">
  /**
   * Browse navigation: every metal with recipes, and "Other" for recipes without a metal. Picking one
   * shows its page. Desktop shows it as a left column, phones in a drawer (onpick closes it).
   * "Main" lists only the pack's main progression metals (and the open one); "All" lists every metal.
   */
  import { favouriteGoals, browseMetal, browseMetals, mainMetals } from '../data/select'
  import { getMetalsMain, setMetalsMain } from '../metals-main'
  import { altName, nameIn, type Dataset, type Locale, type Metal } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

  const { appState } = useStores()

  let { dataset, locale, onpick }: { dataset: Dataset; locale: Locale; onpick?: () => void } = $props()

  /** a real space before the English name: Svelte trims literal ones, and screen readers need it */
  const SP = ' '

  let mainOnly = $state(getMetalsMain())
  const hasMain = $derived(mainMetals(dataset).length > 0)
  const isOther = $derived(appState.ui.group === 'other')
  const metal = $derived(browseMetal(dataset, appState.ui.metal))
  /** in Main mode the open metal stays listed even when it is not a main one, in its dataset place */
  const metals = $derived(
    browseMetals(dataset).filter((x) => !hasMain || !mainOnly || x.main === true || x.key === metal),
  )

  function showMain(main: boolean) {
    mainOnly = main
    setMetalsMain(main)
  }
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
  {#if hasMain}
    <div class="shown" role="group" aria-label={m.metals_shown()}>
      <button type="button" aria-pressed={mainOnly} onclick={() => showMain(true)}>{m.metals_main()}</button>
      <button type="button" aria-pressed={!mainOnly} onclick={() => showMain(false)}>{m.metals_all()}</button>
    </div>
  {/if}
  <ul>
    <li class="favourites-item">
      <button
        class="metal"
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
  .shown {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
    margin-bottom: 6px;
    padding: 3px;
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .shown button {
    min-height: var(--tap);
    min-width: 0;
    padding: 4px 8px;
    border: 1px solid transparent;
    border-radius: 7px;
    background-color: transparent;
    cursor: pointer;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .shown button[aria-pressed='true'] {
    background-color: var(--panel);
    border-color: var(--accent);
  }
  .shown button:hover {
    background-image: linear-gradient(var(--veil), var(--veil));
  }
  .shown button:hover:not([aria-pressed='true']) {
    border-color: var(--hover-edge);
  }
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
    background-color: transparent;
    cursor: pointer;
    text-align: left;
    font-size: 14px;
  }
  .metal[aria-current='true'] {
    background-color: var(--panel);
    border-color: var(--accent);
  }
  .metal:hover {
    background-image: linear-gradient(var(--veil), var(--veil));
  }
  .metal:hover:not([aria-current='true']) {
    border-color: var(--hover-edge);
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
