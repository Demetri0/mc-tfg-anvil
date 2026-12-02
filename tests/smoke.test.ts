import { render } from '@testing-library/svelte'
import App from '../src/App.svelte'

test('app mounts its root element', () => {
  const { getByTestId } = render(App)
  expect(getByTestId('app-root')).toBeInTheDocument()
})
