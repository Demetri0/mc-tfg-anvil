import { renderApp } from '../support/render'
import { chainDataset } from '../../fixtures/datasets'
test.each(['light', 'dark'])(
  'weld outlines stay dashed and stronger than the divider in %s',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    const app = await renderApp({
      dataset: chainDataset(),
      hash: '#/r/tfc:anvil/wrought_iron_shield?seed=12345',
    })
    await expect.element(app.getByTestId('chain')).toBeInTheDocument()
    const row = app.container.querySelector('.step.weld')!
    const probe = document.createElement('div')
    probe.style.border = '1px solid var(--line)'
    row.append(probe)
    expect(getComputedStyle(row).borderTopStyle).toBe('dashed')
    expect(getComputedStyle(row).borderTopColor).not.toBe(getComputedStyle(probe).borderTopColor)
    probe.remove()
  },
)
