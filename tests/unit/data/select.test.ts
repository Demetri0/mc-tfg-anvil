import { resolveSelection } from '../../../src/lib/data/select'
import { minimalDataset } from '../../fixtures/datasets'

function twoMetals() {
  const d = minimalDataset()
  d.metals.push({ key: 'bronze', name: { en: 'Bronze' }, tier: 2 })
  d.families.push({ key: 'helmet', name: { en: 'Helmet' }, group: 'armor' })
  d.recipes.push({
    ...d.recipes[0]!,
    id: 'tfc:anvil/bronze_helmet',
    family: 'helmet',
    metal: 'bronze',
    group: 'armor',
  })
  return d
}

test('a family resolves to its recipe in the browsed metal', () => {
  expect(resolveSelection(twoMetals(), 'family:helmet', 'bronze')?.id).toBe('tfc:anvil/bronze_helmet')
})

test('a family the browsed metal does not make resolves to nothing, not to another metal', () => {
  expect(resolveSelection(twoMetals(), 'family:helmet', 'copper')).toBeNull()
})
