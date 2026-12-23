import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const SEED = '-7347267541319917241'
const target = Number(
  readFileSync(`tests/fixtures/targets/seed_${SEED}.txt`, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('tfc:anvil/copper_pickaxe_head '))!
    .split(' ')[1],
)

async function noHorizontalOverflow(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }))
  expect(scroll, 'page scrolls sideways').toBeLessThanOrEqual(width)
}

test('favourites', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await page.goto(`./#/r/tfc:anvil/copper_pickaxe_head?seed=${SEED}`)
  const goal = page.getByTestId('chain-step').last()
  await expect(goal).toHaveAttribute('data-id', 'tfc:anvil/copper_pickaxe_head')
  await page.getByRole('button', { name: 'Add to favourites', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove from favourites' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.reload()
  await expect(page.getByRole('button', { name: 'Remove from favourites' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const search = page.getByLabel('Search recipes')
  await expect(search).toHaveValue('')
  await search.focus()
  await expect(page.getByRole('status')).toHaveText('Favourites')
  const favourite = page
    .getByTestId('search-result')
    .and(page.locator('[data-recipe="tfc:anvil/copper_pickaxe_head"]'))
  await expect(favourite).toBeVisible()
  // every row of the favourites-only list is a favourite: no per-row mark there (designer's spec)
  await expect(favourite).not.toHaveAttribute('data-favourite', 'true')
  await favourite.click()
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(goal).toHaveAttribute('data-id', 'tfc:anvil/copper_pickaxe_head')
  await noHorizontalOverflow(page)

  if (info.project.name === 'phone') {
    await page.getByRole('button', { name: 'Change recipe' }).click()
    await page.locator('.nav-toggle').click()
    await page
      .getByRole('dialog', { name: 'Metals' })
      .getByRole('button', { name: /^Favourites/ })
      .click()
  } else {
    await page
      .getByRole('navigation', { name: 'Metals' })
      .getByRole('button', { name: /^Favourites/ })
      .click()
  }
  await expect(page).toHaveURL(new RegExp(`#/fav\\?seed=${SEED}$`))
  const listed = page
    .getByRole('group', { name: 'Favourites', exact: true })
    .getByTestId('recipe-item')
    .and(page.locator('[data-recipe="tfc:anvil/copper_pickaxe_head"]'))
  await expect(listed).toBeVisible()
  await expect(listed).not.toHaveAttribute('data-favourite', 'true')
})

test('welcome → seed → recipe → mark hits', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await page.goto('./')
  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await noHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-1-welcome.png`, fullPage: true })

  await page.getByLabel('World seed').fill(SEED)
  await page.getByLabel('Name (optional)').fill('TFGM1')
  await page.getByRole('button', { name: 'Start forging' }).click()
  await expect(page.getByTestId('calculator-screen')).toBeVisible()
  await noHorizontalOverflow(page)

  await page.getByLabel('Search recipes').fill('copper pickaxe head')
  await page
    .getByTestId('search-result')
    .and(page.locator('[data-recipe="tfc:anvil/copper_pickaxe_head"]'))
    .click()
  await expect(page.getByTestId('target')).toHaveText(String(target))
  await noHorizontalOverflow(page)

  const chips = page.getByTestId('chain').locator('button.chip')
  for (const box of await chips.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
  }
  for (let n = 0; n < 30 && !(await chips.first().getAttribute('class'))!.includes('done'); n++)
    await chips.first().click()
  await expect(chips.first()).toHaveClass(/done/)
  await page.screenshot({ path: `test-results/${info.project.name}-2-card.png`, fullPage: true })

  await page.getByRole('button', { name: 'Menu' }).click()
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
  await noHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-3-menu.png` })
})

test('on a phone the catalog collapses after choosing a recipe, the search stays', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout only')
  await page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await page.goto('./')
  await page.getByLabel('World seed').fill('1')
  await page.getByRole('button', { name: 'Start forging' }).click()
  await page.getByTestId('recipe-item').first().click()
  await expect(page.getByTestId('recipe-item').first()).toBeHidden()
  await expect(page.getByLabel('Search recipes')).toBeVisible()
  await page.getByRole('button', { name: 'Change recipe' }).click()
  await expect(page.getByTestId('recipe-item').first()).toBeVisible()
  // the metals open in a drawer on a phone
  await page.locator('button[aria-haspopup="dialog"]').click()
  await expect(page.getByRole('dialog', { name: 'Metals' })).toBeVisible()
  await noHorizontalOverflow(page)
})

