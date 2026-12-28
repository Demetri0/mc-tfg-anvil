import { createRouter } from '../../../src/lib/state/router.svelte'

test('opening welcome pushes one entry and leaving returns to the app entry', async () => {
  history.replaceState(null, '', '#/m/copper?seed=1')
  const router = createRouter()
  const push = vi.spyOn(history, 'pushState')
  router.navigate('welcome')
  await expect.poll(() => router.name).toBe('welcome')
  await expect.poll(() => push.mock.calls.length).toBe(1)
  router.navigate('calculator')
  await expect.poll(() => location.hash).toBe('#/m/copper?seed=1')
  router.sync()
  await expect.poll(() => router.name).toBe('calculator')
})
