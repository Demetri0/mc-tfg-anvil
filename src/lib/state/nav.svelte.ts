/** The place and its goal's options, changed together through navigation intents. */
import {
  cardState,
  pageOf,
  parseSelection,
  selKey,
  goalKey,
  goalOfAddress,
  homePage,
  placePatch,
  selectionOf,
  type CardState,
  type Page,
  type PageRequest,
  type Selection,
} from '../data/select'
import { goalById } from '../data/goals'
import { allowedVia, cardView, chooseVia, type CardView } from '../data/chain-view'
import { clampQuantity } from '../core/chain'
import type { Dataset, Goal } from '../data/schema'
import type { AppState } from './app-state.svelte'

export interface LoadedData {
  readonly dataset: Dataset | null
  readonly source: { readonly id: string } | null
}
export interface NavTarget {
  /** Concrete goal of a family pick, including on Favourites. */
  goal?: Goal
  page: PageRequest | 'home' | 'keep'
  selection: Selection | null | 'keep'
  quantity?: number
  via?: readonly string[]
}
export interface Nav {
  isSelected(sel: string): boolean
  /** The loaded goal index, also used to check a custom form's id until P8. */
  goalById(id: string): Goal | null
  readonly page: Page
  readonly selection: Selection | null
  readonly addressGoal: Goal | null
  readonly card: CardState
  readonly cardKey: string
  readonly options: { quantity: number; via: readonly string[] }
  readonly view: CardView | null
  readonly customDraft: { id: string; rules: string[] } | undefined
  readonly unavailable: string | null
  commit(target: NavTarget): void
  openGoal(goal: Goal, opts?: { at?: PageRequest; quantity?: number; via?: readonly string[] }): void
  openGoalById(id: string, opts?: { at?: PageRequest; quantity?: number }): boolean
  openPage(page: PageRequest): void
  openCustom(custom: { id: string; rules: string[] }): void
  setQuantity(n: number): void
  chooseVia(producerId: string): void
  showUnavailable(recipeId: string): void
}

export function createNav(
  app: AppState,
  data: LoadedData,
  recent: { addRecent(id: string): void } = { addRecent() {} },
): Nav {
  let chain = $state<{ key: string | null; quantity: number; via: readonly string[] }>({
    key: null,
    quantity: 1,
    via: [],
  })
  let unavailable = $state<string | null>(null)
  const page: Page = $derived(
    data.dataset ? pageOf(data.dataset, app.ui) : { kind: 'metal', metal: undefined },
  )
  const selection = $derived(parseSelection(app.ui))
  const card: CardState = $derived(data.dataset ? cardState(data.dataset, page, selection) : { kind: 'none' })
  const options = $derived(
    chain.key === goalKey(card) ? { quantity: chain.quantity, via: chain.via } : { quantity: 1, via: [] },
  )
  const view = $derived(
    data.dataset && (card.kind === 'goal' || card.kind === 'custom')
      ? cardView(data.dataset, card, { ...options, via: [...options.via] })
      : null,
  )
  const customDraft = $derived(app.ui.custom)
  const nav: Nav = {
    isSelected(sel) {
      return selection !== null && selKey(selection) === sel
    },
    goalById(id) {
      return data.dataset ? (goalById(data.dataset).get(id) ?? null) : null
    },
    get page() {
      return page
    },
    get selection() {
      return selection
    },
    get card() {
      return card
    },
    get addressGoal() {
      return data.dataset ? goalOfAddress(data.dataset, page, selection) : null
    },
    get cardKey() {
      return `${data.source?.id}|${app.seed?.value}|${goalKey(card) ?? ''}`
    },
    get options() {
      return options
    },
    get view() {
      return view
    },
    get customDraft() {
      return customDraft
    },
    get unavailable() {
      return unavailable
    },
    showUnavailable(id) {
      unavailable = id
    },
    commit(target) {
      const d = data.dataset
      if (!d) return
      const nextSelection = target.selection === 'keep' ? selection : target.selection
      // Resolve the requested selection before encoding: only a selection pick supplies its goal's metal.
      const requestedPage =
        target.page !== 'keep' && target.page !== 'home'
          ? pageOf(d, { ...app.ui, ...placePatch(target.page, 'keep') })
          : page
      const goal =
        target.goal ?? (target.selection !== 'keep' ? goalOfAddress(d, requestedPage, nextSelection) : null)
      const nextPage = target.page === 'home' ? (goal ? homePage(goal) : 'keep') : target.page
      const patch = placePatch(nextPage, target.selection, goal ?? undefined)
      const stored = { ...app.ui, ...patch }
      const nextCard = cardState(d, pageOf(d, stored), parseSelection(stored))
      const key = goalKey(nextCard)
      const previous = chain.key === key ? chain : { quantity: 1, via: [] }
      const quantity = clampQuantity(target.quantity ?? previous.quantity)
      const requested = { quantity, via: [...(target.via ?? previous.via)] }
      const addressGoal = goalOfAddress(d, pageOf(d, stored), parseSelection(stored))
      chain = { key, quantity, via: addressGoal ? allowedVia(d, addressGoal, requested) : [] }
      unavailable = null
      app.setUi(patch)
      if (nextCard.kind === 'goal') recent.addRecent(nextCard.goal.id)
    },
    openGoal(goal, opts = {}) {
      nav.commit({
        goal,
        page: opts.at ?? homePage(goal),
        selection: selectionOf(goal),
        quantity: opts.quantity,
        via: opts.via,
      })
    },
    openGoalById(id, opts) {
      const goal = nav.goalById(id)
      if (!goal) return false
      nav.openGoal(goal, opts)
      return true
    },
    openPage(page) {
      nav.commit({ page, selection: page.kind === 'fav' ? null : 'keep' })
    },
    openCustom(custom) {
      nav.commit({ page: 'keep', selection: { kind: 'custom', ...custom } })
    },
    setQuantity(quantity) {
      nav.commit({ page: 'keep', selection: 'keep', quantity })
    },
    chooseVia(id) {
      if (data.dataset && card.kind === 'goal')
        nav.commit({
          page: 'keep',
          selection: 'keep',
          via: chooseVia(data.dataset, card.goal, { ...options, via: [...options.via] }, id),
        })
    },
  }
  return nav
}
