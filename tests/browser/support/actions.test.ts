import { page } from 'vitest/browser'
import { tabCycle } from './actions'

/** nodes a test adds to <body>: removed before setup.ts checks that the App left nothing there */
const made: Element[] = []
afterEach(() => {
  for (const el of made.splice(0)) el.remove()
})

function ring(html: string) {
  const root = document.createElement('div')
  root.innerHTML = html
  document.body.append(root)
  made.push(root)
  return page.elementLocator(root)
}

test('tabCycle walks a trapped ring forward and back to the start', async () => {
  const scope = ring('<button>a</button><button>b</button><button>c</button>')
  const trap = (e: KeyboardEvent) => {
    const els = [...scope.element().querySelectorAll('button')]
    if (e.key !== 'Tab') return
    const i = els.indexOf(document.activeElement as HTMLButtonElement)
    e.preventDefault()
    els[(i + (e.shiftKey ? els.length - 1 : 1)) % els.length]!.focus()
  }
  document.addEventListener('keydown', trap)
  onTestFinished(() => document.removeEventListener('keydown', trap))
  scope.element().querySelector('button')!.focus()
  expect((await tabCycle(scope)).map((e) => e.textContent)).toEqual(['b', 'c', 'a'])
  expect((await tabCycle(scope, { back: true })).map((e) => e.textContent)).toEqual(['c', 'b', 'a'])
})

test('tabCycle fails at the press that leaves the scope', async () => {
  const scope = ring('<button>a</button><button>b</button>')
  const outside = document.createElement('button')
  document.body.append(outside)
  made.push(outside)
  scope.element().querySelector('button')!.focus()
  await expect(tabCycle(scope)).rejects.toThrow('press 2 left the scope')
})

test('tabCycle fails when nothing is focused', async () => {
  const scope = ring('<button>a</button>')
  ;(document.activeElement as HTMLElement | null)?.blur()
  await expect(tabCycle(scope)).rejects.toThrow('nothing is focused')
})

test('tabCycle gives up after max presses', async () => {
  const scope = ring('<button>a</button><button>b</button><button>c</button>')
  scope.element().querySelector('button')!.focus()
  await expect(tabCycle(scope, { max: 1 })).rejects.toThrow('did not return')
})

// Regression: returning to an outside start was checked as leaving the scope.
test('tabCycle accepts the return to the start before checking the scope', async () => {
  const scope = ring('<button>inside</button>')
  const start = document.createElement('button')
  start.textContent = 'start'
  document.body.append(start)
  made.push(start)
  const outside = page.getByRole('button', { name: 'start' })
  await outside.click()
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return
    e.preventDefault()
    outside.element().focus()
  }
  document.addEventListener('keydown', trap)
  onTestFinished(() => document.removeEventListener('keydown', trap))
  expect(await tabCycle(scope)).toEqual([outside.element()])
})
