# Recovering from a wrong hit: "it went wrong here" and "lost count"

Design, 2026-12-29, against main `2f1022c` (0.10.7). Ideas 3 and 6 of
`docs/ideas/2026-12-25-anvil-mistake-recovery.md`. Interaction design: `.superpowers/recovery-ux.md` (revision 2);
the approved behaviour is the prototype `recovery-proto/index.html` (its in-page solver is a stand-in: the
app uses `solve` from `src/lib/core/solver.ts`). Layers and guards follow the `app-architecture` skill.

## 1. Intent and why

When the player presses a wrong button or one press too many, the tool currently offers no way out. The player
either guesses a fix or melts the piece. The game shows no numbers. Work, the target and the last three hits
live in the item, and nothing can reset the work.

The tool can already plan from the middle of forging (`solve(goal, rules, start, history, order)`, idea 1). What
is missing is a way for the player to tell the tool what really happened, at the moment it happened, with as few
taps as possible.

**The premise (owner, 2026-12-29):** no player marks every hit in our UI as well as pressing it in the game. The
piece cools and there is no time to switch between the game and the site. The player touches the site only once a
mistake has already happened. Only then has the player a reason to leave the plan, because they already have. So
nothing here relies on marks. Marks stay optional, and when present they only preset a default.

## 2. Goals and non-goals

Goals:

- **G1:** with no prior taps, the player points at the hit where it went wrong and says what happened: one press
  too many, one press too few, or another button at press *k* of a run. The rest of the plan is recomputed from the
  real work and the real last hits. This takes 2 taps for the common cases, 3 for another button inside a run.
- **G2:** "Lost count": the player copies the green arrow's position from the game into an editor on the bar, and
  the plan restarts from that value.
- **G3:** every correction applies at once. A status line says how much longer the new plan is. Undo steps back
  one correction. A second mistake is the same gesture on the new plan.
- **G4:** a press that destroys the piece is reported as such ("piece destroyed"), with Undo and Start over.
- **G5:** done chips get a readable look (no 0.38 opacity), off-plan hits are dashed, and the next chip is ringed.

Non-goals:

- Reading the game's three last-hit icons, candidate values, probe hits (ideas 7–9).
- Explaining "the arrows meet but it is not done" (idea 10). A flag is kept for it; the plan is already right.
- Keeping progress across quantity, variant (via) or hit order changes (R4 of the architecture draft: **rejected**).
- Progress in the address or in storage.
- A number next to the arrow on the card's bar, or the work under the hit groups (rejected 2026-12-25; still rejected).

## 3. Owner decisions (verbatim intent, 2026-12-29)

1. Premise, quoted from the owner: "ни один игрок в здравом уме не будет отмечать каждый свой удар помимо того что
   он сделал это в игре ещё и дублировать это в нашем ui … нужно решение позволяющее сразу выбирать исправление в
   момент когда ошибка уже совершена".
2. **A tap on a chip opens the correction panel for that hit** ("everything before this went as planned"). Marking
   moves into the panel as "✓ Сделал до сюда" and becomes optional. **This overturns the 2026-12-08 decision**
   ("compact chips are tappable and share marks", where a chip tap marked hits). AGENTS.md and the skill are
   updated to match (section 13).
3. The pad order is the TFG anvil's: `−3 −6 | +2 +7` over `−9 −15 | +13 +16` (owner: "Так и есть").
4. The number in the value editor ("57" beside −1/+1 while dragging) is **a trial**. The owner looks at it built
   and may revert it to the number-free variant: "можно рассмотреть идею, но если не понравится отменить или
   переделать".
5. No R4: the marks and corrections still reset on seed, goal, pack, custom rules, quantity, via and hit order,
   exactly as marks do today.
6. Nothing goes into the address or storage.
7. Approved prototype: "ну вроде ничё так, давай попробуем".

Calls made here (the owner may overturn them):

- The hint line and the next-chip ring show on every forging at rest.
- Off-plan hits stay visible as dashed done chips: they mirror the game's three icons.
- "Another button" in a run defaults to press 1, or to the next unmarked press when marks exist.
- ×N forgings get an explicit **Next piece**, never an automatic reset (section 9).

## 4. The model

