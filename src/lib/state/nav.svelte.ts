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
export type NavTarget = {
  page: PageRequest | 'home' | 'keep'
  quantity?: number
  via?: readonly string[]
} & ({ goal: Goal; selection?: never } | { goal?: never; selection: Selection | null | 'keep' })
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

export function createNav(app: AppState, data: LoadedData, recent: { addRecent(id: string): void }): Nav {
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
  const addressGoal = $derived(data.dataset ? goalOfAddress(data.dataset, page, selection) : null)
  const addressKey = $derived(selection?.kind === 'custom' ? goalKey(selection) : (addressGoal?.id ?? null))
  const options = $derived(
    chain.key === addressKey ? { quantity: chain.quantity, via: chain.via } : { quantity: 1, via: [] },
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
      return addressGoal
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
      const requestedSelection = target.goal ? selectionOf(target.goal) : target.selection
      const nextSelection = requestedSelection === 'keep' ? selection : requestedSelection
      // Resolve the requested selection before encoding: only a selection pick supplies its goal's metal.
      const requestedPage =
        target.page !== 'keep' && target.page !== 'home'
          ? pageOf(d, { ...app.ui, ...placePatch(target.page, 'keep') })
          : page
      const goal =
        target.goal ?? (requestedSelection !== 'keep' ? goalOfAddress(d, requestedPage, nextSelection) : null)
      const nextPage = target.page === 'home' ? (goal ? homePage(goal) : 'keep') : target.page
      const patch = placePatch(nextPage, requestedSelection, goal ?? undefined)
      const stored = { ...app.ui, ...patch }
      const nextCard = cardState(d, pageOf(d, stored), parseSelection(stored))
      const nextAddressGoal = goalOfAddress(d, pageOf(d, stored), parseSelection(stored))
      const key = nextCard.kind === 'custom' ? goalKey(nextCard) : (nextAddressGoal?.id ?? null)
      const previous = chain.key === key ? chain : { quantity: 1, via: [] }
      const quantity = clampQuantity(target.quantity ?? previous.quantity)
      const requested = { quantity, via: [...(target.via ?? previous.via)] }
      chain = { key, quantity, via: nextAddressGoal ? allowedVia(d, nextAddressGoal, requested) : [] }
      unavailable = null
      if (
        target.page !== 'keep' ||
        requestedSelection !== 'keep' ||
        Object.keys(patch).some((field) => {
          const key = field as keyof typeof patch
          return JSON.stringify(patch[key]) !== JSON.stringify(app.ui[key])
        })
      )
        app.setUi(patch)
      if (nextCard.kind === 'goal') recent.addRecent(nextCard.goal.id)
    },
    openGoal(goal, opts = {}) {
      nav.commit({
        goal,
        page: opts.at ?? homePage(goal),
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
