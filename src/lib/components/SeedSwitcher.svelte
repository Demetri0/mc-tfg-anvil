<script lang="ts">
  import { m } from '../paraglide/messages.js'
  import { seedLabel } from '../state/seed-label'
  import { appState } from '../state/stores.svelte'

  let { onmanage }: { onmanage: () => void } = $props()
</script>

<div class="seeds">
  <label>
    <span class="sr-only">{m.seed_select()}</span>
    <select
      value={appState.activeSeed?.id ?? ''}
      onchange={(e) => appState.setActiveSeed(e.currentTarget.value)}
    >
      {#each appState.seeds as s (s.id)}
        <option value={s.id}>{seedLabel(s)}</option>
      {/each}
    </select>
  </label>
  <button class="btn" type="button" onclick={onmanage}>{m.nav_manage_seeds()}</button>
</div>

<style>
  .seeds {
    display: flex;
    gap: 6px;
    min-width: 0;
  }
  label {
    min-width: 0;
    flex: 1 1 auto;
  }
  select {
    max-width: 100%;
    width: 100%;
  }
</style>