Per forging step, the tool keeps **a stack of what it knows about the piece on the anvil**, plus an optional mark
count:

```
Piece    = { from, set, known[] }   from: 0 for a fresh piece, or the value the player set
                                    set:  from came from "Lost count"
                                    known: the hits the tool knows were made since `from`,
                                           oldest first, each { step, off }
Recovery = { stack: [FRESH, Piece, …], marks }
```

- **The row** is `known`, shown as done chips, followed by the remaining plan. The remaining plan is the base plan
  while the piece is fresh with nothing known. Otherwise it is
  `solve(target, rules, from + Σknown, knownSteps, order)`.
- **A correction** at chip *a* (a hit group of *n* equal hits starting at index *a* of the row) says that
  everything before *a* went as the row shows, and gives what was pressed instead. It pushes
  `known = row[0…a) + actual`. A tap on a done chip is the same thing: the correction truncates `known` there.
- Another option in the **same** open panel replaces the panel's own push, so it does not stack a second one.
- **Undo** pops one entry. The row is always derived from the top entry, so undo is exact.
- **Lost count** pushes `{ from: value, set: true, known: [] }`. The hits before it are unknown, so the plan meets
  the rules with its own last hits.
- **Marks** are a count of row hits the player says are done ("✓ Сделал до сюда" sets it to the end of that chip).
  Any push or pop clears them. A chip is done when its end is ≤ `max(marks, known.length)`.

## 5. UX states (as the prototype)

Every string comes from `m.*()`. Plural keys use Paraglide's plural forms, as the existing `count: plural` keys do.

| State | What shows | Keys |
| --- | --- | --- |
| **Rest** | the ruler, the chips (the first chip ringed), the hint, the **Lost count** button | `fix_hint`, `work_open` |
| **Fix panel** (a chip tapped) | inline region under the chips: title with the hit, the "before" line; two option buttons; for a run, the "at press" selector 1…N; the 2×4 pad in game order with captions; a footer with Lost count (runs), ✓ Done up to here, Close | `fix_panel`, `fix_title`, `fix_before`, `fix_more`/`fix_twice`, `fix_less`, `fix_unknown` + `fix_unknown_note` (single chip: instead of "too few"), `fix_press`, `fix_instead`, `fix_key_plan`, `fix_key_breaks`, `fix_key_refused`, `fix_breaks_note`, `fix_mark`, `fix_close` |
| **After a correction** | known hits as done chips, the off-plan hit dashed, the next chip ringed, the ruler's green arrow at the work now; a status line with Undo (and Start over / Next piece) | `fix_longer`, `fix_same`, `fix_shorter`, `fix_undo`, `fix_start_over`, `fix_next_piece`, `fix_undone`, `chip_done`, `chip_off` |
| **Finished by a correction** | the known chips only, no remaining chips | `fix_finished` |
| **Destroyed** | the known chips with the breaking chip red; an alert instead of the plan; Undo, Start over | `fix_broken_below` / `fix_broken_above`, `fix_undo`, `fix_start_over` |
| **Lost count editor** | a large copy of the ruler with the target fixed and the green arrow draggable (a transparent native `range` 0…150 over it); −1 / +1; the number between them (trial, decision 4); the rules note; Cancel, Plan from here | `work_title`, `work_help`, `work_value`, `work_valuetext`, `work_less`, `work_more`, `work_rules_note`, `work_cancel`, `work_apply` |
| **After Plan from here** | `⟲` before the chips (the hits before it are unknown), the new plan, a status line with Undo | `work_unknown_before`, `work_applied`, `work_meet` (set on the target, rules not met: the plan closes them), `fix_finished` (set on the target with nothing left: impossible with unknown history, kept for completeness) |

Chip names: `fix_chip_label` ("{hit}. Report a mistake here"), plus `chip_done` and `chip_off` suffixes.

Key texts (en / ru). The rest are as in recovery-ux.md §5:

