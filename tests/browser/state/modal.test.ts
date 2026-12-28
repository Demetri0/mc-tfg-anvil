import { createModalState } from '../../../src/lib/state/modal.svelte'

test('modal presence stays open until every drawer has left', async () => {
  const modal = createModalState()
  expect(modal.open).toBe(false)
  const leaveMenu = modal.enter()
  const leaveDrawer = modal.enter()
  await expect.poll(() => modal.open).toBe(true)
  leaveMenu()
  await expect.poll(() => modal.open).toBe(true)
  leaveDrawer()
  await expect.poll(() => modal.open).toBe(false)
})

test('leaving the same modal twice cannot close another modal', async () => {
  const modal = createModalState()
  const leave = modal.enter()
  leave()
  const leaveOther = modal.enter()
  leave()
  await expect.poll(() => modal.open).toBe(true)
  leaveOther()
  await expect.poll(() => modal.open).toBe(false)
})

test('modal presence belongs to its app', async () => {
  const first = createModalState()
  const second = createModalState()
  const leave = first.enter()
  await expect.poll(() => second.open).toBe(false)
  leave()
})
