/** The read side of navigation; writes remain with the existing callers until P5. */
import { cardState, pageOf, parseSelection, type CardState, type Page, type Selection } from '../data/select'
import type { Dataset } from '../data/schema'
import type { AppState } from './app-state.svelte'

export interface LoadedData {
  readonly dataset: Dataset | null
  readonly source: { readonly id: string } | null
}
export interface Nav {
  readonly page: Page
  readonly selection: Selection | null
  readonly card: CardState
  readonly customDraft: { id: string; rules: string[] } | undefined
}

export function createNav(app: AppState, data: LoadedData): Nav {
  return {
    get page(): Page {
      return data.dataset ? pageOf(data.dataset, app.ui) : { kind: 'metal', metal: undefined }
    },
    get selection() {
      return parseSelection(app.ui)
    },
    get card(): CardState {
      return data.dataset ? cardState(data.dataset, this.page, this.selection) : { kind: 'none' }
    },
    get customDraft() {
      return app.ui.custom
    },
  }
}