test('in russian on a phone the header fits and the menu button is on screen', async ({ page }, info) => {
  // Regression: the long Russian title pushed the menu button off a 360 px screen.
  test.skip(info.project.name !== 'phone', 'phone layout only')
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'ru')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '110251487', createdAt: 'x' }],
        activeSeedId: 'a',
      }),
    )
  })
  await page.goto('./')
  const menu = page.getByRole('button', { name: 'Меню' })
  await expect(menu).toBeVisible()
  const box = (await menu.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(360)
  await noHorizontalOverflow(page)
})

test('search finds by metal and item on the real data, in both languages', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'en')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }],
        activeSeedId: 'a',
      }),
    )
  })
  await page.goto('./')
  const search = page.getByLabel('Search recipes')
  const first = page.getByTestId('search-result').first()
  await search.fill('copper axe')
  await expect(first).toHaveAttribute('data-recipe', 'tfc:anvil/copper_axe_head')
  await search.fill('iron shovel')
  await expect(first).toHaveAttribute('data-recipe', /iron_shovel_head$/)
  await search.fill('медный топор')
  await expect(first).toHaveAttribute('data-recipe', 'tfc:anvil/copper_axe_head')
  await search.fill('tree tap')
  await expect(first).toHaveAttribute('data-recipe', 'afc:anvil/tree_tap')
})

test('arrow keys and enter choose a search result', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard flow')
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'en')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }],
        activeSeedId: 'a',
      }),
    )
  })
  await page.goto('./')
  const search = page.getByRole('combobox', { name: 'Search recipes' })
  await search.fill('bronze head')
  const third = await page.getByRole('option').nth(2).getAttribute('data-recipe')
  await search.press('ArrowDown')
  await search.press('ArrowDown')
  await search.press('ArrowDown')
  await expect(page.getByRole('option').nth(2)).toHaveAttribute('aria-selected', 'true')
  await search.press('Enter')
  await expect(page.getByTestId('chain-step').last()).toHaveAttribute('data-id', third!)
})

test('the search bar stays on screen while scrolling', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'en')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }],
        activeSeedId: 'a',
        ui: { selected: 'family:tfc_anvil_m_pickaxe_head' },
      }),
    )
  })
  await page.goto('./')
  await expect(page.getByTestId('target')).toBeVisible()
  await page.mouse.wheel(0, 2000)
  await page.waitForTimeout(300)
  const box = (await page.getByLabel('Search recipes').boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeLessThan(80)
})

test('ctrl+k focuses the search in a real browser', async ({ page }) => {
  // Regression: the shortcut went to the browser's address bar instead of the page.
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'en')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }],
        activeSeedId: 'a',
      }),
    )
  })
  await page.goto('./')
  await expect(page.getByTestId('calculator-screen')).toBeVisible()
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  await page.keyboard.press('Control+k')
  await expect(page.getByLabel('Search recipes')).toBeFocused()
  // the Russian layout reports key "л" for the same physical key
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  await page.evaluate(() =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'л',
        code: 'KeyK',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    ),
  )
  await expect(page.getByLabel('Search recipes')).toBeFocused()
})

test('the open menu covers the sticky search bar', async ({ page }) => {
  // Regression: the sticky search bar was drawn on top of the menu drawer.
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'en')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }],
        activeSeedId: 'a',
      }),
    )
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Menu' }).click()
  const drawer = page.getByRole('dialog', { name: 'Menu' })
  await expect(drawer).toBeVisible()
  const bar = (await page.getByLabel('Search recipes').boundingBox())!
  const d = (await drawer.boundingBox())!
  const x = Math.max(bar.x, d.x) + 10
  const y = bar.y + bar.height / 2
  const insideDrawer = await page.evaluate(
    ([px, py]) => !!document.elementFromPoint(px!, py!)?.closest('[role="dialog"]'),
    [x, y],
  )
  expect(insideDrawer).toBe(true)
})

