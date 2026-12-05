import { parseSeed } from '../../../src/lib/core/seed'

/** Reference Java String.hashCode over UTF-16 code units. */
function javaHash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}

test.each([
  [' 123 ', 123n, false],
  ['+123', 123n, false],
  ['-7347267541319917241', -7347267541319917241n, false],
  ['9223372036854775807', 9223372036854775807n, false],
  ['-9223372036854775808', -9223372036854775808n, false],
  ['9223372036854775808', BigInt(javaHash('9223372036854775808')), true],
  ['TFGM1', BigInt(javaHash('TFGM1')), true],
  ['наковальня', BigInt(javaHash('наковальня')), true],
])('parseSeed(%j)', (input, value, fromText) => {
  expect(parseSeed(input)).toEqual({ value, fromText })
})

test('an empty seed is invalid', () => {
  expect(parseSeed('')).toBeNull()
  expect(parseSeed('   ')).toBeNull()
})

test('text seeds are trimmed before hashing', () => {
  expect(parseSeed('  TFGM1 ')).toEqual(parseSeed('TFGM1'))
})
