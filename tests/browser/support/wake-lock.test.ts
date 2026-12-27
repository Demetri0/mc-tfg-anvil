import { holdWakeLock } from '../../../src/lib/wake-lock'
import { settleWakeLock, wakeLock } from './wake-lock'

test('a granted lock counts as held until it is released', async () => {
  holdWakeLock(true)
  await expect.poll(() => wakeLock().held).toBe(true)
  await settleWakeLock()
  expect(wakeLock()).toMatchObject({ requests: 1, releases: 1, held: false })
})
