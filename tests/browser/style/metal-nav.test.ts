import MetalNav from '../../../src/lib/components/MetalNav.svelte'
import { renderWith } from '../support/render'
import { twoMetalsDataset } from '../../fixtures/datasets'

async function renderNav() {
  const screen = await renderWith(MetalNav, { dataset: twoMetalsDataset(), locale: 'en' })
  return { screen }
}

test.each(['light', 'dark'])(
  '%s menu hover adds a veil and preserves only the current accent border',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    try {
      const { screen } = await renderNav()
      for (const name of [/Favourites/, /^Copper/, /^Bronze/]) {
        const button = screen.getByRole('button', { name })
        const node = button.element()
        const background = getComputedStyle(node).backgroundColor
        const border = getComputedStyle(node).borderColor
        await button.hover()
        await expect.poll(() => getComputedStyle(node).backgroundColor).toBe(background)
        await expect.poll(() => getComputedStyle(node).backgroundImage).toContain('linear-gradient')
        const current = node.getAttribute('aria-current') === 'true'
        await expect.poll(() => getComputedStyle(node).borderColor === border).toBe(current)
      }
    } finally {
      delete document.documentElement.dataset.theme
    }
  },
)

test('Favourites keeps its separated row and star when current', async () => {
  const { screen } = await renderNav()
  const button = screen.getByRole('button', { name: /Favourites/ })
  await expect.poll(() => getComputedStyle(button.element()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  await expect.poll(() => button.element().parentElement?.classList.contains('favourites-item')).toBe(true)
  await button.click()
  await expect.element(button).not.toHaveClass('favourites')
  await expect.poll(() => button.element().querySelector('.favourite-icon')?.textContent).toBe('★')
  await expect
    .poll(() => button.element().querySelector('.favourite-icon')?.getAttribute('aria-hidden'))
    .toBe('true')
})
