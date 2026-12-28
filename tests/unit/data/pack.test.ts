import { packNote } from '../../../src/lib/data/view/pack'

test('pack notes claim latest only when the release confirms it', () => {
  expect(packNote('0.13.21', null)).toBe('unknown')
  expect(packNote(undefined, '0.13.21')).toBe('unknown')
  expect(packNote('0.13.21', '0.13.21')).toBe('latest')
  expect(packNote('0.13.21', '0.13.19')).toBe('latest')
  expect(packNote('0.13.21', '0.13.22')).toBe('newer')
})
