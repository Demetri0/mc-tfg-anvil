<script lang="ts">
  import { onMount } from 'svelte'
  import type { Correction, FixPanelView } from '../data/view/recovery'
  import { stepLabel } from '../i18n/labels'
  import { m } from '../paraglide/messages.js'
  import Icon from './Icon.svelte'

  let {
    view,
    choice = null,
    oncorrect,
    onpress,
    onmark,
    onopenwork,
    onclose,
  }: {
    view: FixPanelView
    choice?: Correction | null
    oncorrect: (correction: Correction) => void
    onpress: (press: number) => void
    onopenwork: () => void
    onmark: () => void
    onclose: () => void
  } = $props()
  const headingId = $props.id()
  let heading: HTMLHeadingElement
  onMount(() => heading.focus({ preventScroll: true }))
  const sg = (value: number) => (value > 0 ? '+' : '−') + Math.abs(value)
  const hit = $derived(
    `${stepLabel[view.group.step]()} ${sg(view.group.value)}${view.group.n > 1 ? ` ×${view.group.n}` : ''}`,
  )
  const caption = (key: FixPanelView['keys'][number][number]) =>
    key.caption === 'plan'
      ? m.fix_key_plan()
      : key.caption === 'breaks'
        ? m.fix_key_breaks()
        : key.caption === 'refused'
          ? m.fix_key_refused()
          : ''
</script>

<div
  class="panel"
  role="region"
  aria-labelledby={headingId}
  {@attach (element) => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onclose()
      }
    }
    element.addEventListener('keydown', keydown)
    return () => element.removeEventListener('keydown', keydown)
  }}
>
  <h3 id={headingId} tabindex="-1" bind:this={heading}>{m.fix_title({ hit })}</h3>
  <p class="before">{m.fix_before()}</p>
  <div class="quick">
    <button
      type="button"
      class={['option', { selected: choice?.kind === 'more', danger: view.more.breaks }]}
      aria-pressed={choice?.kind === 'more'}
      onclick={() => oncorrect({ kind: 'more' })}
    >
      {view.group.n > 1 ? m.fix_more() : m.fix_twice()}
      <small>
        {view.more.breaks
          ? m.fix_breaks_note({ hit: sg(view.group.value), count: view.more.n })
          : `${sg(view.group.value)} ×${view.more.n}`}
      </small>
    </button>
    {#if view.less}<button
        type="button"
        class={['option', { selected: choice?.kind === 'less' }]}
        aria-pressed={choice?.kind === 'less'}
        onclick={() => oncorrect({ kind: 'less' })}
      >
        {m.fix_less()}<small>{sg(view.group.value)} ×{view.less.n}</small>
      </button>{:else}<button type="button" class="option" onclick={onopenwork}>
        {m.fix_unknown()}<small>{m.fix_unknown_note()}</small>
      </button>{/if}
  </div>
  {#if view.group.n > 1}
    <div class="press">
      <span>{m.fix_press()}</span>
      <div class="selector" role="group" aria-label={m.fix_press()}>
        {#each { length: view.group.n } as _, i (i)}<button
            type="button"
            aria-pressed={view.press === i + 1}
            onclick={() => onpress(i + 1)}
          >
            {i + 1}
          </button>{/each}
      </div>
    </div>
  {/if}
  <p class="instead">{m.fix_instead({ k: view.press, hit: sg(view.group.value) })}</p>
  <div class="pad" role="group" aria-label={m.fix_pad()}>
    {#each view.keys as row, r (r)}
      {#each row as key, i (key.step)}
        {#if i === 2}<span aria-hidden="true"></span>{/if}
        <button
          type="button"
          class={[
            'key',
            {
              neg: key.value < 0,
              breaks: key.caption === 'breaks',
              selected: choice?.kind === 'instead' && choice.step === key.step,
            },
          ]}
          disabled={key.caption === 'plan' || key.caption === 'refused'}
          aria-label="{stepLabel[key.step]()} {sg(key.value)}{caption(key) ? `, ${caption(key)}` : ''}"
          aria-pressed={choice?.kind === 'instead' && choice.step === key.step}
          onclick={() => oncorrect({ kind: 'instead', press: view.press, step: key.step })}
        >
          <Icon index={key.icon} size={24} /><b>{sg(key.value)}</b><small>{caption(key) || '\u00a0'}</small>
        </button>
      {/each}
    {/each}
  </div>
  <div class="footer">
    {#if view.group.n > 1}<button type="button" onclick={onopenwork}>{m.work_open()}</button>{/if}
    <button type="button" onclick={onmark}>{m.fix_mark()}</button>
    <button type="button" class="close" onclick={onclose}>{m.fix_close()}</button>
  </div>
</div>

<style>
  .panel {
    padding: 10px;
    border: 1px solid var(--accent);
    border-radius: 10px;
    background: var(--panel);
    min-width: 0;
  }
  h3 {
    font-size: 15px;
    margin: 0;
  }
  .before {
    font-size: 12px;
    color: var(--muted);
    margin: 2px 0 8px;
  }
  .quick {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  button {
    cursor: pointer;
    color: var(--fg);
  }
  .option,
  .footer button,
  .selector button {
    min-height: 44px;
    min-width: 44px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--sunk);
  }
  .option {
    padding: 4px 6px;
    font-size: 14px;
    line-height: 1.2;
    min-height: 48px;
  }
  small {
    display: block;
    color: var(--muted);
    font-size: 11px;
  }
  .danger small,
  .breaks small {
    color: var(--neg);
  }
  .selected,
  .selector button[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1.5px var(--accent);
  }
  .press {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
    color: var(--muted);
    font-size: 13px;
    margin-top: 10px;
  }
  .selector {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .selector button {
    font: 700 15px var(--mono);
  }
  .instead {
    font-size: 13px;
    color: var(--muted);
    margin: 8px 0 6px;
  }
  .pad {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr)) 6px repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  .key {
    min-height: 64px;
    min-width: 44px;
    border: 0;
    border-radius: 8px;
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 2px;
    background: var(--pos-bg);
    color: var(--pos);
    padding: 4px 0;
  }
  .key.neg {
    background: var(--neg-bg);
    color: var(--neg);
  }
  .key b {
    font: 700 18px/1 var(--mono);
  }
  .key small {
    font-size: 10px;
    line-height: 1.1;
  }
  .key.breaks {
    outline: 1.5px dashed var(--neg);
    outline-offset: -1.5px;
  }
  .key:disabled {
    cursor: default;
  }
  .footer {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 10px;
  }
  .footer button {
    flex: 1;
    padding: 4px 8px;
  }
  .footer .close {
    border-color: var(--accent);
  }
</style>