| key | en | ru |
| --- | --- | --- |
| `fix_hint` | Off plan? Tap the hit where it went wrong. | Ошиблись? Нажмите удар, на котором пошло не так. |
| `fix_chip_label` | {hit}. Report a mistake here | {hit}. Сообщить об ошибке здесь |
| `fix_panel` | Fix the plan | Исправить план |
| `fix_title` | Went wrong here: {hit} | Ошибка здесь: {hit} |
| `fix_before` | Everything before it went as planned. Pick what really happened: the plan is recomputed at once. | Всё до этого удара — по плану. Выберите, что было на самом деле: план пересчитается сразу. |
| `fix_more` / `fix_twice` | One press too many / Pressed twice | Нажал лишний раз / Нажал дважды |
| `fix_less` | One press too few | На раз меньше |
| `fix_unknown` / `fix_unknown_note` | Don't know what I pressed / I'll set where the arrow is | Не знаю, что нажал / укажу, где стрелка |
| `fix_press` | At which press | На каком нажатии ошибка |
| `fix_instead` | At press {k} instead of {hit} I pressed: | На нажатии {k} вместо {hit} нажал: |
| `fix_key_plan` / `fix_key_breaks` / `fix_key_refused` | as planned / breaks / the game refuses | по плану / сломает / игра не даст |
| `fix_breaks_note` | {hit} ×{count}, breaks the piece | {hit} ×{count} — сломает |
| `fix_mark` | ✓ Done up to here | ✓ Сделал до сюда |
| `fix_close` | Done | Готово |
| `fix_longer` (plural) | New plan: {count} hit(s) more. | Новый план: на {count} удар(а/ов) больше. |
| `fix_same` | New plan: same length. | Новый план той же длины. |
| `fix_shorter` (plural) | New plan: {count} hit(s) fewer. | Новый план: на {count} удар(а/ов) меньше. |
| `fix_finished` | Done: on target, rules met. | Готово: цель достигнута, правила выполнены. |
| `fix_broken_below` / `_above` | The piece is broken: the work went below 0 / above 150. It can only be melted down. | Заготовка сломана: работа ушла ниже 0 / выше 150. Её остаётся только переплавить. |
| `fix_undo` / `fix_undone` | Undo / Correction undone. | Отменить / Исправление отменено. |
| `fix_start_over` / `fix_next_piece` | Start over / Next piece | Заново / Следующая заготовка |
| `chip_done` / `chip_off` | done / off plan | сделано / не по плану |
| `work_open` | Lost count | Сбился со счёта |
| `work_title` | Where is the green arrow in the game? | Где зелёная стрелка в игре? |
| `work_help` | Copy it: drag along the bar, fine-tune with the buttons. Red is the target. | Поставьте её так же, как в игре: перетащите по шкале, точнее — кнопками. Красная — цель. |
| `work_value` / `work_valuetext` | Work in the game / {value}, target {target} | Работа в игре / {value}, цель {target} |
| `work_less` / `work_more` | One less / One more | На один меньше / На один больше |
| `work_rules_note` | The last hits don't matter: the new plan meets the rules on its own. | Последние удары не нужны: новый план сам выполнит правила. |
| `work_cancel` / `work_apply` | Cancel / Plan from here | Отмена / План отсюда |
| `work_applied` (plural) | Plan from the point you set: {count} hits. | План от указанного места: {count} ударов. |
| `work_meet` | The arrows meet; these hits close the rules. | Стрелки совпали; эти удары выполнят правила. |
| `work_unknown_before` | The hits before this are unknown | Удары до этого места неизвестны |

Accessibility is as in recovery-ux.md §1 and §2:

- The panel is `role="region"` named by its heading; focus moves to the heading, and Escape or Close returns it to
  the chip.
- Pad keys are named with their captions.
- The "at press" selector is `aria-pressed` buttons.
- The status line is `aria-live="polite"`; the destroyed message is `role="alert"`.
- The range is named `work_value` with `aria-valuetext`.

## 6. Domain: core

### 6.1 `src/lib/core/steps.ts` (additions)

```ts
/** The anvil screen's buttons, row by row, as TFG lays them out (owner-confirmed 2026-12-29). */
export const PAD: readonly (readonly StepId[])[] = [
  ['hit_light', 'hit_medium', 'punch', 'bend'],
  ['hit_hard', 'draw', 'upset', 'shrink'],
]
/** What the game does with a button at work `w`: refuses a minus as the first hit of a fresh piece,
 *  destroys the piece when the work would leave 0…WORK_LIMIT. */
export type PressOutcome = 'ok' | 'refused' | 'breaks'
export function pressOutcome(w: number, fresh: boolean, step: StepId): PressOutcome
```

