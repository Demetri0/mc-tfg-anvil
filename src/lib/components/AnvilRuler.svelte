<script lang="ts">
  /**
   * The anvil's work bar laid out like the game's: a panel in the site's greys, labels every 20, tick marks every 10 above
   * the bar, ticks every 10 and 5 inside it, the red target arrow above and the green work arrow below (it follows
   * the marked hits), so the player can match it against the game. Drawn as vectors, so it stays sharp at any width.
   */
  import { WORK_LIMIT } from '../core/steps'
  import { m } from '../paraglide/messages.js'

  let { current, target, complete }: { current: number; target: number; complete: boolean } = $props()

  // every value is a column one unit wide, as in the game: value v spans v - 0.5 … v + 0.5
  const SPAN = WORK_LIMIT + 1
  const at = (v: number) => `${((v + 0.5) / SPAN) * 100}%`
  const labels = Array.from({ length: 8 }, (_, i) => i * 20)
  const ticks = Array.from({ length: WORK_LIMIT / 5 + 1 }, (_, i) => i * 5)
  // the game's bar is striped unit by unit in two greys
  const stripes = Array.from({ length: WORK_LIMIT / 2 }, (_, i) => i * 2 + 1)
  // the game's arrow: a point with a notched base, outlined in black
  const ARROW = '6,1 11,6 11,11 8,11 6,9 4,11 1,11 1,6'
</script>

<div
  class="ruler"
  class:complete
  role="meter"
  aria-label={m.chain_work({ current, target })}
  aria-valuemin="0"
  aria-valuemax={WORK_LIMIT}
  aria-valuenow={current}
  aria-valuetext={m.chain_work({ current, target })}
>
  <div class="labels" aria-hidden="true">
    {#each labels as v (v)}<span style:left={at(v)}>{v}</span>{/each}
  </div>
  <div class="bar">
    <svg viewBox="-0.5 -4 {SPAN} 22" preserveAspectRatio="none" aria-hidden="true">
      {#each ticks.filter((v) => v % 10 === 0) as v (v)}<rect
          class="mark"
          x={v - 0.5}
          y="-4"
          width="1"
          height="4"
        />{/each}
      <rect class="body" x="-0.5" width={SPAN} height="16" />
      {#each stripes as v (v)}<rect class="stripe" x={v - 0.5} width="1" height="16" />{/each}
      {#each ticks as v (v)}
        <rect class={v % 10 === 0 ? 'major' : 'minor'} x={v - 0.5} width="1" height="16" />
      {/each}
      <rect class="edge" x="-0.5" y="16" width={SPAN} height="2" />
    </svg>
    {#each [['target', target], ['current', current]] as const as [kind, v] (kind)}
      <svg
        class="arrow {kind}"
        data-testid="ruler-{kind}"
        style:left={at(v)}
        viewBox="0 0 12 12"
        aria-hidden="true"
      >
        <polygon points={ARROW} />
      </svg>
    {/each}
  </div>
</div>

<style>
  /* the game's layout in the site's palette: one set of colours per theme */
  .ruler {
    --r-panel: #dde1e6;
    --r-text: var(--fg);
    --r-mark: #5d6573;
    --r-body: #8f97a3;
    --r-stripe: #a0a7b2;
    --r-major: #3b414b;
    --r-minor: #c9ced6;
    --r-edge: #ffffff;
    --arrow: 14px;
    padding: 2px calc(var(--arrow) / 2 + 4px) 9px;
    margin: 4px 0 12px;
    border-radius: 6px;
    background: var(--r-panel);
  }
  :global(:root[data-theme='dark']) .ruler {
    --r-panel: #2a2f37;
    --r-mark: #8b93a1;
    --r-body: #3b414b;
    --r-stripe: #49505b;
    --r-major: #15181c;
    --r-minor: #7b8492;
    --r-edge: #c9ced6;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme='light'])) .ruler {
      --r-panel: #2a2f37;
      --r-mark: #8b93a1;
      --r-body: #3b414b;
      --r-stripe: #49505b;
      --r-major: #15181c;
      --r-minor: #7b8492;
      --r-edge: #c9ced6;
    }
  }
  .labels {
    position: relative;
    height: 16px;
    font: 700 12px var(--mono);
    color: var(--r-text);
  }
  .labels span {
    position: absolute;
    bottom: 1px;
    transform: translateX(-50%);
  }
  .bar {
    position: relative;
    height: 30px;
  }
  .bar > svg:first-child {
    display: block;
    width: 100%;
    height: 100%;
  }
  .mark {
    fill: var(--r-mark);
  }
  .body {
    fill: var(--r-body);
  }
  .stripe {
    fill: var(--r-stripe);
  }
  .major {
    fill: var(--r-major);
  }
  .minor {
    fill: var(--r-minor);
  }
  .edge {
    fill: var(--r-edge);
  }
  .arrow {
    position: absolute;
    width: var(--arrow);
    height: var(--arrow);
    transform: translateX(-50%);
    overflow: visible;
  }
  .arrow polygon {
    stroke: #000;
    stroke-width: 1.5;
    stroke-linejoin: round;
  }
  .target {
    top: -4px;
    transform: translateX(-50%) rotate(180deg);
  }
  .target polygon {
    fill: #ff2a1f;
  }
  .current {
    bottom: -8px;
  }
  .current polygon {
    fill: #19e33a;
  }
</style>
