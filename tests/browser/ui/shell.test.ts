import { page } from 'vitest/browser'
import { STATE_KEY } from '../../../src/lib/state/storage'
import { minimalDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'

test('an empty library opens the welcome screen', async () => {
  const screen = await renderApp()
  await expect.element(screen.getByTestId('welcome-screen')).toBeInTheDocument()
})

test('with a stored seed the calculator opens', async () => {
  const screen = await renderApp({ seeds: [{ input: '1', name: 'Home' }] })
  await expect.element(screen.getByTestId('calculator-screen')).toBeInTheDocument()
})

test('the about link opens the welcome screen even with seeds', async () => {
  const screen = await renderApp({ seeds: [{ input: '1' }], hash: '#/welcome' })
  await expect.element(screen.getByTestId('welcome-screen')).toBeInTheDocument()
})

test('a failed data load shows an error with a working retry', async () => {
  const screen = await renderApp({
    seeds: [{ input: '1' }],
    network: { dataset: () => Promise.reject(new TypeError('offline')) },
  })
  await expect.element(screen.getByText('Could not load the recipe data.')).toBeInTheDocument()
  await screen.getByRole('button', { name: 'Retry' }).click()
  await expect.poll(() => screen.network.requests.filter((u) => u.endsWith('/dataset.json')).length).toBe(2)
})

test('a loading indicator shows while the data loads', async () => {
  const screen = await renderApp({
    seeds: [{ input: '1' }],
    network: { dataset: () => new Promise<Response>(() => {}) },
  })
  await expect.element(screen.getByText('Loading recipes…')).toBeInTheDocument()
})

test('the header shows the active seed by name or number', async () => {
  const screen = await renderApp({ seeds: [{ input: '42' }] })
  await expect.element(screen.getByRole('button', { name: /Seed 42/ })).toBeInTheDocument()
})

test('a storage notice shows when localStorage is blocked', async () => {
  const getItem = Storage.prototype.getItem
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
    if (key === STATE_KEY) throw new DOMException('denied')
    return getItem.call(this, key)
  })
  const app = await renderApp()
  await expect.element(app.getByText(/blocks local storage/)).toBeInTheDocument()
})

test('with storage blocked the language switch is disabled, so a reload cannot wipe in-memory seeds', async () => {
  const getItem = Storage.prototype.getItem
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
    if (key === STATE_KEY) throw new DOMException('denied')
    return getItem.call(this, key)
  })
  const app = await renderApp()
  await app.getByRole('button', { name: 'Menu' }).click()
  await expect.element(app.getByRole('combobox', { name: 'Language' })).toBeDisabled()
})

test('a newer version in another tab shows a reload notice', async () => {
  const app = await renderApp()
  localStorage.setItem(STATE_KEY, JSON.stringify({ version: 3, seeds: [] }))
  await app.unmount()
  const reloaded = await renderApp({ keepStorage: true })
  await expect.element(reloaded.getByText(/newer version of this site/)).toBeInTheDocument()
})

test('the page language and title follow the UI language', async () => {
  // Regression (review I-4): <html lang="en"> stayed English in the Russian UI.
  const screen = await renderApp({ seeds: [{ input: '1' }], locale: 'ru' })
  await expect.element(screen.getByTestId('calculator-screen')).toBeInTheDocument()
  expect(document.documentElement.lang).toBe('ru')
  expect(document.title).toBe('Калькулятор наковальни')
})

test('the side list keeps room for its scrollbar, so it never covers the items', async () => {
  // Regression: an overlay scrollbar sat on the selected metal's border and the counts.
  const screen = await renderApp({ seeds: [{ input: '1' }] })
  await expect.element(screen.getByRole('button', { name: /Copper/ }).first()).toBeInTheDocument()
  const side = document.querySelector('.side') as HTMLElement
  const item = side.querySelector('button') as HTMLElement
  const gap = side.getBoundingClientRect().right - item.getBoundingClientRect().right
  expect(gap).toBeGreaterThanOrEqual(8)
})

test('the header shows the pack version of the loaded data', async () => {
  const screen = await renderApp({
    seeds: [{ input: '1' }],
    dataset: { ...minimalDataset(), packVersion: '0.13.21' },
  })
  await expect.element(screen.getByTestId('pack-version')).toHaveTextContent('0.13.21')
  expect(screen.getByTestId('pack-version').element().closest('.tag')?.textContent?.trim()).toBe(
    'TerraFirmaGreg-Modern0.13.21',
  )
})

test('the header has the GitHub star button on a wide screen, not on a phone', async () => {
  const screen = await renderApp({ seeds: [{ input: '1' }] })
  const button = screen.getByTestId('github-stars')
  await expect.element(button).toBeVisible()
  await page.viewport(360, 740)
  await expect.element(button).not.toBeVisible()
})

test('an opened recipe becomes the newest recent item', async () => {
  await renderApp({ seeds: [{ input: '1' }], hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1' })
  await expect
    .poll(() => JSON.parse(localStorage.getItem('mc-tfg-anvil:recent') ?? '[]')[0])
    .toBe('tfc:anvil/copper_pickaxe_head')
})
