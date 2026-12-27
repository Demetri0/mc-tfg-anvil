import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { minimalDataset } from '../../fixtures/datasets'
import { renderApp } from '../support/render'
import { STATE_KEY } from '../../../src/lib/state/storage'
import pkg from '../../../package.json'

test('a failed data load shows an error with a working retry', async () => {
  const screen = await renderApp({
    seeds: [{ input: '1' }],
    network: { dataset: () => Promise.reject(new TypeError('offline')) },
  })
  await expect.element(screen.getByText(m.data_error())).toBeInTheDocument()
  await screen.getByRole('button', { name: m.retry() }).click()
  await expect.poll(() => screen.network.requests.filter((u) => u.endsWith('/dataset.json')).length).toBe(2)
})

test('a loading indicator shows while the data loads', async () => {
  const screen = await renderApp({
    seeds: [{ input: '1' }],
    network: { dataset: () => new Promise<Response>(() => {}) },
  })
  await expect.element(screen.getByText(m.data_loading())).toBeInTheDocument()
})

test('the header shows the active seed by name or number', async () => {
  const screen = await renderApp({ seeds: [{ input: '42' }] })
  await expect
    .element(screen.getByRole('button', { name: m.seed_unnamed({ value: '42' }) }))
    .toBeInTheDocument()
})

test('a storage notice shows when localStorage is blocked', async () => {
  const getItem = Storage.prototype.getItem
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
    if (key === STATE_KEY) throw new DOMException('denied')
    return getItem.call(this, key)
  })
  const app = await renderApp()
  await expect.element(app.getByText(m.storage_unavailable())).toBeInTheDocument()
})

test('with storage blocked the language switch is disabled, so a reload cannot wipe in-memory seeds', async () => {
  const getItem = Storage.prototype.getItem
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
    if (key === STATE_KEY) throw new DOMException('denied')
    return getItem.call(this, key)
  })
  await renderApp()
  await page.getByRole('button', { name: m.nav_menu() }).click()
  await expect.element(page.getByRole('combobox', { name: m.language() })).toBeDisabled()
})

test('the page language and title follow the UI language', async () => {
  // Regression (review I-4): <html lang="en"> stayed English in the Russian UI.
  await renderApp({ seeds: [{ input: '1' }], locale: 'ru' })
  await expect.element(page.getByRole('combobox', { name: m.search_label() })).toBeInTheDocument()
  await expect.poll(() => document.documentElement.lang).toBe('ru')
  await expect.poll(() => document.title).toBe(m.app_title())
})

test('the header shows the pack version of the loaded data', async () => {
  await renderApp({
    seeds: [{ input: '1' }],
    dataset: { ...minimalDataset(), packVersion: '0.13.21' },
  })
  await expect
    .element(page.getByRole('banner').getByText('0.13.21', { exact: true }))
    .toHaveTextContent('0.13.21')
  await expect.element(page.getByRole('banner').getByText(m.app_tagline(), { exact: true })).toBeVisible()
})

test('the header has the GitHub star button on a wide screen, not on a phone', async () => {
  const screen = await renderApp({ seeds: [{ input: '1' }] })
  const button = screen.getByTestId('github-stars')
  await expect.element(button).toBeVisible()
  await page.viewport(360, 740)
  await expect.element(button).not.toBeVisible()
})

test('the footer names the version from package.json and links to the changes', async () => {
  await renderApp({ seeds: [{ input: '1' }] })
  const footer = page.getByRole('contentinfo')
  await expect
    .element(footer.getByRole('link', { name: m.footer_changes() }))
    .toHaveAttribute('href', 'https://github.com/Demetri0/mc-tfg-anvil/blob/main/CHANGELOG.md')
  await expect
    .element(footer.getByRole('paragraph').filter({ hasText: m.footer_version({ version: pkg.version }) }))
    .toBeVisible()
})

// A future stored document is arranged as input, not inspected as the result.
test('a newer version in another tab shows a reload notice', async () => {
  await renderApp({ stored: { version: 3 as 2 } })
  await expect.element(page.getByRole('status').filter({ hasText: m.state_newer() })).toBeVisible()
})
