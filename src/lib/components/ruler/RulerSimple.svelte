<script lang="ts">
  /** A plain ruler: the game's layout in clean lines and triangle arrows. */
  import { WORK_LIMIT } from '../../data/view/card'

  let { current, target }: { current: number; target: number } = $props()

  const at = (v: number) => `${(v / WORK_LIMIT) * 100}%`
  const labels = Array.from({ length: 8 }, (_, i) => i * 20)
  const ticks = Array.from({ length: WORK_LIMIT / 5 + 1 }, (_, i) => i * 5)
</script>

<div class="ruler">
  <div class="labels" aria-hidden="true">
    {#each labels as v (v)}<span style:left={at(v)}>{v}</span>{/each}
  </div>
  <div class="bar">
    <svg viewBox="0 0 {WORK_LIMIT} 10" preserveAspectRatio="none" aria-hidden="true">
      <rect width={WORK_LIMIT} height="10" />
      {#each ticks as v (v)}
        <line class={{ major: v % 10 === 0 }} x1={v} x2={v} y1="0" y2={v % 10 === 0 ? 10 : 6} />
      {/each}
    </svg>
    <span class="arrow target" data-testid="ruler-target" style:left={at(target)}></span>
    <span class="arrow current" data-testid="ruler-current" style:left={at(current)}></span>
  </div>
</div>

<style>
  .ruler {
    --arrow: 12px;
    padding: 0 calc(var(--arrow) / 2);
    margin: 4px 0 12px;
  }
  .labels {
    position: relative;
    height: 16px;
    font: 600 11px var(--mono);
    color: var(--muted);
  }
  .labels span {
    position: absolute;
    bottom: 2px;
    transform: translateX(-50%);
  }
  .bar {
    position: relative;
    height: 14px;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  rect {
    fill: #4a4d52;
  }
  line {
    stroke: #6e7278;
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }
  line.major {
    stroke: #26282c;
    stroke-width: 2px;
  }
  .arrow {
    position: absolute;
    width: var(--arrow);
    height: 10px;
    transform: translateX(-50%);
  }
  .target {
    top: -6px;
    background: #e5322d;
    clip-path: polygon(0 0, 100% 0, 50% 100%);
  }
  .current {
    bottom: -6px;
    background: #2fd14a;
    clip-path: polygon(50% 0, 100% 100%, 0 100%);
  }
</style>
