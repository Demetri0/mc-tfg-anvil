import { freshApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

test('shows the data version and the minecraft version', async () => {
  const { App, render, screen } = await freshApp()
  render(App)
  expect(await screen.findByText(/TerraFirmaGreg-Modern 0\.13\.19, Minecraft 1\.20\.1/)).toBeInTheDocument()
})

test('entering the first seed opens the calculator', async () => {
  const { App, render, screen, fireEvent, store } = await freshApp()
  render(App)
  await fireEvent.input(await screen.findByLabelText('World seed'), {
    target: { value: '-7347267541319917241' },
  })
  await fireEvent.input(screen.getByLabelText('Name (optional)'), { target: { value: 'TFGM1' } })
  await fireEvent.click(screen.getByRole('button', { name: 'Start forging' }))
  expect(await screen.findByTestId('calculator-screen')).toBeInTheDocument()
  const saved = JSON.parse(store.getItem('mc-tfg-anvil:v1:state')!)
  expect(saved.seeds[0]).toMatchObject({ name: 'TFGM1', input: '-7347267541319917241' })
})

test('an empty seed is refused with a message', async () => {
  const { App, render, screen, fireEvent } = await freshApp()
  render(App)
  await fireEvent.click(await screen.findByRole('button', { name: 'Start forging' }))
  expect(screen.getByText('Enter a number or a text seed')).toBeInTheDocument()
  expect(screen.getByTestId('welcome-screen')).toBeInTheDocument()
})

test('a text seed shows the number it hashes to', async () => {
  const { App, render, screen, fireEvent } = await freshApp()
  render(App)
  await fireEvent.input(await screen.findByLabelText('World seed'), { target: { value: 'TFGM1' } })
  expect(screen.getByText(/Text seed → -?\d+/)).toBeInTheDocument()
})

test('opened from About with seeds, it offers a way back instead of a new seed', async () => {
  const { App, render, screen, fireEvent } = await freshApp({ seeds: [{ input: '1' }], hash: '#/welcome' })
  render(App)
  await fireEvent.click(await screen.findByRole('button', { name: 'Back to the calculator' }))
  expect(await screen.findByTestId('calculator-screen')).toBeInTheDocument()
})
