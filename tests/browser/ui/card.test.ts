import { page } from 'vitest/browser'
import { renderApp, type Setup } from '../support/render'
import pkg from '../../../package.json'
import { wakeLock } from '../support/wake-lock'

const SEED = '-7347267541319917241'
async function openPickaxe(seeds: Setup['seeds'] = [{ input: SEED, name: 'TFGM1' }], more: Setup = {}) {
  const app = await renderApp({ seeds, ...more })
  await app.getByTestId('recipe-item').first().click()
  await expect.element(app.getByTestId('target')).toBeInTheDocument()
  return app
}

const text = async (l: { element(): Element }) => l.element().textContent ?? ''

test('switching the seed resets progress', async () => {
  const app = await openPickaxe([
    { input: SEED, name: 'A' },
    { input: '12345', name: 'B' },
  ])
  await app.getByTestId('chip').first().click()
  await app.getByRole('button', { name: 'Menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await menu.getByRole('listitem').nth(1).getByRole('button', { name: /^Use/ }).click()
  await page.getByRole('button', { name: 'Close' }).click()
  expect(app.getByTestId('chain').element().querySelector('.done')).toBeNull()
})

test('the wake lock is not released between hits', async () => {
  // Regression (review M-3): every chip tap released and re-requested the screen lock.
  const app = await openPickaxe()
  const chips = app.getByTestId('chip')
  await chips.first().click()
  await expect.poll(() => wakeLock().held).toBe(true)
  await chips.nth(1).click()
  await expect.poll(() => wakeLock()).toMatchObject({ requests: 1, releases: 0 })
})

describe('compact sticky card', () => {
  test('marking a chip in the compact bar marks the same chip on the card', async () => {
    const app = await scrollable()
    window.scrollTo(0, 2000)
    const bar = app.getByTestId('card-compact')
    await expect.element(bar).toBeVisible()
    const compactChip = bar.getByTestId('chip').last()
    await compactChip.click()
    await expect.element(app.getByTestId('chain').getByTestId('chip').last()).toHaveClass(/done/)
    await compactChip.click()
    await expect.element(app.getByTestId('chain').getByTestId('chip').last()).not.toHaveClass(/done/)
    window.scrollTo(0, 0)
  })

  /** room to scroll the card away: the fixture's page is short */
  async function scrollable() {
    const app = await openPickaxe()
    const pad = document.createElement('div')
    pad.style.height = '3000px'
    app.container.append(pad)
    return app
  }

  test('scrolling the hit plan off screen shows a compact bar with the main info only', async () => {
    const app = await scrollable()
    await expect.element(app.getByTestId('card-compact')).not.toBeInTheDocument()
    window.scrollTo(0, 2000)
    const bar = app.getByTestId('card-compact')
    await expect.element(bar).toBeVisible()
    expect(bar.element().textContent).not.toContain('Pickaxe Head')
    await expect
      .element(bar.getByTestId('compact-target'))
      .toHaveTextContent(await text(app.getByTestId('target')))
    expect(bar.element().querySelectorAll('.chip').length).toBeGreaterThan(0)
    // only the main info: no rules, no badges, no legend
    await expect.element(bar.getByTestId('card-input')).not.toBeInTheDocument()
    expect(bar.element().querySelector('.legend')).toBeNull()
    // right under the sticky search bar
    await expect.poll(() => Math.round(bar.element().getBoundingClientRect().top)).toBe(58)
    window.scrollTo(0, 0)
    await expect.element(app.getByTestId('card-compact')).not.toBeInTheDocument()
  })
})

test('tapping a marked chip undoes it', async () => {
  const app = await openPickaxe()
  const tile = app.getByTestId('chip').last()
  for (let i = 0; i < 4 && !tile.element().classList.contains('done'); i++) await tile.click()
  expect(tile.element().classList.contains('done')).toBe(true)
  await tile.click()
  expect(tile.element().classList.contains('done')).toBe(false)
})

test('the footer names the version from package.json and links to the changes', async () => {
  const app = await openPickaxe()
  const link = app.getByRole('link', { name: 'What changed' })
  await expect
    .element(link)
    .toHaveAttribute('href', 'https://github.com/Demetri0/mc-tfg-anvil/blob/main/CHANGELOG.md')
  expect(link.element().parentElement?.textContent).toContain(`Version ${pkg.version}`)
})
