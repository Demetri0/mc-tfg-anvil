<script lang="ts">
  /**
   * A modal side drawer rendered at the end of <body>: backdrop, Escape and backdrop close, focus moves in,
   * Tab stays inside, everything else on the page is inert, focus returns to the opener on close.
   */
  import { onMount, tick, type Snippet } from 'svelte'
  import { m } from '../paraglide/messages.js'

  let {
    title,
    side = 'left',
    onclose,
    children,
  }: { title: string; side?: 'left' | 'right'; onclose: () => void; children: Snippet } = $props()

  let root: HTMLElement | undefined = $state()
  let sheet: HTMLElement | undefined = $state()

  const focusables = () =>
    [...(sheet?.querySelectorAll<HTMLElement>('button, input, select, a[href]') ?? [])].filter(
      (el) => !(el as HTMLButtonElement).disabled,
    )

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onclose()
      return
    }
    if (e.key !== 'Tab') return
    const els = focusables()
    if (!els.length) return
    const first = els[0]!
    const last = els[els.length - 1]!
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  onMount(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // move to <body> so nothing on the page can sit above it, and make the rest of the page inert
    document.body.append(root!)
    const others = [...document.body.children].filter((el) => el !== root && !el.hasAttribute('inert'))
    others.forEach((el) => el.setAttribute('inert', ''))
    focusables()[0]?.focus()
    return () => {
      others.forEach((el) => el.removeAttribute('inert'))
      void tick().then(() => opener?.isConnected && opener.focus())
    }
  })
</script>

<div class="drawer-root" bind:this={root}>
  <div class="backdrop" role="presentation" onclick={onclose}></div>
  <div
    class="sheet {side}"
    role="dialog"
    aria-modal="true"
    aria-label={title}
    tabindex="-1"
    bind:this={sheet}
    {onkeydown}
  >
    <div class="head">
      <h2>{title}</h2>
      <button class="btn" type="button" onclick={onclose}>{m.close()}</button>
    </div>
    {@render children()}
  </div>
</div>

<style>
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .head h2 {
    font-size: 18px;
    text-transform: none;
    letter-spacing: 0;
    color: var(--fg);
  }
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    background: rgb(0 0 0 / 0.45);
  }
  .sheet {
    position: fixed;
    z-index: 101;
    top: 0;
    bottom: 0;
    width: min(360px, 88vw);
    overflow: auto;
    overscroll-behavior: contain;
    background: var(--bg);
    padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
    box-shadow: 0 0 40px -16px rgb(0 0 0 / 0.6);
  }
  .left {
    left: 0;
    border-right: 1px solid var(--line);
    padding-left: max(12px, env(safe-area-inset-left));
  }
  .right {
    right: 0;
    border-left: 1px solid var(--line);
    padding-right: max(12px, env(safe-area-inset-right));
  }
  @media (prefers-reduced-motion: no-preference) {
    .left {
      animation: from-left 0.18s ease-out;
    }
    .right {
      animation: from-right 0.18s ease-out;
    }
  }
  @keyframes from-left {
    from {
      transform: translateX(-100%);
    }
  }
  @keyframes from-right {
    from {
      transform: translateX(100%);
    }
  }
</style>
