import { freshApp } from './helpers'

async function fireEventClick(screen: typeof import('@testing-library/svelte').screen, name: string) {
  const { fireEvent } = await import('@testing-library/svelte')
  await fireEvent.click(await screen.findByRole('button', { name }))
}

afterEach(() => vi.unstubAllGlobals())

test('an empty library opens the welcome screen', async () => {
  const { App, render, screen } = await freshApp()
  render(App)
  expect(await screen.findByTestId('welcome-screen')).toBeInTheDocument()
})

test('with a stored seed the calculator opens', async () => {
  const { App, render, screen } = await freshApp({ seeds: [{ input: '1', name: 'Home' }] })
  render(App)
  expect(await screen.findByTestId('calculator-screen')).toBeInTheDocument()
})

test('the about link opens the welcome screen even with seeds', async () => {
  const { App, render, screen } = await freshApp({ seeds: [{ input: '1' }], hash: '#/welcome' })
  render(App)
  expect(await screen.findByTestId('welcome-screen')).toBeInTheDocument()
})

test('a failed data load shows an error with a working retry', async () => {
  const fetch = vi.fn(async () => Promise.reject(new TypeError('offline')))
  const { App, render, screen, fireEvent } = await freshApp({ seeds: [{ input: '1' }], fetch })
  render(App)
  expect(await screen.findByText('Could not load the recipe data.')).toBeInTheDocument()
  await fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('a loading indicator shows while the data loads', async () => {
  const { App, render, screen } = await freshApp({
    seeds: [{ input: '1' }],
    fetch: vi.fn(() => new Promise<Response>(() => {})),
  })
  render(App)
  expect(await screen.findByText('Loading recipes…')).toBeInTheDocument()
})

test('the header shows the active seed by name or number', async () => {
  const { App, render, screen } = await freshApp({ seeds: [{ input: '42' }] })
  render(App)
  expect(await screen.findByRole('button', { name: /Seed 42/ })).toBeInTheDocument()
})

test('a storage notice shows when localStorage is blocked', async () => {
  await freshApp()
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('denied')
    },
  })
  vi.resetModules()
  document.body.innerHTML = ''
  const { render, screen } = await import('@testing-library/svelte')
  const { default: App } = await import('../../src/App.svelte')
  render(App)
  expect(await screen.findByText(/blocks local storage/)).toBeInTheDocument()
})

test('with storage blocked the language switch is disabled, so a reload cannot wipe in-memory seeds', async () => {
  // Regression: Paraglide reloads the page on a language switch; without storage the seeds were lost.
  await freshApp()
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('denied')
    },
  })
  vi.resetModules()
  document.body.innerHTML = ''
  const { render, screen } = await import('@testing-library/svelte')
  const { default: App } = await import('../../src/App.svelte')
  render(App)
  await fireEventClick(screen, 'Menu')
  expect(await screen.findByLabelText('Language')).toBeDisabled()
})

test('a newer version in another tab shows a reload notice', async () => {
  const { App, render, screen, store } = await freshApp()
  store.setItem('mc-tfg-anvil:v1:state', JSON.stringify({ version: 2, seeds: [] }))
  vi.resetModules()
  document.body.innerHTML = ''
  const tl = await import('@testing-library/svelte')
  const { default: App2 } = await import('../../src/App.svelte')
  void App
  void render
  void screen
  tl.render(App2)
  expect(await tl.screen.findByText(/newer version of this site/)).toBeInTheDocument()
})

test('the page language and title follow the UI language', async () => {
  // Regression (review I-4): <html lang="en"> stayed English in the Russian UI.
  const { App, render, screen } = await freshApp({ seeds: [{ input: '1' }], locale: 'ru' })
  render(App)
  await screen.findByTestId('calculator-screen')
  expect(document.documentElement.lang).toBe('ru')
  expect(document.title).toBe('Калькулятор наковальни')
})
