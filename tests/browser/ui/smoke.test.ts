import { renderApp } from '../support/render'

test('app mounts its root element', async () => {
  const screen = await renderApp()
  await expect.element(screen.getByTestId('app-root')).toBeInTheDocument()
})
