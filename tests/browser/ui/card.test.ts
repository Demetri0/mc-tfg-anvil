import { renderApp, type Setup } from '../support/render'
import pkg from '../../../package.json'

const SEED = '-7347267541319917241'
async function openPickaxe(seeds: Setup['seeds'] = [{ input: SEED, name: 'TFGM1' }], more: Setup = {}) {
  const app = await renderApp({ seeds, ...more })
  await app.getByTestId('recipe-item').first().click()
  await expect.element(app.getByTestId('target')).toBeInTheDocument()
  return app
}

test('the footer names the version from package.json and links to the changes', async () => {
  const app = await openPickaxe()
  const link = app.getByRole('link', { name: 'What changed' })
  await expect
    .element(link)
    .toHaveAttribute('href', 'https://github.com/Demetri0/mc-tfg-anvil/blob/main/CHANGELOG.md')
  expect(link.element().parentElement?.textContent).toContain(`Version ${pkg.version}`)
})
