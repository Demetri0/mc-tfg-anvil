import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp } from '../support/render'
test('the collapsed custom recipe shows a marker that it opens', async () => {
  // Regression: display: flex on <summary> dropped the disclosure marker, so the heading looked like an empty section
  const app = await renderApp({ hash: '#/r/tfc:anvil/copper_pickaxe_head?seed=1' })
  await expect.element(app.getByText(m.custom_title(), { exact: true })).toBeVisible()
  const summary = app.getByText(m.custom_title(), { exact: true }).element()
  const marker = getComputedStyle(summary, '::before').content
  expect(marker).not.toMatch(/^(none|normal|"")$/)
  const closed = getComputedStyle(summary, '::before').transform
  await app.getByText(m.custom_title()).click()
  await expect.poll(() => getComputedStyle(summary, '::before').transform).not.toBe(closed)
})
