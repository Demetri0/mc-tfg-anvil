<script lang="ts">
  /** One cell of the dataset's icon atlas, or a placeholder tile when the source has no icon for it. */
  import { useStores } from '../state/stores.svelte'

  const { datasetState } = useStores()

  let { index, size = 32 }: { index: number | undefined; size?: number } = $props()

  const style = $derived.by(() => {
    const icons = datasetState.dataset?.icons
    const url = icons && datasetState.source?.assetUrl?.(icons.atlas)
    if (index === undefined || !icons || !url) return null
    return [
      `background-image:url(${url})`,
      `background-size:${icons.cols * size}px ${icons.rows * size}px`,
      `background-position:-${(index % icons.cols) * size}px -${Math.floor(index / icons.cols) * size}px`,
    ].join(';')
  })
</script>

<span
  class={['ico', { none: !style }]}
  style="width:{size}px;height:{size}px;{style ?? ''}"
  aria-hidden="true"
></span>

<style>
  .ico {
    flex: none;
    display: inline-block;
    image-rendering: pixelated;
    background-repeat: no-repeat;
  }
  .none {
    background: var(--sunk);
    border-radius: 6px;
  }
</style>