test('a shared link opens the same recipe and target in a fresh browser', async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await page.goto('./')
  await page.getByLabel('World seed').fill(SEED)
  await page.getByRole('button', { name: 'Start forging' }).click()
  await page.getByLabel('Search recipes').fill('copper pickaxe head')
  await page.getByTestId('search-result').first().click()
  await expect(page.getByTestId('target')).toHaveText(String(target))
  const link = page.url()
  expect(link).toContain('#/r/tfc:anvil/copper_pickaxe_head?seed=-7347267541319917241')

  const fresh = await context.browser()!.newContext()
  const other = await fresh.newPage()
  await other.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await other.goto(link)
  await expect(other.getByTestId('target')).toHaveText(String(target))
  await fresh.close()
})

test('Back after choosing another chain returns to the item', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await page.goto(`./#/r/tfg:anvil/copper_spindle_head?seed=${SEED}`)
  const goal = page.getByTestId('chain-step').last()
  await expect(goal).toHaveAttribute('data-id', 'tfg:anvil/copper_spindle_head')
  await page.getByLabel('Search recipes').fill('copper rod')
  await page.getByTestId('search-result').and(page.locator('[data-recipe="tfc:anvil/copper_rod"]')).click()
  await expect(goal).toHaveAttribute('data-id', 'tfc:anvil/copper_rod')
  expect(page.url()).toContain('#/r/tfc:anvil/copper_rod?seed=')
  await page.goBack()
  await expect(goal).toHaveAttribute('data-id', 'tfg:anvil/copper_spindle_head')
  await page.goForward()
  await expect(goal).toHaveAttribute('data-id', 'tfc:anvil/copper_rod')
})

test('renaming and deleting in the menu stay inside the drawer', async ({ page }) => {
  // Regression: the rename field pushed the row past the drawer's right edge.
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'en')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [
          { id: 'a', name: '', input: '110251487', createdAt: 'x' },
          { id: 'b', name: 'test', input: '2', createdAt: 'x' },
        ],
        activeSeedId: 'b',
      }),
    )
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Delete' }).nth(1).click()
  await page.getByRole('button', { name: 'Rename' }).first().click()
  const overflow = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]')!
    return d.scrollWidth - d.clientWidth
  })
  expect(overflow).toBe(0)
})

test('on a desktop the metals are a left column', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'desktop layout only')
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'en')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }],
        activeSeedId: 'a',
      }),
    )
  })
  await page.goto('./')
  const nav = page.getByRole('navigation', { name: 'Metals' })
  await expect(nav).toBeVisible()
  await nav.getByRole('button', { name: /^Bronze/ }).click()
  await expect(page.getByRole('group', { name: 'Armor' }).getByTestId('recipe-item').first()).toHaveAttribute(
    'data-recipe',
    /bronze/,
  )
})

async function withSeed(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'en')
    localStorage.setItem(
      'mc-tfg-anvil:v1:state',
      JSON.stringify({
        version: 1,
        seeds: [{ id: 'a', name: '', input: '1', createdAt: 'x' }],
        activeSeedId: 'a',
      }),
    )
  })
}

