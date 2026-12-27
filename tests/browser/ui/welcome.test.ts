import { STATE_KEY } from '../../../src/lib/state/storage'
import { renderApp } from '../support/render'

test('shows the data version and the minecraft version', async () => {
  const screen = await renderApp()
  await expect
    .element(await screen.getByText(/TerraFirmaGreg-Modern 0\.13\.19, Minecraft 1\.20\.1/))
    .toBeInTheDocument()
})

test('entering the first seed opens the calculator', async () => {
  const screen = await renderApp()
  await screen.getByLabelText('World seed').fill('-7347267541319917241')
  await screen.getByLabelText('Name (optional)').fill('TFGM1')
  await screen.getByRole('button', { name: 'Start forging' }).click()
  await expect.element(screen.getByTestId('calculator-screen')).toBeInTheDocument()
  const saved = JSON.parse(localStorage.getItem(STATE_KEY)!)
  expect(saved.seeds[0]).toMatchObject({ name: 'TFGM1', input: '-7347267541319917241' })
})

test('an empty seed is refused with a message', async () => {
  const screen = await renderApp()
  await screen.getByRole('button', { name: 'Start forging' }).click()
  await expect.element(screen.getByText('Enter a number or a text seed')).toBeInTheDocument()
  await expect.element(screen.getByTestId('welcome-screen')).toBeInTheDocument()
})

test('a text seed shows the number it hashes to', async () => {
  const screen = await renderApp()
  await screen.getByLabelText('World seed').fill('TFGM1')
  await expect.element(screen.getByText(/Text seed → -?\d+/)).toBeInTheDocument()
})

test('opened from About with seeds, it offers a way back instead of a new seed', async () => {
  const screen = await renderApp({ seeds: [{ input: '1' }], hash: '#/welcome' })
  await screen.getByRole('button', { name: 'Back to the calculator' }).click()
  await expect.element(screen.getByTestId('calculator-screen')).toBeInTheDocument()
})
