import { checkCustom, slotsOf } from '../../../src/lib/data/view/custom'
import { minimalDataset } from '../../fixtures/datasets'

test('rule slots use complete parsed rules and always have three places', () => {
  expect(slotsOf(['hit_second_last', 'draw_wrong'])).toEqual([
    { type: 'hit', order: 'second_last' },
    { type: '', order: 'last' },
    { type: '', order: 'last' },
  ])
})
test('custom recipes reject invalid and known ids and trim a new id', () => {
  const d = minimalDataset()
  expect(checkCustom(d, 'invalid', slotsOf([]))).toEqual({ kind: 'invalid' })
  expect(checkCustom(d, ` ${d.recipes[0]!.id} `, slotsOf([]))).toEqual({
    kind: 'known',
    goalId: d.recipes[0]!.id,
  })
  expect(checkCustom(d, ' test:custom ', slotsOf(['hit_last']))).toEqual({
    kind: 'ok',
    custom: { id: 'test:custom', rules: ['hit_last'] },
  })
})
