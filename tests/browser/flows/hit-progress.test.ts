import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { chainBuilder, chainDataset, minimalDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { chainCard, chips, isMarked, startingWith } from '../support/queries'
import { wakeLock } from '../support/wake-lock'

const SHIELD = '#/r/tfc:anvil/wrought_iron_shield?seed=12345'
const PICKAXE = '#/r/tfc:anvil/copper_pickaxe_head?seed=1'

async function addCorrection() {
  await page.getByRole('button', { name: m.work_open() }).first().click()
  await page.getByRole('button', { name: m.work_apply() }).click()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).toBeVisible()
  await chips(chainCard()).first().click()
  await page.getByRole('button', { name: m.fix_more(), exact: false }).click()
  await chips(chainCard()).last().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).toBeVisible()
  await expect.poll(() => isMarked(chips(chainCard()).last())).toBe(true)
}

test('opening another goal starts the marks over', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await addCorrection()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await page.getByRole('combobox', { name: m.search_label() }).fill('bolt')
  await page
    .getByRole('option', { name: startingWith('Wrought Iron bolt') })
    .first()
    .click()
  await expect.poll(() => location.hash).toContain('tfc:anvil/wrought_iron_bolt_from_ingot')
  history.back()
  await expect
    .element(page.getByRole('button', { name: m.chain_target_details({ target: 97 }) }))
    .toBeVisible()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(false)
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).not.toBeInTheDocument()
})

test('finishing the plan releases the wake lock', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => wakeLock().held).toBe(true)
  // the plan ends in a single Punch +2: marking through it marks every hit
  await chips(chainCard()).last().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => wakeLock().held).toBe(false)
  expect(wakeLock()).toMatchObject({ requests: 1, releases: 1 })
})

test('closing the card releases the wake lock', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => wakeLock().held).toBe(true)
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await page.getByRole('link', { name: m.nav_about() }).click()
  await expect.element(page.getByRole('heading', { level: 1, name: m.app_title() })).toBeVisible()
  await expect.poll(() => wakeLock()).toMatchObject({ held: false, requests: 1, releases: 1 })
})

// End of each chip group in the plate's Runs plan (target 89).
const PLATE_TAPS = [
  [0, 96],
  [1, 98],
  [2, 89],
] as const

test('a work bar follows its marked groups to the target', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  const plate = page.getByTestId('chain-step').nth(1)
  const meter = plate.getByRole('meter')
  await expect.element(meter).toHaveAttribute('aria-valuenow', '0')
  for (const [chip, work] of PLATE_TAPS) {
    await chips(plate).nth(chip).click()
    await page.getByRole('button', { name: m.fix_mark() }).click()
    await expect
      .element(meter, { message: `after marking to ${work}` })
      .toHaveAttribute('aria-valuenow', String(work))
  }
  await expect.element(meter).toHaveAttribute('aria-valuetext', m.chain_work({ current: 89, target: 89 }))
})

const step = (i: number) => page.getByTestId('chain-step').nth(i)

test('switching the seed starts the marks over', async () => {
  await renderApp({
    dataset: chainDataset(),
    hash: SHIELD,
    seeds: [
      { input: '12345', name: 'Base' },
      { input: '1', name: 'Mine' },
    ],
  })
  await addCorrection()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await page.getByRole('button', { name: m.seed_use_named({ name: 'Mine' }) }).click()
  await expect
    .poll(() => {
      const marks = chips(chainCard())
        .elements()
        .map((c) => c.getAttribute('aria-pressed'))
      return marks.length > 0 && marks.every((mark) => mark === 'false')
    })
    .toBe(true)
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).not.toBeInTheDocument()
})

test('marking an earlier group moves marks back', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).nth(1).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).nth(0))).toBe(true)
  await chips(chainCard()).nth(0).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).nth(1))).toBe(false)
})

// Regression: redundant correction setup exhausted the browser cap before choosing a variant.
test('choosing a variant clears marks', async () => {
  const d = chainBuilder(chainDataset())
    .item('test:goal', { en: 'Goal', metal: 'wrought_iron' })
    .recipe('test:goal', { input: 'tfc:metal/bolt/wrought_iron', output: 'test:goal', metal: 'wrought_iron' })
    .build()
  await renderApp({ dataset: d, hash: '#/r/test:goal?seed=12345' })
  await addCorrection()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await page.getByRole('group', { name: m.chain_variants() }).getByRole('button', { pressed: false }).click()
  await expect
    .poll(() => {
      const marks = chips(chainCard())
        .elements()
        .map((c) => c.getAttribute('aria-pressed'))
      return marks.length > 0 && marks.every((mark) => mark === 'false')
    })
    .toBe(true)
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).not.toBeInTheDocument()
})

