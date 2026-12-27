import MetalNav from '../../../src/lib/components/MetalNav.svelte'
import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { nameIn } from '../../../src/lib/data/schema'
import { twoMetalsDataset, mainMetalsDataset } from '../../fixtures/datasets'
import { renderWith, type Setup } from '../support/render'
import { names, startingWith } from '../support/queries'

async function renderNav(d = twoMetalsDataset(), opts: Setup = {}) {
  return renderWith(MetalNav, { dataset: d, locale: opts.locale ?? 'en' }, opts)
}
const buttons = () => page.getByRole('navigation', { name: m.nav_metals() }).getByRole('button')
const listed = (d: ReturnType<typeof twoMetalsDataset>, keys: string[], switches = false) => [
  ...(switches ? [m.metals_main(), m.metals_all()] : []),
  `${m.fav_title()} 0`,
  ...keys.map((key) => {
    const metal = d.metals.find((x) => x.key === key)!
    return `${metal.name.en} ${m.tier_short({ tier: metal.tier })}`
  }),
  `${m.group_other()} 1`,
]

test('lists every metal and Other, with no subgroups', async () => {
  const d = twoMetalsDataset()
  await renderNav(d)
  await expect.poll(() => names(buttons())).toEqual(listed(d, ['copper', 'bronze']))
  await expect
    .element(page.getByRole('button', { name: startingWith(d.metals[0]!.name.en) }))
    .toHaveAttribute('aria-current', 'true')
})

test('in russian, metals show the english name in brackets', async () => {
  const d = twoMetalsDataset()
  await renderNav(d, { locale: 'ru' })
  const metal = d.metals[0]!
  await expect
    .element(
      page.getByRole('button', { name: startingWith(`${nameIn(metal.name, 'ru')} (${metal.name.en})`) }),
    )
    .toBeInTheDocument()
})

test('Favourites counts known goals and opens before every metal', async () => {
  const d = twoMetalsDataset()
  await renderNav(d, { stored: { favourites: [d.recipes[0]!.id, 'missing:recipe'] } })
  await expect
    .poll(() => names(buttons()))
    .toEqual([`${m.fav_title()} 1`, ...listed(d, ['copper', 'bronze']).slice(1)])
})

test('Favourites becomes the current page when picked', async () => {
  const onpick = vi.fn()
  await renderWith(MetalNav, { dataset: twoMetalsDataset(), locale: 'en', onpick })
  const button = page.getByRole('button', { name: startingWith(m.fav_title()) })
  await button.click()
  await expect.element(button).toHaveAttribute('aria-current', 'true')
  await expect.poll(() => onpick.mock.calls).toEqual([[]])
})

test('the menu shows the main metals by default, with Main pressed', async () => {
  const d = mainMetalsDataset()
  await renderNav(d)
  await expect
    .element(page.getByRole('button', { name: m.metals_main() }))
    .toHaveAttribute('aria-pressed', 'true')
  await expect
    .element(page.getByRole('button', { name: m.metals_all() }))
    .toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => names(buttons())).toEqual(listed(d, ['copper', 'tin'], true))
})

test('All lists every metal and is remembered for the next menu', async () => {
  const d = mainMetalsDataset()
  const first = await renderNav(d)
  await page.getByRole('button', { name: m.metals_all() }).click()
  await expect.poll(() => names(buttons())).toEqual(listed(d, ['copper', 'bronze', 'tin'], true))
  await first.unmount()
  await renderNav(d, { keepStorage: true })
  await expect
    .element(page.getByRole('button', { name: m.metals_all() }))
    .toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => names(buttons())).toEqual(listed(d, ['copper', 'bronze', 'tin'], true))
  await page.getByRole('button', { name: m.metals_main() }).click()
  await expect.poll(() => names(buttons())).toEqual(listed(d, ['copper', 'tin'], true))
})

test('Main keeps the open metal listed even when it is not a main one', async () => {
  const d = mainMetalsDataset()
  await renderNav(d, { stored: { ui: { metal: 'bronze', group: 'tool' } } })
  await expect.poll(() => names(buttons())).toEqual(listed(d, ['copper', 'bronze', 'tin'], true))
  await expect
    .element(page.getByRole('button', { name: startingWith(d.metals[1]!.name.en) }))
    .toHaveAttribute('aria-current', 'true')
})

test('a dataset without main metals shows no switch', async () => {
  await renderNav()
  await expect.element(page.getByRole('group', { name: m.metals_shown() })).not.toBeInTheDocument()
})