The solver's `FATAL` table is rebuilt on `pressOutcome` (`!== 'ok'`), so "what breaks" has one definition (N4).

### 6.2 `src/lib/core/recovery.ts` (new, pure)

```ts
import type { Rule } from './rules'
import type { HitOrder } from './solver'
import type { StepId } from './steps'

export interface KnownHit {
  readonly step: StepId
  /** pressed instead of the plan, or once more than it */
  readonly off: boolean
}
export interface Piece {
  /** work where the row starts: 0 for a fresh piece, else the value the player set */
  readonly from: number
  /** `from` came from "Lost count": the hits before it are unknown */
  readonly set: boolean
  /** hits known to be made since `from`, oldest first */
  readonly known: readonly KnownHit[]
}
export const FRESH: Piece // { from: 0, set: false, known: [] }, frozen

/** What really happened at a hit group of the row (n equal hits of `step` starting at row index `at`). */
export type Correction =
  | { readonly kind: 'more' } // the group pressed n + 1 times
  | { readonly kind: 'less' } // a run pressed n − 1 times (n > 1), then the player stopped
  | { readonly kind: 'instead'; readonly press: number; readonly step: StepId } // presses 1…press−1 as planned, then `step`

/** The piece after a correction: row[0…at) as known (keeping known hits' `off`), then what was pressed.
 *  Throws on an invalid correction (less on n = 1, press outside 1…n, instead with the planned step). */
export function correct(
  piece: Piece,
  row: readonly StepId[],
  at: number,
  n: number,
  c: Correction,
): Piece

/** A piece at a work value the player set; null unless an integer in 0…WORK_LIMIT. */
export function setWork(work: number): Piece | null

export const workOf: (piece: Piece) => number // from + Σ known; outside 0…WORK_LIMIT once destroyed

export interface Course {
  /** the row from `from`: the known hits, then the remaining plan; null when no plan meets the rules */
  readonly hits: readonly StepId[] | null
  readonly known: number
  readonly status: 'forging' | 'done' | 'destroyed' | 'no-plan'
  /** work equals the target but the rules are unmet: the remainder is a zero-sum series (idea 10) */
  readonly onTarget: boolean
}
/** The plan in force for a piece. A fresh piece with nothing known follows `base` without solving
 *  (`hits` is `base` itself); otherwise the rest is solve(target, rules, workOf(piece), known steps, order).
 *  A known hit that left 0…WORK_LIMIT ends the course as destroyed. */
export function courseOf(
  base: readonly StepId[] | null,
  piece: Piece,
  target: number,
  rules: readonly Rule[],
  order: HitOrder,
): Course
```

Notes:

- The history passed to `solve` is only the known hits after `from`. For a set piece it is empty, so the plan never
  relies on hits the tool does not know. The ideas doc measures the cost: longer in 0.4 % of cases, by 0.012 hits.
- `status: 'done'` when the work equals the target and the last three known hits meet the rules. `solve` already
  returns `[]` there. A set piece with nothing known cannot be done: its rules are unknown.
- The fresh-minus rule: a piece is fresh when `!set`, at work 0, with nothing known before the hit. `correct` refuses
  an `instead` the game would refuse, and the view disables that key.
- `solve` does not change. One `solve` takes ≈12 ms on a desktop (measured, pairs order, three rules), so a
  correction costs one solve, and the view memoises the course (7.2).

## 7. data/view

### 7.1 `src/lib/data/view/recovery.ts` (new view module; its exports join the G15 snapshot)

