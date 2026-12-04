<script lang="ts">
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'

  const { datasetState } = useStores()
</script>

{#if datasetState.status === 'loading'}
  <p class="state" role="status">{m.data_loading()}</p>
{:else if datasetState.status === 'error'}
  <div class="state error" role="alert">
    <p>{m.data_error()}</p>
    <button class="btn" type="button" onclick={() => datasetState.reload()}>{m.retry()}</button>
  </div>
{/if}

<style>
  .state {
    color: var(--muted);
    padding: 24px 0;
    text-align: center;
  }
  .error {
    display: grid;
    gap: 10px;
    justify-items: center;
    color: var(--neg);
  }
</style>
