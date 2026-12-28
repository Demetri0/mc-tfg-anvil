/** The read side of navigation; writes remain with the existing callers until P5. */
import {
  cardState,
  pageOf,
  parseSelection,
  selKey,
  type CardState,
  type Page,
  type Selection,
} from '../data/select'
import type { Dataset } from '../data/schema'
import type { AppState } from './app-state.svelte'

export interface LoadedData {
  readonly dataset: Dataset | null
  readonly source: { readonly id: string } | null
}
export interface Nav {
  isSelected(sel: string): boolean
  readonly page: Page
  readonly selection: Selection | null
  readonly card: CardState
  readonly customDraft: { id: string; rules: string[] } | undefined
}

export function createNav(app: AppState, data: LoadedData): Nav {
  const page: Page = $derived(
    data.dataset ? pageOf(data.dataset, app.ui) : { kind: 'metal', metal: undefined },
  )
  const selection = $derived(parseSelection(app.ui))
  const card: CardState = $derived(data.dataset ? cardState(data.dataset, page, selection) : { kind: 'none' })
  const customDraft = $derived(app.ui.custom)
  return {
    isSelected(sel) {
      return selection !== null && selKey(selection) === sel
    },
    get page(): Page {
      return page
    },
    get selection() {
      return selection
    },
    get card(): CardState {
      return card
    },
    get customDraft() {
      return customDraft
    },
  }
}
