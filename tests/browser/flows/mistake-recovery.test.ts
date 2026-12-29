import { page, userEvent } from 'vitest/browser'
import { stepLabel } from '../../../src/lib/i18n/labels'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainDataset, minimalDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { containing, chainCard, chips, isMarked, names } from '../support/queries'

const PICKAXE = '#/r/tfc:anvil/copper_pickaxe_head?seed=1'
const SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'
const panel = () => page.getByRole('region', { name: containing(m.fix_title({ hit: '' }).trim()) })
const plate = () => page.getByTestId('chain-step').nth(1)
const more = () => page.getByRole('button', { name: m.fix_more(), exact: false })

// Regression: a player with no marks could not report where the plan went wrong.
test('a chip opens a focused correction panel', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await expect.element(panel().getByRole('heading')).toHaveFocus()
  await userEvent.keyboard('{Escape}')
  await expect.element(panel()).not.toBeInTheDocument()
  await expect.element(chips(chainCard()).first()).toHaveFocus()
})

test('an extra press updates the work immediately', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(plate()).first().click()
  await more().click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '112')
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).toBeVisible()
  await expect.poll(() => names(chips(plate())).some((n) => n.includes(m.chip_off()))).toBe(true)
})

test('another option replaces the open panels correction', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(plate()).first().click()
  await more().click()
  await page.getByRole('button', { name: m.fix_less(), exact: false }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '80')
  await page.getByRole('button', { name: m.fix_undo() }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
})

test('a second mistake undoes to the first correction', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(plate()).first().click()
  await more().click()
  await page.getByRole('button', { name: m.fix_close() }).click()
  let first: string[] = []
  await expect
    .poll(() => {
      first = names(chips(plate()))
      return first.length
    })
    .toBeGreaterThan(0)
  await chips(plate()).last().click()
  await page
    .getByRole('button', { name: m.fix_more(), exact: false })
    .or(page.getByRole('button', { name: m.fix_twice(), exact: false }))
    .click()
  await page.getByRole('button', { name: m.fix_undo() }).click()
  await expect.poll(() => names(chips(plate()))).toEqual(first)
})

// Regression: Next piece removed the focused button without restoring focus.
test('next piece clears the previous pieces correction', async () => {
  await renderApp({ dataset: chainDataset(), hash: `${SHIELD}&n=2` })
  await chips(plate()).first().click()
  await more().click()
  await page.getByRole('button', { name: m.fix_next_piece() }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
  await expect.poll(() => chips(plate()).all().some(isMarked)).toBe(false)
  await expect.element(chips(plate()).first()).toHaveFocus()
})

test('a different button at press two replans from that press', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(plate()).first().click()
  await panel()
    .getByRole('group', { name: m.fix_press() })
    .getByRole('button', { name: String(2), exact: true })
    .click()
  await panel().getByRole('button', { name: /\+7/ }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '23')
  await page.getByRole('button', { name: m.fix_close() }).click()
  await chips(plate()).first().click()
  await page.getByRole('button', { name: m.fix_twice(), exact: false }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '32')
  await page.getByRole('button', { name: m.fix_undo() }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '23')
})

// Regression: destroying a piece and recovering from the alert lost keyboard focus.
test('a destroying key reports the broken piece', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(plate()).first().click()
  await panel().getByRole('button', { name: /\+2/ }).click()
  await page.getByRole('button', { name: m.fix_close() }).click()
  await chips(plate()).nth(1).click()
  await panel().getByRole('button', { name: /−15/ }).click()
  await expect
    .element(plate().getByRole('alert').getByText(m.fix_broken_below(), { exact: true }))
    .toBeVisible()
  await expect.element(panel()).not.toBeInTheDocument()
  await expect.element(plate().getByRole('alert').getByRole('button', { name: m.fix_undo() })).toHaveFocus()
  await page.getByRole('button', { name: m.fix_undo() }).click()
  await expect.element(chips(plate()).first()).toHaveFocus()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '2')
  await chips(plate()).nth(1).click()
  await panel().getByRole('button', { name: /−15/ }).click()
  await expect.element(plate().getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: m.fix_start_over() }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
  await expect.element(plate().getByRole('alert')).not.toBeInTheDocument()
  await expect.element(chips(plate()).first()).toHaveFocus()
})

// Regression: moving a minus correction to the first press threw when the game would refuse it.
test('moving a refused correction to the first press restores the original piece', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await chips(plate()).first().click()
  const presses = panel().getByRole('group', { name: m.fix_press() })
  await presses.getByRole('button', { name: String(2), exact: true }).click()
  await panel().getByRole('button', { name: /−3/ }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '13')
  await presses.getByRole('button', { name: String(1), exact: true }).click()
  await expect.element(plate().getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
  await expect.element(panel().getByRole('button', { name: /−3/ })).toBeDisabled()
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
})

test('a custom forging keeps its own final hit when corrected', async () => {
  await renderApp({ hash: '#/r/test:custom?seed=1&rules=punch_last' })
  await chips(chainCard()).first().click()
  await panel().getByRole('button', { name: /\+7/ }).click()
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).toBeVisible()
  await expect
    .element(chips(chainCard()).last())
    .toHaveAccessibleName(m.fix_chip_label({ hit: `${stepLabel.punch()} +2` }))
})

