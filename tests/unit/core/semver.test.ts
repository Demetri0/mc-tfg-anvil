import { compareVersions } from '../../../src/lib/core/semver'

test('versions compare by number, not as text', () => {
  expect(compareVersions('0.13.21', '0.13.9')).toBe(1)
  expect(compareVersions('0.13.19', '0.13.21')).toBe(-1)
  expect(compareVersions('0.13.21', '0.13.21')).toBe(0)
  expect(compareVersions('0.14', '0.13.21')).toBe(1)
  expect(compareVersions('0.13', '0.13.0')).toBe(0)
})
