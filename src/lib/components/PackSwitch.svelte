<script lang="ts">
  /**
   * The pack version whose recipes the calculator shows. The newest bundled one is the default; an older one is
   * remembered. "(latest)" only when the pack's own GitHub releases confirm it; when the pack has a newer release
   * than any bundled data, a note says so. Unknown (offline, rate limit): no claim either way.
   */
  import { onMount } from 'svelte'
  import { compareVersions } from '../core/semver'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import { latestPackVersion } from '../github'

  const { datasetState } = useStores()
  // listSources() is newest first
  const newest = $derived(datasetState.sources[0])
  let upstream = $state<string | null>(null)
  onMount(() => {
    let live = true
    void latestPackVersion().then((v) => {
      if (live) upstream = v
    })
    return () => (live = false)
  })
  const isLatest = $derived(!!upstream && !!newest && compareVersions(newest.packVersion, upstream) >= 0)
  const newer = $derived(!!upstream && !!newest && compareVersions(upstream, newest.packVersion) > 0)

  async function choose(select: HTMLSelectElement) {
    await datasetState.selectSource(select.value)
    select.value = datasetState.source?.id ?? ''
  }
</script>

{#if datasetState.sources.length > 1 || newer}
  <div class="pack">
    <label class="field">
      <span class="cap">{m.pack_label()}</span>
      <select
        value={datasetState.source?.id}
        disabled={datasetState.status === 'loading' || datasetState.sources.length < 2}
        onchange={(e) => void choose(e.currentTarget)}
      >
        {#each datasetState.sources as s (s.id)}
          <option value={s.id}>
            {s.id === newest?.id && isLatest ? m.pack_latest({ version: s.packVersion }) : s.packVersion}
          </option>
        {/each}
      </select>
    </label>
    {#if datasetState.switching}
      <p class="note" role="status">{m.pack_switching({ version: datasetState.switchingVersion! })}</p>
    {:else if datasetState.switchError}
      <p class="note" role="status">
        {m.pack_switch_failed({ version: datasetState.switchError.packVersion })}
      </p>
    {/if}
    {#if newer}<p class="note" data-testid="pack-newer">
        {m.pack_upstream_newer({ version: upstream! })}
      </p>{/if}
  </div>
{/if}

<style>
  .pack,
  .field {
    display: grid;
    gap: 6px;
  }
  .cap {
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .note {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }
</style>
