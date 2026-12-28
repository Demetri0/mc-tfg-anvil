<script lang="ts">
  import type { ForgingPlan } from '../data/view/card'
  import { ruleOrderLabel, ruleTypeLabel } from '../i18n/labels'
  import { m } from '../paraglide/messages.js'

  let { rules }: { rules: ForgingPlan['rules'] } = $props()
</script>

<div class="rules">
  <h2>{m.card_rules()}</h2>
  {#each rules as r, i (i)}
    <div class={['rule', { ok: r.met }]}>
      <span>{ruleTypeLabel[r.type]()}</span>
      <span class="ord">{ruleOrderLabel[r.order]()}{r.met ? ' ✓' : ''}</span>
    </div>
  {:else}
    <p class="note">{m.card_no_rules()}</p>
  {/each}
</div>

<style>
  .rules {
    display: grid;
    gap: 2px;
    align-content: start;
  }
  .rule {
    display: flex;
    align-items: baseline;
    gap: 10px;
    font-size: 14px;
    padding: 4px 0;
    /* a thin underline ties each rule to its order across the wide gap */
    border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
  }
  .ord {
    margin-left: auto;
    font-size: 13px;
    color: var(--muted);
    text-align: right;
  }
  .ok .ord {
    color: var(--pos);
  }
</style>
