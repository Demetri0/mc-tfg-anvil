<script lang="ts">
  /**
   * A forging's work bar, laid out like the game's anvil ruler: the red target arrow and the green work arrow, which
   * follows marks and corrections, so the player can match it against the game. The menu picks the look (view.rulerLook);
   * every look draws its arrows with data-testid "ruler-target" and "ruler-current".
   */
  import { WORK_LIMIT } from '../data/view/card'
  import { m } from '../paraglide/messages.js'
  import { useStores } from '../state/stores.svelte'
  import RulerSimple from './ruler/RulerSimple.svelte'
  import RulerStandard from './ruler/RulerStandard.svelte'

  let { current, target, complete }: { current: number; target: number; complete: boolean } = $props()
  const { view } = useStores()
  const Look = $derived({ standard: RulerStandard, simple: RulerSimple }[view.rulerLook])
</script>

<div
  class={{ complete }}
  role="meter"
  data-look={view.rulerLook}
  aria-label={m.chain_work({ current, target })}
  aria-valuemin="0"
  aria-valuemax={WORK_LIMIT}
  aria-valuenow={current}
  aria-valuetext={m.chain_work({ current, target })}
>
  <Look {current} {target} />
</div>
