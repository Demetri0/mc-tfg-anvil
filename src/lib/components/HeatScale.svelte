<script lang="ts">
  /** 0…150 work scale coloured like heated metal, with the goal mark and the current work. */
  import { WORK_LIMIT } from '../core/steps'

  let { goal, current }: { goal: number; current: number | null } = $props()
  const pct = (v: number) => `${((v / WORK_LIMIT) * 100).toFixed(2)}%`
</script>

<div class="scale" role="img" aria-label="{goal} / {WORK_LIMIT}">
  <div class="mk goal" style="left:{pct(goal)}"></div>
  {#if current !== null}
    <div class="mk cur" style="left:{pct(current)}"><span>{current}</span></div>
  {/if}
  <div class="ticks"><span>0</span><span>75</span><span>150</span></div>
</div>

<style>
  .scale {
    position: relative;
    height: 18px;
    border-radius: 4px;
    margin-bottom: 18px;
    background: linear-gradient(90deg, #3b0d0a, #8e1b10 18%, #d8401a 40%, #f28a24 62%, #f9cf55 82%, #fff4c8);
  }
  .mk {
    position: absolute;
    top: -5px;
    bottom: -5px;
    width: 0;
  }
  .mk::before {
    content: '';
    position: absolute;
    left: -2px;
    top: 0;
    bottom: 0;
    width: 4px;
    border-radius: 2px;
  }
  .goal::before {
    background: #2fae4c;
    box-shadow: 0 0 0 1px var(--panel);
  }
  .cur::before {
    background: var(--fg);
    box-shadow: 0 0 0 1px var(--panel);
  }
  .mk span {
    position: absolute;
    top: 100%;
    transform: translateX(-50%);
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
    padding-top: 2px;
  }
  .ticks {
    position: absolute;
    inset: auto 0 -16px;
    display: flex;
    justify-content: space-between;
    font-family: var(--mono);
    font-size: 10px;
    color: var(--muted);
    pointer-events: none;
  }
</style>
