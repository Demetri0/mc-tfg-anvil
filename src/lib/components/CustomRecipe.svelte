<script lang="ts">
  /** A recipe that is not in the dataset: id + up to three rules, as shown in EMI and on the anvil. */
  import { RULE_CHOICES, slotsOf, checkCustom } from '../data/view/custom'
  import type { Dataset } from '../data/schema'
  import { ruleOrderLabel, ruleTypeLabel } from '../i18n/labels'
  import { m } from '../paraglide/messages.js'

  let {
    initial,
    onsubmit,
    dataset,
    onopen,
  }: {
    initial?: { id: string; rules: string[] }
    onsubmit: (c: { id: string; rules: string[] }) => void
    dataset: Dataset
    onopen?: (id: string) => void
  } = $props()

  const TYPES = RULE_CHOICES.types
  const ORDERS = RULE_CHOICES.orders

  // svelte-ignore state_referenced_locally
  let id = $state(initial?.id ?? '')
  // svelte-ignore state_referenced_locally
  let slots = $state(slotsOf(initial?.rules ?? []))
  let invalid = $state(false)
  let knownId = $state<string | undefined>()

  function submit(e: SubmitEvent) {
    e.preventDefault()
    knownId = undefined
    const checked = checkCustom(dataset, id, slots)
    invalid = checked.kind === 'invalid'
    if (checked.kind === 'known') knownId = checked.goalId
    if (checked.kind === 'ok') onsubmit(checked.custom)
  }
</script>

<details class="custom">
  <summary>{m.custom_title()}</summary>
  <form onsubmit={submit} novalidate>
    <p class="note">{m.custom_help()}</p>
    <label class="idl">
      <span>{m.custom_id_label()}</span>
      <input
        bind:value={id}
        oninput={() => (knownId = undefined)}
        placeholder="tfc:anvil/copper_pickaxe_head"
        spellcheck="false"
        autocomplete="off"
        aria-invalid={invalid}
      />
    </label>
    {#if invalid}<p class="err">{m.custom_id_invalid()}</p>{/if}
    {#if knownId}
      <p class="err">{m.custom_id_known()}</p>
      <button class="btn" type="button" onclick={() => knownId && onopen?.(knownId)}>
        {m.custom_open_known()}
      </button>
    {/if}
    {#each slots as slot, i (i)}
      <div class="row">
        <select bind:value={slot.type} aria-label={m.custom_rule_type({ n: i + 1 })}>
          <option value="">{m.rule_none()}</option>
          {#each TYPES as t (t)}<option value={t}>{ruleTypeLabel[t]()}</option>{/each}
        </select>
        <select bind:value={slot.order} aria-label={m.custom_rule_order({ n: i + 1 })}>
          {#each ORDERS as o (o)}<option value={o}>{ruleOrderLabel[o]()}</option>{/each}
        </select>
      </div>
    {/each}
    <button class="btn" type="submit">{m.custom_calc()}</button>
  </form>
</details>

<style>
  .custom {
    border-top: 1px solid var(--line);
    padding-top: 12px;
  }
  summary {
    cursor: pointer;
    font-family: var(--display);
    font-size: 15px;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    gap: 8px;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  /* flex drops the native marker: draw one, turned down when open */
  summary::before {
    content: '▸';
    color: var(--muted);
  }
  .custom[open] summary::before {
    transform: rotate(90deg);
  }
  form {
    display: grid;
    gap: 10px;
  }
  .idl {
    display: grid;
    gap: 4px;
  }
  .idl span {
    font-size: 12px;
    color: var(--muted);
  }
  .idl input {
    font-family: var(--mono);
    width: 100%;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 6px;
  }
  .err {
    color: var(--neg);
    margin: 0;
    font-size: 13px;
  }
</style>