```ts
import type { Dataset } from '../schema'
import type { ForgingPlan } from './card'
import type { HitOrder } from '../../core/solver'
import type { Piece, Correction } from '../../core/recovery'
import type { StepId, PressOutcome } from '../../core/steps'
export type { Piece, Correction } from '../../core/recovery'

/** A forging's corrections and its optional marks; tab memory only (ChainCard). */
export interface Recovery {
  readonly stack: readonly [Piece, ...Piece[]]
  readonly marks: number
}
export const START: Recovery // { stack: [FRESH], marks: 0 }

export interface ChipGroup {
  readonly step: StepId
  readonly value: number
  readonly icon?: number
  readonly start: number // row index
  readonly n: number
  readonly known: boolean // groups never mix known and planned hits
  readonly off: boolean // groups never mix off-plan and planned hits
}
export interface ForgingRow {
  readonly target: number
  readonly from: number
  readonly set: boolean
  readonly hits: readonly StepId[] | null
  readonly groups: readonly ChipGroup[]
  readonly done: number // max(marks, known)
  readonly next: number | null // the start of the ringed group, null when done, destroyed or no plan
  readonly work: number // the green arrow: from + Σ hits[0…done), the out-of-range value when destroyed
  readonly status: 'forging' | 'done' | 'destroyed' | 'no-plan'
  readonly broken: 'below' | 'above' | null
  readonly onTarget: boolean
  /** the top correction against the entry below it; none on a fresh stack */
  readonly change:
    | { readonly kind: 'none' }
    | { readonly kind: 'fix'; readonly delta: number } // hits of the new row − hits of the previous row
    | { readonly kind: 'set'; readonly hits: number } // remaining hits after "Plan from here"
  readonly canUndo: boolean
}
export function forgingRow(
  d: Dataset,
  plan: ForgingPlan,
  step: { readonly id: string; readonly rules: readonly string[] },
  rec: Recovery,
  order: HitOrder,
): ForgingRow

export interface FixPanelView {
  readonly group: ChipGroup
  readonly press: number // 1…n
  readonly more: { readonly n: number; readonly breaks: boolean }
  readonly less: { readonly n: number } | null // runs only
  /** PAD order, row by row; the planned step is `plan` (disabled) */
  readonly keys: readonly (readonly {
    readonly step: StepId
    readonly value: number
    readonly icon?: number
    readonly caption: 'plan' | PressOutcome // 'ok' shows no caption
  }[])[]
  readonly workBefore: number // the guess for "Lost count" from this panel
}
export function fixPanel(d: Dataset, row: ForgingRow, at: number, press: number): FixPanelView

/** The edits. `replace` is true when this panel already pushed (another option replaces it). */
export function applyCorrection(
  rec: Recovery,
  row: ForgingRow,
  at: number,
  c: Correction,
  replace: boolean,
): Recovery
export function applyWork(rec: Recovery, work: number): Recovery // unchanged when setWork gives null
export function undoCorrection(rec: Recovery): Recovery
export function markUpTo(rec: Recovery, row: ForgingRow, at: number): Recovery // marks = end of that group
/** the editor's starting value: the work after `done` hits, or before the group at `at` */
export function workGuess(row: ForgingRow, at?: number): number
```

- `forgingRow` builds the groups with the same private helper that builds `ForgingPlan.groups` in `card.ts`, so
  the chip shape cannot drift. `ForgingPlan` and `planChain` do not change. The piece never enters `planChain`'s
  memo (N3).
- **Memo:** a bounded `Map` (cleared above 512 entries, like `planChain`) keyed on
  `[target, step id, rules, order, piece]` for the course of an entry. `change` needs the course of the entry below
  the top, which the memo already holds, so Undo and re-render solve nothing.
- `PAD`, `pressOutcome`, `WORK_LIMIT` reach components only through this module's re-exports. `data/view` alone may
  re-export core (`REEXPORT`).

## 8. State and components

### 8.1 Where the state lives

**In ChainCard**, where marks live today. The target-architecture spec keeps progress in the component that shows
it, and nothing here changes that: it is tab memory with no address or storage.

```ts
const planKey = $derived(`${nav.cardKey}|${quantity}|${via.join(',')}|${settings.hitOrder}`) // unchanged
let recovery = $derived.by(() => { void planKey; return {} as Record<string, Recovery> })    // replaces `done`
type Panel =
  | { kind: 'fix'; step: string; at: number; press: number; applied: boolean }
  | { kind: 'work'; step: string; value: number }
let panel = $derived.by(() => { void planKey; return null as Panel | null }) // one panel open at a time
let notice = $state<{ step: string } | null>(null) // "Correction undone", until the next action
const rows = $derived(/* forgingRow for every forge step of `view` */)
```

