<script lang="ts">
  import { currentLocale, switchLocale } from '../i18n/locale'
  import { m } from '../paraglide/messages.js'
  import type { Locale } from '../data/schema'
  import { useStores } from '../state/stores.svelte'

  const { appState } = useStores()

  const options: { value: Locale; label: () => string }[] = [
    { value: 'en', label: m.lang_en },
    { value: 'ru', label: m.lang_ru },
  ]
</script>

<label class="locale">
  <span class="cap">{m.language()}</span>
  <!-- Switching reloads the page; without storage that would lose the in-memory seeds. -->
  <select
    disabled={!appState.persistent}
    value={currentLocale()}
    onchange={(e) => switchLocale(e.currentTarget.value as Locale)}
  >
    {#each options as o (o.value)}
      <option value={o.value}>{o.label()}</option>
    {/each}
  </select>
</label>

<style>
  .locale {
    display: grid;
    gap: 6px;
  }
  .cap {
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
</style>
