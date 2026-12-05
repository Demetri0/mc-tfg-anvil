import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { md5 } from '../../../src/lib/core/md5'
import { computeTarget } from '../../../src/lib/core/target'

const dir = 'tests/fixtures/targets'

for (const f of readdirSync(dir)) {
  const seed = BigInt(f.match(/^seed_(-?\d+)\.txt$/)![1]!)
  test(`matches the game for seed ${seed}`, () => {
    const lines = readFileSync(`${dir}/${f}`, 'utf8').trim().split('\n')
    expect(lines.length).toBe(830)
    for (const line of lines) {
      const [id, t] = line.split(' ')
      expect(computeTarget(seed, id!), id).toBe(Number(t))
    }
  })
}

test('md5 of the empty string', () => {
  expect(Buffer.from(md5('')).toString('hex')).toBe('d41d8cd98f00b204e9800998ecf8427e')
})

test('md5 hashes utf-8 bytes', () => {
  expect(Buffer.from(md5('медь')).toString('hex')).toBe(createHash('md5').update('медь').digest('hex'))
})

test('md5 of a message longer than one block', () => {
  const s = 'tfc:anvil/'.repeat(20)
  expect(Buffer.from(md5(s)).toString('hex')).toBe(createHash('md5').update(s).digest('hex'))
})