- `rows` is derived from `solved` (`planChain`), `recovery` and the hit order. The memo makes untouched steps free.
- **Wake lock:** `active` is true when some row has `status === 'forging'` and either `done > 0` or `canUndo`.
  Without marks or a correction there is no sign of play, so no lock is held. This is the same as today with no
  marks.
- Nav, AppState, ViewState, `links.ts` and `share.ts` do not change.

### 8.2 Components

- **`PlanChips`** takes `groups: readonly ChipGroup[]`, `done`, `next`, `ontap(at, n)`. A tap no longer marks
  (decision 2). It renders the done, off-plan, next and broken looks of recovery-ux.md §4: done is a `--panel` fill,
  a `--line` border, `--muted` text, a ✓ and a greyed icon; off-plan adds a dashed `--accent` outline; next is a
  2 px `--fg` ring. No new tokens. The run dots stay.
- **`ForgeStep`** takes `row: ForgingRow` and `plan: ForgingPlan` (StepDetails keeps the base plan). It also takes
  `panel` (this step's, or null) and callbacks to ChainCard: `ontap(at)`, `oncorrect(c)`, `onpress(k)`, `onmark()`,
  `onwork(value)`, `onopenwork()`, `onundo()`, `onstartover()`, `onclose()`. It renders the ruler
  (`current = row.work`), `⟲`, the chips, the hint and Lost count at rest, the status line, and one of the two
  panels.
- **`FixPanel.svelte`** (new) renders a `FixPanelView` and emits intents; it computes nothing.
- **`WorkEditor.svelte`** (new): a big `AnvilRuler`, a transparent native range over the bar, the steppers, and the
  number (the trial). Its value is a local `$state` while dragging, and Apply emits it.
- **ChainCard** owns the transitions:
  - `applyCorrection` with `replace = panel.applied`.
  - A change of press re-applies the last key choice.
  - A destroying correction closes the panel.
  - Undo calls `undoCorrection` and sets `notice`.
  - Start over and Next piece set the step's recovery to `START`.

### 8.3 Compact view

The sticky row is a single scrolling line, so the panel does not fit in it. A compact chip tap calls the same
`ontap(step, at)` on ChainCard. ChainCard opens the panel and scrolls that step's section into view, through a
bound element (`scrollIntoView({ block: 'start' })` on the card's own node, never a `document` query). The compact
card hides itself through the existing `watchScrolledAbove` once the rows are back under the search bar. Compact
chips render the same `ChipGroup`s, so the done, off-plan and next looks match the card.

## 9. Edge cases

| Case | Behaviour |
| --- | --- |
| **Weld step** | no recovery, no chips, no panel; `rows` only covers `kind === 'forge'` |
| **Custom recipe** | the same as any forging: step id = the typed id, rules from the draft; `cardKey` holds its rules, so editing them resets the recovery |
| **No plan** (`hits: null`) | today's `no_plan` message; no hint, no Lost count, no panel |
| **×N forgings** (`step.times > 1`) | the recovery describes the piece on the anvil. A corrected plan stays until the player asks for the next one: the status line offers **Next piece** instead of Start over, and so does a finished row. Never automatic: the tool cannot know a piece is done without marks |
| **Rules met early** (a correction lands on the target and the last three known hits meet the rules) | `status: 'done'`, no remaining chips, `fix_finished` |
| **On target but rules unmet** | the remainder is a zero-sum series that closes the rules; `onTarget` is true; after Plan from here the status is `work_meet`. After a fix it uses the usual length text (idea 10 can explain it later) |
| **Destroying press** (a `breaks` key, or "too many" across 0…150) | recorded; the breaking chip is red, the alert shows with Undo and Start over, and tapping chips does nothing. "Too many" shows its own `breaks` note before it is pressed |
| **Minus as the first hit of a fresh piece** | the game refuses it: the key is disabled with `fix_key_refused`, and `correct` throws if called |
| **Tap on a done (known) chip** | a correction there truncates `known` ("actually it went wrong earlier"); it is undoable like any other |
| **Second mistake** | a tap on the new tail; "before" includes the earlier correction; the status compares with the previous row |
| **Set value 0 or 150** | allowed (150 is legal); the solver's bounds refuse any hit that leaves 0…150 |
| **Set value, then a mistake** | the chips start at `from` (`⟲`); a correction keeps `from` and `set`, and the history passed to `solve` is the known hits after it |
| **Marks, then a correction** | marks preset the press inside a run (the next unmarked press) and are cleared by the push |
| **Hit order, quantity, via, seed, goal, pack, custom rules change** | the recovery and the open panel reset (`planKey` / `cardKey`), as marks do today (decision 5) |
| **Back/Forward to another card** | the card remounts: the recovery is gone, as marks are today |
| **Two tabs** | tab-only; nothing is shared |
| **A press the game did not count** (cold piece, no hammer) | the player reports nothing, or uses "one press too few" |

## 10. Tests (by level, tests/README.md)

### Unit, core

- `tests/unit/core/recovery.test.ts`:
  - Tables for `correct`: more, less, instead at press 1 and k, truncating a known prefix, keeping `off` flags, and
    each invalid call throwing.
  - Tables for `setWork`: 0, 150, −1, 151, 57.5.
  - Tables for `courseOf`:
    - a fresh piece returns `base` by identity (N1);
    - one or two corrections;
    - a set value, alone and followed by a correction;
    - destroyed below and above;
    - done by known hits;
    - on target with the rules unmet;
    - `base` null.
  - Expected values are literals measured once or come from `gameVerdict`, never from `solve` (A5).
- **N2:** for a sample of about 60 cases, one forging per kind of rule set from the bundled dataset, with each
  correction (more, less, each pad key at presses 1, 2 and the last):
  - the remaining hits pass `gameVerdict(remaining, target, rules, workOf(piece), knownSteps)`;
  - or the course is `destroyed` exactly when `gameVerdict` reports "destroyed".
- **N2 for set values:** every remaining plan passes `gameVerdict` for **any** history. Use three fixed histories
  for each value, including ones that meet and break the rules: the plan must not rely on unknown hits.
- The sample stays under the 2 s cap, at ≈12 ms a solve.
- `tests/unit/core/solver.test.ts`: the FATAL table rebuilt on `pressOutcome` keeps every existing case (N4), and
  `pressOutcome` is checked against `gameVerdict` at 0, 150, the edges, and fresh or not.
- A `PAD` literal test pins the owner-confirmed order.

### Unit, view

- `tests/unit/data/view/recovery.test.ts`:
  - `forgingRow` groups split at the known and off boundaries;
  - `done` from marks or from known hits;
  - `next`, `work`, `broken`, `change` (fix delta and set hits), `canUndo`;
  - `fixPanel` captions per key (plan, breaks, refused), `less` only for runs, `workBefore`;
  - `applyCorrection` replace and stack;
  - `undoCorrection` back to `START`;
  - `markUpTo`, `workGuess`.
- **N3:** `planChain` returns the same frozen object before and after `forgingRow` calls with different pieces.
- `tests/unit/tooling/architecture.test.ts`: the G15 snapshot gains `recovery.ts`'s exports (a reviewed change).

### Browser, components

- `FixPanel`: pad keys in DOM order row by row as the game; the planned key disabled; `breaks` and `refused`
  captions in the names; the press selector is `aria-pressed`.
- `WorkEditor`:
  - the range is named `work_value` with `aria-valuetext`;
  - the arrow keys move ±1 and PageUp/PageDown ±10 (native);
  - −1/+1 stop at 0/150;
  - focus goes to the slider.
- `PlanChips`: a tap emits `ontap` and marks nothing; the done, off-plan and next names.

### Browser, flows

- New `tests/browser/flows/mistake-recovery.test.ts`:
  - a chip tap opens the panel and focuses its heading;
  - "too many" replans: the chips after it change, the status says the length, and the arrow is at the work now;
  - another option replaces the choice;
  - a pad key at press 2 of a run;
  - Undo restores the plan;
  - a second mistake on the new tail;
  - a destroying key shows the alert, and Start over restores the base plan;
  - Lost count → Plan from here shows `⟲` and the new plan;
  - a compact chip tap scrolls back and opens the panel;
  - ✓ Done up to here marks, and the wake lock is held, then released when finished.
- `tests/browser/flows/hit-progress.test.ts`:
  - the marks now come from ✓ Done up to here;
  - each existing input test (seed, goal, rules, quantity, via, hit order, pack) also asserts that a correction is
    cleared. This keeps G7 with one test per input, extended rather than duplicated.
- `tests/browser/flows/compact-card.test.ts`: the "compact chips share marks" cases move to "a compact tap opens the
  card's panel".

### Layout

- `tests/browser/layout/`: the panel, the 2×4 pad, the press selector and the editor at 360 px; no overflow; every
  target at least 44×44.

### e2e and visual

- **e2e (phone):** a pad correction, then Undo.
- **Visual:** new baselines for the chips at rest (new done look and ring), the fix panel, the destroyed alert and
  the editor, in Russian and the dark theme (`npm run visual`, inspect every PNG).
- `npm run i18n:check` for the new keys.

## 11. Guards

- **Layers:**
  - `core/recovery.ts` is plain `.ts` in `core` (G16), pure (`tsconfig.core.json`), with no svelte (`arch/layers`).
  - `data/view/recovery.ts` is a view module (G15 snapshot).
  - Components import it only through `data/view` (`arch/layers`); core is imported only as types.
- **No new state writer, link parameter or stored field:**
  - `arch/state-writers`, `arch/one-address-writer` and the links tests stay as they are.
  - `tests/unit/state/links.test.ts` round trips are unchanged, which checks that nothing joined the address.
- **Unchanged rules:** `arch/no-document-query` keeps `scrollIntoView` on bound nodes only, and
  `arch/no-ui-as-game-name` keeps step names out of `{ en: m.x() }`.
- **New invariants, tested (none needs an ESLint rule):**
  - **N1:** at rest nothing is solved, and the row is the base plan.
  - **N2:** every replanned plan is accepted by the game, for any history when the value was set.
  - **N3:** the piece never enters `planChain`'s memo.
  - **N4:** one definition of breaks and refused, shared with the solver.
  - **PAD:** pinned.
- **G7 widens** to "a plan input resets the hit marks **and the corrections**", with the same keys and flow file.
  The skill's invariant row is updated.

## 12. Release split

1. **R1 — the chip look (visual only).** The done, off-plan and next looks in PlanChips, on today's mark-by-tap.
   This fixes the 1.6:1 contrast early, and the new baselines are reviewed alone.
2. **R2 — "it went wrong here" (idea 3):**
   - `core/recovery.ts`, `pressOutcome`, `PAD` and the FATAL refactor;
   - `data/view/recovery.ts`;
   - ChainCard: `recovery`, `panel`, the transitions;
   - a chip tap opens FixPanel, ✓ Done up to here, the status line, Undo, Start over / Next piece, the destroyed
     alert, the compact jump;
   - hint and chip names;
   - tests N1–N4, the flows, layout, e2e, visual.
   - AGENTS.md and the skill change here, with the reversal of the 2026-12-08 decision recorded.
3. **R3 — "lost count" (idea 6):** `setWork`/`applyWork`/`workGuess`, WorkEditor with the number (trial), `⟲`,
   `work_*` keys, the entries at rest and in the panel, N2 for set values, flows, visual. The owner then decides on
   the number (decision 4). Reverting it is a one-prop change in WorkEditor plus a baseline.

Later on the same model, with no new state: idea 10 (`onTarget`), and idea 7 (the game's three icons give `known`
after a set value).

## 13. Docs to update with R2/R3

- **AGENTS.md "Behaviour worth knowing":**
  - "Hit marks stay in tab memory and clear when…" becomes "Hit marks and corrections…".
  - "compact chips are tappable and share marks (owner's decision, 2026-12-08)" becomes "a chip tap opens the
    correction panel; marks are set from it (owner's decision, 2026-12-29, replacing 2026-12-08)".
  - Add a short paragraph on recovery and Lost count.
  - Add `core/recovery.ts` and `data/view/recovery.ts` to the module map.
- **`.claude/skills/app-architecture/SKILL.md`:** the G7 row, and `recovery.ts` among the view modules.
- **`docs/ideas/2026-12-25-anvil-mistake-recovery.md`:** ideas 3 and 6 marked done, linking this spec.
- **CHANGELOG** per release.
