<script lang="ts">
  /**
   * Browse navigation: every metal, the chosen one opened into its groups (Tools / Armor / Parts) with
   * counts, and "Other" for recipes without a metal. Desktop shows it as a left column, phones in a drawer.
   */
  import { groupMetals } from '../data/select'
  import { GROUPS, altName, nameIn, type Dataset, type Group, type Locale, type Metal } from '../data/schema'
  import { m } from '../paraglide/messages.js'
  import { appState } from '../state/stores.svelte'
  import Icon from './Icon.svelte'

  let { dataset, locale, onpick }: { dataset: Dataset; locale: Locale; onpick?: () => void } = $props()

  /** a real space before the English name: Svelte trims literal ones, and screen readers need it */
  const SP = ' '
  const groupLabel: Record<Group, () => string> = {
    tool: m.group_tool,
    armor: m.group_armor,
    part: m.group_part,
    other: m.group_other,
  }

  const metals = $derived(
    dataset.metals.filter((x) => dataset.recipes.some((r) => r.family && r.metal === x.key)),
  )
  const group = $derived<Group>(
    (GROUPS as readonly string[]).includes(appState.ui.group ?? '') ? (appState.ui.group as Group) : 'tool',
  )
  const metal = $derived(metals.find((x) => x.key === appState.ui.metal)?.key ?? metals[0]?.key)
  const otherCount = $derived(dataset.recipes.filter((r) => r.group === 'other').length)

  /** families of a group that have a recipe in this metal */
  function count(metalKey: string, g: Group): number {
    const families = new Set(
      dataset.recipes.filter((r) => r.family && r.metal === metalKey && r.group === g).map((r) => r.family),
    )
    return families.size
  }
  const groupsOf = (x: Metal) =>
    GROUPS.filter(
      (g) => g !== 'other' && groupMetals(dataset, g).some((gm) => gm.key === x.key) && count(x.key, g) > 0,
    )

  /** keep the opened metal in view inside a scrolling column or drawer */
  function revealWhen(node: HTMLElement, on: boolean) {
    const reveal = (v: boolean) => v && node.scrollIntoView?.({ block: 'nearest' })
    reveal(on)
    return { update: reveal }
  }

  function chooseMetal(x: Metal) {
    const first = groupsOf(x)[0] ?? 'tool'
    appState.setUi({ metal: x.key, group: groupsOf(x).includes(group) ? group : first })
  }
  function chooseGroup(x: Metal, g: Group) {
    appState.setUi({ metal: x.key, group: g })
    onpick?.()
  }
  function chooseOther() {
    appState.setUi({ group: 'other' })
    onpick?.()
  }
</script>

<nav class="metal-nav" aria-label={m.nav_metals()}>
  <ul>
    {#each metals as x (x.key)}
      {@const open = group !== 'other' && metal === x.key}
      <li data-metal={x.key} use:revealWhen={open}>
        <button class="metal" class:open type="button" aria-expanded={open} onclick={() => chooseMetal(x)}>
          <Icon index={x.icon} size={20} />
          <span class="nm">
            {nameIn(x.name, locale)}{#if altName(x.name, locale)}{SP}<span class="alt">
                ({altName(x.name, locale)})
              </span>{/if}
          </span>
          <span class="t">{m.tier_short({ tier: x.tier })}</span>
        </button>
        {#if open}
          <ul class="sub">
            {#each groupsOf(x) as g (g)}
              <li>
                <button
                  type="button"
                  aria-current={group === g ? 'true' : undefined}
                  onclick={() => chooseGroup(x, g)}
                >
                  {groupLabel[g]()}<span class="n">{count(x.key, g)}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
    <li class="other-item">
      <button
        class="metal"
        type="button"
        aria-current={group === 'other' ? 'true' : undefined}
        onclick={chooseOther}
      >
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
  .metal:hover {
    background: var(--panel);
  }
  .metal.open,
  .metal[aria-current='true'] {
    background: var(--panel);
    border-color: var(--accent);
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
  .sub {
    margin: 2px 0 6px 30px;
  }
  .sub button {
    width: 100%;
    min-height: 40px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    cursor: pointer;
    font-size: 14px;
    text-align: left;
  }
  .sub button:hover {
    background: var(--panel);
  }
  .sub button[aria-current='true'] {
    background: var(--fg);
    color: var(--bg);
  }
  .sub button[aria-current='true'] .n {
    color: inherit;
    opacity: 0.7;
  }
  .other-item {
    margin-top: 6px;
    border-top: 1px solid var(--line);
    padding-top: 6px;
  }
</style>
