/** Metal navigation rows and counts, in the dataset's browse order. */
import { browseMetals, mainMetals, type Page } from '../select'
import { favouriteGoals, goalsOf } from '../goals'
import type { Dataset, Metal } from '../schema'

export interface MetalNavView {
  showSwitch: boolean
  metals: { metal: Metal; current: boolean }[]
  favourites: { count: number; current: boolean }
  other: { count: number; current: boolean }
}
export function metalNavView(
  d: Dataset,
  page: Page,
  mainOnly: boolean,
  favourites: readonly string[],
): MetalNavView {
  const showSwitch = mainMetals(d).length > 0
  return {
    showSwitch,
    metals: browseMetals(d)
      .filter((m) => !showSwitch || !mainOnly || m.main === true || m.key === page.metal)
      .map((metal) => ({ metal, current: page.kind === 'metal' && page.metal === metal.key })),
    favourites: { count: favouriteGoals(d, favourites).length, current: page.kind === 'fav' },
    other: {
      count: goalsOf(d).filter((g) => g.group === 'other' && !g.metal).length,
      current: page.kind === 'other',
    },
  }
}
