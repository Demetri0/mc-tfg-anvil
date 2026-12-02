import { freshApp } from './helpers'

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

test('the seed switcher lists seeds by name or number', async () => {
  const { App, render, screen } = await freshApp({ seeds: [{ input: '1', name: 'Home' }, { input: '42' }] })
  render(App)
  const select = (await screen.findByLabelText('Active seed')) as HTMLSelectElement
  expect([...select.options].map((o) => o.textContent)).toEqual(['Home', 'Seed 42'])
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
