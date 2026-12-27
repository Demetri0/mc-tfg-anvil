import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp, reopenApp } from '../support/render'

test('an unknown route opens the calculator', async () => {
  await renderApp({ seeds: [{ input: '1' }], hash: '#/nowhere' })
  await expect.element(page.getByRole('combobox', { name: m.search_label() })).toBeVisible()
})

test('#/welcome without seeds shows the seed form', async () => {
  await renderApp({ hash: '#/welcome' })
  await expect.element(page.getByRole('heading', { name: m.welcome_form_title() })).toBeVisible()
  await expect.element(page.getByLabelText(m.seed_label())).toBeVisible()
})

test('shows the data version and the minecraft version', async () => {
  const screen = await renderApp()
  await expect.element(await screen.getByText(m.welcome_versions({ pack: '0.13.19' }))).toBeInTheDocument()
})

test('entering the first seed opens the calculator', async () => {
  const screen = await renderApp()
  await screen.getByLabelText(m.seed_label()).fill('-7347267541319917241')
  await screen.getByLabelText(m.seed_name_label()).fill('TFGM1')
  await screen.getByRole('button', { name: m.welcome_start() }).click()
  await expect.element(page.getByRole('combobox', { name: m.search_label() })).toBeInTheDocument()
  await reopenApp()
  await expect.element(page.getByRole('banner').getByRole('button', { name: /^TFGM1/ })).toBeVisible()
  await page
    .getByRole('banner')
    .getByRole('button', { name: /^TFGM1/ })
    .click()
  await expect
    .element(
      page.getByRole('dialog', { name: m.nav_menu() }).getByText('-7347267541319917241', { exact: true }),
    )
    .toBeVisible()
})

test('an empty seed is refused with a message', async () => {
  const screen = await renderApp()
  await screen.getByRole('button', { name: m.welcome_start() }).click()
  await expect.element(screen.getByText(m.seed_invalid())).toBeInTheDocument()
  await expect.element(page.getByRole('heading', { name: m.welcome_form_title() })).toBeInTheDocument()
})

test('a text seed shows the number it hashes to', async () => {
  const screen = await renderApp()
  await screen.getByLabelText(m.seed_label()).fill('TFGM1')
  await expect.element(screen.getByText(m.seed_text_hint({ value: '79731801' }))).toBeInTheDocument()
})

test('opened from About with seeds, it offers a way back instead of a new seed', async () => {
  const screen = await renderApp({ seeds: [{ input: '1' }], hash: '#/welcome' })
  await screen.getByRole('button', { name: m.welcome_back() }).click()
  await expect.element(page.getByRole('combobox', { name: m.search_label() })).toBeInTheDocument()
})

test('an empty library opens the welcome screen', async () => {
  await renderApp()
  await expect.element(page.getByRole('heading', { name: m.welcome_form_title() })).toBeInTheDocument()
})

test('with a stored seed the calculator opens', async () => {
  await renderApp({ seeds: [{ input: '1', name: 'Base' }] })
  await expect.element(page.getByRole('combobox', { name: m.search_label() })).toBeInTheDocument()
})

test('the about link opens the welcome screen even with seeds', async () => {
  await renderApp({ seeds: [{ input: '1' }], hash: '#/welcome' })
  await expect.element(page.getByRole('heading', { name: m.app_title(), level: 1 })).toBeInTheDocument()
})
