<script lang="ts">
  import { ruleMetByTail, type Rule } from '../core/rules'
  import type { StepId } from '../core/steps'
  import { ruleOrderLabel, ruleTypeLabel } from '../i18n/labels'
  import { m } from '../paraglide/messages.js'

  let { rules, tail }: { rules: Rule[]; tail: (StepId | undefined)[] | null } = $props()
</script>

<div class="rules">
  <h2>{m.card_rules()}</h2>
  {#each rules as r, i (i)}
    {@const ok = tail !== null && ruleMetByTail(r, tail)}
    <div class="rule" class:ok>
      <span>{ruleTypeLabel[r.type]()}</span>
      <span class="ord">{ruleOrderLabel[r.order]()}{ok ? ' ✓' : ''}</span>
    </div>
  {:else}
    <p class="note">{m.card_no_rules()}</p>
  {/each}
</div>

<style>
  .rules {
    display: grid;
    gap: 6px;
    align-content: start;
  }
  .rule {
    display: flex;
    gap: 10px;
    font-size: 14px;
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
