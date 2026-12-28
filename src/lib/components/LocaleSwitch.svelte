<script lang="ts">
  import { currentLocale, switchLocale } from '../i18n/locale'
  import { m } from '../paraglide/messages.js'
  import { LOCALES } from '../data/view/names'
  import type { Locale } from '../data/schema'
  import { useStores } from '../state/stores.svelte'

  const { appState } = useStores()

  // a new locale without a label is a type error
  const labels: Record<Locale, () => string> = { en: m.lang_en, ru: m.lang_ru }
  const options = LOCALES.map((value) => ({ value, label: labels[value] }))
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