test('changing quantity clears marks', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await addCorrection()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await page.getByRole('button', { name: m.chain_quantity_more() }).click()
  await expect
    .poll(() => {
      const marks = chips(chainCard())
        .elements()
        .map((c) => c.getAttribute('aria-pressed'))
      return marks.length > 0 && marks.every((mark) => mark === 'false')
    })
    .toBe(true)
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).not.toBeInTheDocument()
})

test('the wake lock is not released between hits', async () => {
  await renderApp({ dataset: minimalDataset(), hash: PICKAXE })
  await chips(chainCard()).first().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => wakeLock().held).toBe(true)
  await chips(chainCard()).nth(1).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => wakeLock()).toMatchObject({ requests: 1, releases: 0 })
})

test("marking a step changes only that step's marks", async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  // the shield's plan is Shrink +16 ×5, Upset +13 ×2, Light Hit −3 ×3: marking through Upset marks hits 1–7, so Shrink is done
  await chips(step(3)).nth(1).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(step(3)).nth(0))).toBe(true)
  await expect.poll(() => isMarked(chips(step(3)).nth(1))).toBe(true)
  await expect
    .poll(() => {
      const marks = chips(step(1))
        .elements()
        .map((c) => c.getAttribute('aria-pressed'))
      return marks.length > 0 && marks.every((mark) => mark === 'false')
    })
    .toBe(true)
  await chips(step(3)).nth(0).click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect
    .poll(() => {
      const marks = chips(step(3))
        .elements()
        .slice(1)
        .map((c) => c.getAttribute('aria-pressed'))
      return marks.length > 0 && marks.every((mark) => mark === 'false')
    })
    .toBe(true)
})

test('changing hit order clears every marked chip', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await addCorrection()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await page.getByRole('radio', { name: m.order_pairs(), exact: true }).click()
  await page.getByRole('button', { name: m.close() }).click()
  await expect
    .poll(() => {
      const marks = chips(chainCard()).elements()
      return marks.length > 0 && marks.every((c) => c.getAttribute('aria-pressed') === 'false')
    })
    .toBe(true)
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).not.toBeInTheDocument()
})

// Regression: pressing the selected producer discarded the current hit marks.
test('pressing the chosen producer keeps the marks', async () => {
  const d = chainBuilder(chainDataset())
    .item('test:goal', { en: 'Goal', metal: 'wrought_iron' })
    .recipe('test:goal', { input: 'tfc:metal/bolt/wrought_iron', output: 'test:goal', metal: 'wrought_iron' })
    .build()
  await renderApp({ dataset: d, hash: '#/r/test:goal?seed=12345' })
  await addCorrection()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await page.getByRole('group', { name: m.chain_variants() }).getByRole('button', { pressed: true }).click()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).toBeVisible()
  await chips(chainCard()).last().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).last())).toBe(true)
})

// Regression: changing only the browsed page in the address discarded the hit marks.
test('an address change with the same plan keeps the marks', async () => {
  await renderApp({ dataset: chainDataset(), hash: SHIELD })
  await addCorrection()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  location.hash = `${SHIELD}&at=fav`
  await expect.element(page.getByRole('heading', { name: m.fav_title(), exact: true })).toBeVisible()
  await expect.poll(() => isMarked(chips(chainCard()).first())).toBe(true)
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).toBeVisible()
  await chips(chainCard()).last().click()
  await page.getByRole('button', { name: m.fix_mark() }).click()
  await expect.poll(() => isMarked(chips(chainCard()).last())).toBe(true)
})

test('editing custom rules clears corrections and marks', async () => {
  await renderApp({ hash: '#/r/test:custom?seed=1&rules=hit_last' })
  await addCorrection()
  location.hash = '#/r/test:custom?seed=1&rules=bend_last'
  await expect.element(page.getByRole('button', { name: m.fix_undo() })).not.toBeInTheDocument()
  await expect.element(page.getByRole('img', { name: m.work_unknown_before() })).not.toBeInTheDocument()
  await expect.poll(() => chips(chainCard()).all().some(isMarked)).toBe(false)
})
