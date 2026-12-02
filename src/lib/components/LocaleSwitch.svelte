<script lang="ts">
  import { currentLocale, switchLocale } from '../i18n/locale'
  import { m } from '../paraglide/messages.js'
  import type { Locale } from '../data/schema'

  const options: { value: Locale; label: () => string }[] = [
    { value: 'en', label: m.lang_en },
    { value: 'ru', label: m.lang_ru },
  ]
</script>

<label class="locale">
  <span class="sr-only">{m.language()}</span>
  <select value={currentLocale()} onchange={(e) => switchLocale(e.currentTarget.value as Locale)}>
    {#each options as o (o.value)}
      <option value={o.value}>{o.label()}</option>
    {/each}
  </select>
</label>
