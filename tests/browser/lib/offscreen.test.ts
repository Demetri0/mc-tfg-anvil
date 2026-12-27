import { watchScrolledAbove } from '../../../src/lib/offscreen'

let space: HTMLDivElement
let stop: () => void

afterEach(() => {
  stop?.()
  space?.remove()
})

async function scrollTo(top: number) {
  window.scrollTo({ top, behavior: 'instant' })
  await expect.poll(() => window.scrollY).toBe(top)
}

test('a jump from below the viewport to above it updates the compact watcher', async () => {
  space = document.createElement('div')
  space.style.height = '4000px'
  const steps = document.createElement('div')
  steps.style.cssText = 'position: absolute; top: 1200px; height: 50px; width: 50px'
  space.append(steps)
  document.body.append(space)
  const changed = vi.fn()
  stop = watchScrolledAbove(steps, changed)
  // Wait for the native observer's initial non-intersecting sample below the
  // viewport before jumping straight to another non-intersecting position.
  await new Promise<void>((resolve) => {
    const observer = new IntersectionObserver(() => {
      observer.disconnect()
      resolve()
    })
    observer.observe(steps)
  })
  expect(changed).toHaveBeenLastCalledWith(false)
  await scrollTo(2000)
  await expect.poll(() => changed.mock.lastCall?.[0]).toBe(true)
  await scrollTo(0)
  await expect.poll(() => changed.mock.lastCall?.[0]).toBe(false)
})
