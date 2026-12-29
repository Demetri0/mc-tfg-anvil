import { expect, test } from './support/test'
import { expectNoHorizontalOverflow, openMetals } from './support/app'
import { msg } from './support/messages'

const pickaxeName = 'Copper Pickaxe Head'
const SEED = '-7347267541319917241'

test('a starred recipe survives a reload and opens from search and the Favourites page', async ({
  page,
}, info) => {
  await page.goto(`./#/r/tfc:anvil/copper_pickaxe_head?seed=${SEED}`)
  await expect(page).toHaveURL(/#\/r\/tfc:anvil\/copper_pickaxe_head\?seed=/)
  await page.getByRole('button', { name: msg('fav_add'), exact: true }).click()
  await expect(page.getByRole('button', { name: msg('fav_remove') })).toHaveAttribute('aria-pressed', 'true')

  await page.reload()
  await expect(page.getByRole('button', { name: msg('fav_remove') })).toHaveAttribute('aria-pressed', 'true')
  const search = page.getByLabel(msg('search_label'))
  await expect(search).toHaveValue('')
  await search.focus()
  // Regression: the persistent forging live region also has the status role.
  await expect(page.getByRole('status').filter({ hasText: msg('fav_title') })).toHaveText(msg('fav_title'))
  const favourite = page.getByRole('option').filter({ has: page.getByText(pickaxeName, { exact: true }) })
  await expect(favourite).toBeVisible()
  // every row of the favourites-only list is a favourite: no per-row mark there (designer's spec)
  await expect(favourite).not.toContainText(msg('fav_marker'))
  await favourite.click()
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(page).toHaveURL(/#\/r\/tfc:anvil\/copper_pickaxe_head\?seed=/)
  await expectNoHorizontalOverflow(page)

  const metals = await openMetals(page, info.project.name, 'Copper')
  await metals.getByRole('button', { name: new RegExp(`^${msg('fav_title')}`) }).click()
  await expect(page).toHaveURL(new RegExp(`#/fav\\?seed=${SEED}$`))
  const listed = page
    .getByRole('group', { name: msg('fav_title'), exact: true })
    .getByRole('button', { name: pickaxeName, exact: true })
  await expect(listed).toBeVisible()
  await expect(listed).not.toContainText(msg('fav_marker'))
})
