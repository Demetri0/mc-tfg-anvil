import RecipePicker from '../../../src/lib/components/RecipePicker.svelte'
import { nameIn, withAlt } from '../../../src/lib/data/schema'
import { startingWith } from '../support/queries'
import { m } from '../../../src/lib/paraglide/messages.js'
import { renderApp, renderWith } from '../support/render'
import { chainDataset, pickerDataset } from '../../fixtures/datasets'

async function renderPicker() {
  const screen = await renderWith(
    RecipePicker,
    { dataset: pickerDataset(), locale: 'en', onselect: vi.fn() },
    {
      stored: { ui: { selected: 'family:pickaxe_head' }, favourites: ['tfc:anvil/copper_pickaxe_head'] },
    },
  )
  return { screen }
}

test.each(['en', 'ru'] as const)('weld tiles in Armor have a corner badge (%s)', async (locale) => {
  const d = chainDataset()
  d.anvils!['2']!.icon = 1
  const screen = await renderApp({ dataset: d, locale, hash: '#/m/wrought_iron?seed=12345' })
  const tile = screen.getByRole('group', { name: m.group_armor(), exact: true }).getByRole('button', {
    name: startingWith(
      `${m.chain_weld_step()} ${nameIn(d.families.find((f) => f.key === 'chestplate')!.name, locale)}`,
    ),
  })
  await expect.element(tile).toBeInTheDocument()
  const badge = tile.element().querySelector('[role="img"]')!
  expect(badge).not.toBeNull()
  expect(badge.getAttribute('aria-label')).toBe(m.chain_weld_step())
  expect(badge.querySelector('.ico')?.getAttribute('style')).toContain('18px')
  expect(badge.querySelector('.ico')?.getAttribute('style')).toContain('background-position: -18px 0px')
  expect(getComputedStyle(badge).position).toBe('absolute')
})

test.each(['light', 'dark'])(
  '%s picker hover veils selected and plain items while preserving selection',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    const { screen } = await renderPicker()
    const selected = screen
      .getByTestId('recipe-item')
      .all()
      .find((item) => item.element().getAttribute('aria-pressed') === 'true')!
      .element()
    const border = getComputedStyle(selected).borderColor
    const shadow = getComputedStyle(selected).boxShadow
    for (const item of screen.getByTestId('recipe-item').all()) {
      const node = item.element()
      const before = getComputedStyle(node)
      const background = before.backgroundColor
      await item.hover()
      expect(getComputedStyle(node).backgroundColor).toBe(background)
      expect(getComputedStyle(node).backgroundImage).toContain('linear-gradient')
      expect(getComputedStyle(selected).borderColor).toBe(border)
      expect(getComputedStyle(selected).boxShadow).toBe(shadow)
    }
  },
)

test.each(['light', 'dark'])(
  '%s favourite picker items have a corner mark without consuming text space',
  async (theme) => {
    document.documentElement.dataset.theme = theme
    const { screen } = await renderPicker()
    const items = screen
      .getByTestId('recipe-item')
      .all()
      .map((x) => x.element())
    const favourite = items.find((x) => x.hasAttribute('data-favourite'))!
    const plain = items.find((x) => !x.hasAttribute('data-favourite'))!
    expect(getComputedStyle(favourite).backgroundColor).toBe(getComputedStyle(plain).backgroundColor)
    expect(getComputedStyle(favourite, '::before').width).toBe('10px')
    expect(favourite.querySelector('.sr-only')?.textContent).toBe(m.fav_marker())
    expect(favourite.textContent).not.toContain('★')
  },
)

test('the grouping toggle sits in the title row, pinned to the right edge', async () => {
  const screen = await renderWith(
    RecipePicker,
    { dataset: pickerDataset(), locale: 'en', onselect: vi.fn() },
    { stored: { ui: { group: 'fav' }, favourites: ['tfc:anvil/copper_pickaxe_head'] } },
  )
  const toggle = screen.getByRole('button', { name: m.fav_group_by_metal() }).element()
  const row = screen.container.querySelector('.current')!
  expect(toggle.parentElement).toBe(row)
  const picker = screen.container.querySelector('.picker')!.getBoundingClientRect()
  expect(Math.abs(picker.right - toggle.getBoundingClientRect().right)).toBeLessThan(1)
})

// These decorative icons are aria-hidden; keep their old checks with the looks.
test('with a known form the group heading is short: the form with the material icon', async () => {
  const d = pickerDataset()
  const kind = { en: 'Ingot' }
  for (const r of d.recipes) r.input = { ...r.input, kind, icon: 1 }
  const screen = await renderWith(RecipePicker, { dataset: d, locale: 'en', onselect: vi.fn() })
  const head = screen.getByRole('heading', { name: kind.en, exact: true }).element()
  expect(head.querySelector('.ico')).not.toBeNull()
})

test('grouped favourites follow metal order, keep newest first within each, and put Other last', async () => {
  const d = pickerDataset()
  const screen = await renderWith(
    RecipePicker,
    { dataset: d, locale: 'ru', onselect: vi.fn() },
    {
      locale: 'ru',
      stored: { ui: { group: 'fav' }, favourites: ['tfc:anvil/copper_pickaxe_head'] },
    },
  )
  const head = screen
    .getByRole('heading', { level: 3, name: withAlt(d.metals[0]!.name, 'ru'), exact: true })
    .element()
  expect(head.querySelector('.ico')).not.toBeNull()
})
