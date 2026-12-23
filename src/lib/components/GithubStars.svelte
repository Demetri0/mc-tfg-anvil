<script lang="ts">
  /**
   * The standard GitHub "Star" button with its count (github-buttons, as on buttons.github.io), linking to this
   * project. It follows the page theme: the user's choice (html[data-theme]) or, without one, the system's.
   */
  import { onMount } from 'svelte'
  import { render } from 'github-buttons'
  import { REPO_URL } from '../github'
  import { m } from '../paraglide/messages.js'

  let box = $state<HTMLElement>()

  const scheme = () => {
    const t = document.documentElement.dataset.theme
    return t === 'light' || t === 'dark' ? t : 'no-preference: light; light: light; dark: dark;'
  }

  function draw() {
    const target = box
    if (!target) return
    render(
      {
        href: REPO_URL,
        'aria-label': m.github_star_label(),
        'data-size': 'large',
        'data-show-count': true,
        'data-color-scheme': scheme(),
        'data-text': m.github_star(),
      },
      (el) => target.replaceChildren(el),
    )
  }

  onMount(() => {
    draw()
    // the theme switch in the menu changes html[data-theme]: redraw in the new colours
    const watch = new MutationObserver(draw)
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  })
</script>

<!-- a fallback link until the button is drawn, and when scripts that draw it are blocked -->
<span class="gh" bind:this={box} data-testid="github-stars">
  <a href={REPO_URL} target="_blank" rel="noopener">{m.github_star_label()}</a>
</span>

<style>
  /* the button as github-buttons draws it, at its own size (owner's decision: no 44 px stretch) */
  .gh {
    display: inline-flex;
    align-items: center;
    line-height: 0;
  }
  .gh a {
    line-height: normal;
    font-size: 13px;
    color: var(--muted);
  }
</style>
