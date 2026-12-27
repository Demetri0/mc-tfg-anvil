import { renderApp } from '../support/render'

test('the side list keeps room for its scrollbar, so it never covers the items', async () => {
  // Regression: an overlay scrollbar sat on the selected metal's border and the counts.
  const screen = await renderApp({ seeds: [{ input: '1' }] })
  await expect.element(screen.getByRole('button', { name: /Copper/ }).first()).toBeInTheDocument()
  const side = document.querySelector('.side') as HTMLElement
  const item = side.querySelector('button') as HTMLElement
  const gap = side.getBoundingClientRect().right - item.getBoundingClientRect().right
  expect(gap).toBeGreaterThanOrEqual(8)
})
