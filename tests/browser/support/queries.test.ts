import { page } from 'vitest/browser'
import { m } from '../../../src/lib/paraglide/messages.js'
import { pickerDataset } from '../../fixtures/datasets'
import { containing, currentPage, names, nameStarting, startingWith, touchTargets } from './queries'
import { renderApp } from './render'

const made: Element[] = []
afterEach(() => {
  for (const el of made.splice(0)) el.remove()
})

test('touchTargets measures a wrapped radio by its label', async () => {
  const root = document.createElement('div')
  root.innerHTML =
    '<label style="display:inline-block;width:10px;height:10px;overflow:hidden">' +
    '<input type="radio" name="r" style="width:8px;height:8px;margin:0"></label>' +
    '<button style="width:48px;height:48px">Go</button>'
  document.body.append(root)
  made.push(root)
  const scope = page.elementLocator(root)
  await expect.poll(() => touchTargets(scope).map((e) => e.tagName)).toEqual(['LABEL', 'BUTTON'])
  expect(touchTargets(scope).slice(0, 1)).not.toBeTouchSized()
})

test('names lists accessible names in document order', async () => {
  await renderApp({ seeds: [{ input: '1' }], dataset: pickerDataset() })
  const metals = page.getByRole('navigation', { name: m.nav_metals() }).getByRole('button')
  await expect
    .poll(() => names(metals))
    .toEqual([`${m.fav_title()} 0`, nameStarting('Copper'), nameStarting('Bronze'), `${m.group_other()} 1`])
})

test('startingWith matches a whole first word, not a prefix of it', () => {
  expect(startingWith('Copper').test('Copper Pickaxe Head')).toBe(true)
  expect(startingWith('Copper').test('Copper')).toBe(true)
  expect(startingWith('Copp').test('Copper')).toBe(false)
  expect(startingWith('a.b').test('axb c')).toBe(false)
})

test('containing finds the text anywhere in a name and takes it literally', () => {
  expect(containing('Pickaxe Head').test('Weld step Copper Pickaxe Head')).toBe(true)
  expect(containing('a.b').test('xa.by')).toBe(true)
  expect(containing('a.b').test('axb')).toBe(false)
})

test('currentPage finds the heading that names the open page', async () => {
  await renderApp({ seeds: [{ input: '1' }], dataset: pickerDataset(), hash: '#/m/bronze?seed=1' })
  await expect.element(currentPage('Bronze')).toBeVisible()
  await expect.element(currentPage('Copper')).not.toBeInTheDocument()
})