// Regression: Mark in the same panel advanced the arrow over unmade hits.
test.each([
  { kind: 'instead', work: '2', button: () => panel().getByRole('button', { name: /\+2/ }) },
  { kind: 'less', work: '64', button: () => page.getByRole('button', { name: m.fix_less(), exact: false }) },
])('mark after $kind keeps the corrected row', async ({ button, work }) => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await button().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.element(chainCard().getByRole('meter')).toHaveAttribute('aria-valuenow', work)
  await expect.element(chips(chainCard()).nth(1)).toHaveAttribute('aria-current', 'step')
})

// Regression: Escape in search or the menu also closed the correction panel.
test('Escape outside the panel preserves the correction panel', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  const field = page.getByRole('combobox', { name: m.search_label() })
  await field.click()
  await userEvent.keyboard('{Escape}')
  await expect.element(panel()).toBeVisible()
  await expect.element(field).toHaveFocus()
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await userEvent.keyboard('{Escape}')
  await expect.element(panel()).toBeVisible()
  await expect.element(page.getByRole('button', { name: m.nav_menu() })).toHaveFocus()
})

// Regression: the first status announcement inserted the live region together with its text.
test('the forging keeps the same live region through correction and reset', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  const status = chainCard().getByRole('status')
  await expect.element(status).toBeInTheDocument()
  let original: Element | undefined
  await expect
    .poll(() => {
      original = status.element()
      return original
    })
    .toBeDefined()
  await chips(chainCard()).first().click()
  await page.getByRole('button', { name: m.fix_less(), exact: false }).click()
  await expect.poll(() => status.element()).toBe(original)
  await expect.element(status.getByText(m.fix_same(), { exact: true })).toBeVisible()
  await page.getByRole('button', { name: m.fix_start_over() }).click()
  await expect.poll(() => status.element()).toBe(original)
  await expect.element(chips(chainCard()).first()).toHaveFocus()
})

// Regression: Undo and Start over in the alert removed the focused button.
test.each(['undo', 'restart'] as const)(
  'alert %s returns focus to the first forging chip',
  async (action) => {
    await renderApp({ dataset: chainDataset(), hash: SHIELD })
    await chips(plate()).first().click()
    await panel().getByRole('button', { name: /\+2/ }).click()
    await page.getByRole('button', { name: m.fix_close() }).click()
    await chips(plate()).nth(1).click()
    await panel().getByRole('button', { name: /−15/ }).click()
    await plate()
      .getByRole('alert')
      .getByRole('button', { name: action === 'undo' ? m.fix_undo() : m.fix_start_over() })
      .click()
    await expect.element(chips(plate()).first()).toHaveFocus()
  },
)

// Regression: undoing a set value announced a correction instead of the value.
test('lost count applies unknown history and undo restores the original plan', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  const open = page.getByRole('button', { name: m.work_open() })
  await open.click()
  const slider = page.getByRole('slider', { name: m.work_value() })
  await expect.element(slider).toHaveFocus()
  await userEvent.keyboard('{ArrowRight}')
  await page.getByRole('button', { name: m.work_apply() }).click()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).toBeVisible()
  await expect.element(chainCard().getByRole('meter')).toHaveAttribute('aria-valuenow', '1')
  await expect.element(chips(chainCard()).first()).toHaveFocus()
  await page.getByRole('button', { name: m.fix_undo() }).click()
  await expect.element(chainCard().getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
  await expect
    .element(chainCard().getByRole('status').getByText(m.work_undone(), { exact: true }))
    .toBeVisible()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).not.toBeInTheDocument()
  await expect.element(chips(chainCard()).first()).toHaveFocus()
})

test('cancelling the editor returns focus to its rest entry without changing work', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  const open = page.getByRole('button', { name: m.work_open() })
  await open.click()
  await userEvent.keyboard('{ArrowRight}{Escape}')
  await expect.element(open).toHaveFocus()
  await expect.element(chainCard().getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
})

test('lost count from a run guesses the work before the group and replaces the panel', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await panel().getByRole('button', { name: m.work_open() }).click()
  await expect.element(page.getByRole('slider')).toHaveValue('0')
  await expect.element(panel()).not.toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await expect.element(chips(chainCard()).first()).toHaveFocus()
})

test('a single hit offers the unknown-button entry into the work editor', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).last().click()
  await panel()
    .getByRole('button', { name: containing(m.fix_unknown()) })
    .click()
  await expect.element(page.getByRole('slider', { name: m.work_value() })).toHaveFocus()
  await page.getByRole('button', { name: m.work_cancel() }).click()
  await expect.element(chips(chainCard()).last()).toHaveFocus()
})

// Regression: Lost count kept the same panel's correction as an extra Undo step.
test('undoing a value set from an applied panel restores the row before that panel', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await page.getByRole('button', { name: m.fix_less(), exact: false }).click()
  await panel().getByRole('button', { name: m.work_open() }).click()
  await userEvent.keyboard('{ArrowRight}')
  await page.getByRole('button', { name: m.work_apply() }).click()
  await page.getByRole('button', { name: m.fix_undo() }).click()
  await expect.element(chainCard().getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
})