test('scrolling past the chain shows tappable sticky rows with shared progress', async ({ page }) => {
  await withSeed(page)
  await page.goto('./#/r/tfg:anvil/black_bronze_spindle_head?seed=1')
  await expect(page.getByTestId('card-title')).toBeVisible()
  await expect(page.getByTestId('card-compact')).toHaveCount(0)
  const full = page.getByTestId('chain')
  const tile = full.locator('button.chip').first()
  for (let n = 0; n < 30 && !(await tile.getAttribute('class'))!.includes('done'); n++) await tile.click()
  const targets = await full.getByTestId('target').allTextContents()
  const ids = await full
    .getByTestId('chain-step')
    .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-id')))
  await page.evaluate(() => {
    const pad = document.createElement('div')
    pad.style.height = '3000px'
    document.body.append(pad)
    window.scrollTo(0, 2000)
  })
  const bar = page.getByTestId('card-compact')
  await expect(bar).toBeVisible()
  await expect.poll(async () => (await bar.boundingBox())!.y).toBeGreaterThanOrEqual(50)
  expect((await bar.boundingBox())!.y).toBeLessThan(70)
  expect(await bar.getByTestId('compact-target').allTextContents()).toEqual(targets)
  expect(
    await bar.getByTestId('compact-step').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-id'))),
  ).toEqual(ids)
  await expect(bar.getByTestId('chip').first()).toHaveClass(/done/)
  await bar.getByTestId('chip').first().click()
  await expect(full.getByTestId('chip').first()).not.toHaveClass(/done/)
  await expect(bar.getByTestId('chip').first()).not.toHaveClass(/done/)
  const cardBox = (await full.boundingBox())!
  const barBox = (await bar.boundingBox())!
  expect(barBox.x).toBeCloseTo(cardBox.x)
  expect(barBox.width).toBeCloseTo(cardBox.width)
  await noHorizontalOverflow(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(bar).toHaveCount(0)
})

test('the "not made from this metal" alert stays on screen while scrolling the list', async ({
  page,
}, info) => {
  await withSeed(page)
  await page.goto('./#/r/tfg:anvil/bronze_spindle_head?seed=1')
  await expect(page.getByTestId('card-title')).toBeVisible()
  // zinc makes no spindle head
  if (info.project.name === 'phone') {
    await page.getByRole('button', { name: 'Change recipe' }).click()
    await page.locator('.nav-toggle').click()
    // zinc is not a main metal: the menu shows main metals until All is pressed
    await page.getByRole('dialog').getByRole('button', { name: 'All', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: /^Zinc/ }).click()
  } else {
    const nav = page.getByRole('navigation', { name: 'Metals' })
    await nav.getByRole('button', { name: 'All', exact: true }).click()
    await nav.getByRole('button', { name: /^Zinc/ }).click()
  }
  const alert = page.getByTestId('not-in-metal')
  await expect(alert).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(alert).toBeInViewport()
  const box = (await alert.boundingBox())!
  expect(box.y).toBeLessThan(80) // pinned under the search bar
  await noHorizontalOverflow(page)
})

test('crafting chains show the chestplate steps and materials for three shields', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('PARAGLIDE_LOCALE', 'en'))
  await page.goto('./#/r/tfc:welding/wrought_iron_chestplate?seed=12345')
  const steps = page.getByTestId('chain-step')
  await expect(steps).toHaveCount(5)
  const ids = await steps.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-id')))
  expect(ids).toEqual([
    'tfc:welding/wrought_iron_doubleingot',
    'tfc:anvil/wrought_iron_sheet',
    'tfc:welding/wrought_iron_doubleplate',
    'tfc:anvil/wrought_iron_unfinished_chestplate',
    'tfc:welding/wrought_iron_chestplate',
  ])
  const plate = steps.and(page.locator('[data-id="tfc:anvil/wrought_iron_sheet"]'))
  await expect(plate.getByTestId('target')).toHaveText('74')
  await expect(steps.filter({ has: page.getByTestId('target') })).toHaveCount(2)
  await noHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-4-chestplate.png`, fullPage: true })

  await page.getByLabel('Search recipes').fill('wrought iron shield')
  await page
    .getByTestId('search-result')
    .and(page.locator('[data-recipe="tfc:anvil/wrought_iron_shield"]'))
    .click()
  await page.getByRole('button', { name: 'Increase quantity' }).click()
  await page.getByRole('button', { name: 'Increase quantity' }).click()
  await expect(page.getByRole('button', { name: 'Quantity', exact: true })).toHaveText('3')
  await expect(page.getByTestId('chain-need')).toContainText(/12\s+Wrought Iron ingot/i)
  await expect(page).toHaveURL(/n=3/)
  await noHorizontalOverflow(page)
  await page.screenshot({ path: `test-results/${info.project.name}-5-shields.png`, fullPage: true })
})
