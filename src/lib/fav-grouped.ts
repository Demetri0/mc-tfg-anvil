/** Favourite page presentation preference, separate from the versioned app document. */
export const FAV_GROUPED_KEY = 'mc-tfg-anvil:fav-grouped'

export function getFavGrouped(): boolean {
  try {
    return localStorage.getItem(FAV_GROUPED_KEY) !== 'false'
  } catch {
    return true
  }
}

export function setFavGrouped(grouped: boolean): void {
  try {
    localStorage.setItem(FAV_GROUPED_KEY, String(grouped))
  } catch {
    // Storage blocked: keep the choice for the current picker.
  }
}
