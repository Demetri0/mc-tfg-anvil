import { sizesOf } from './matchers'
import { page } from 'vitest/browser'

/** nodes a test adds to <body>: removed before setup.ts checks that the App left nothing there */
const made: Element[] = []
afterEach(() => {
  for (const el of made.splice(0)) el.remove()
})

const box = (style: string) => {
  const el = document.createElement('button')
  el.style.cssText = `position:fixed;margin:0;padding:0;border:0;${style}`
  el.setAttribute('aria-label', `box ${made.length}`)
  document.body.append(el)
  made.push(el)
  return page.getByRole('button', { name: el.getAttribute('aria-label')!, exact: true })
}

test('toBeTouchSized passes at 44 px and fails at 43 px', async () => {
  await expect.element(box('width:44px;height:44px')).toBeTouchSized()
  await expect.element(box('width:43px;height:44px')).not.toBeTouchSized()
})

test('toOverlap and toStartBelow compare two boxes', async () => {
  const a = box('top:0;left:0;width:50px;height:50px')
  const b = box('top:50px;left:0;width:50px;height:50px')
  const c = box('top:58px;left:60px;width:50px;height:50px')
  await expect.element(b).not.toOverlap(a)
  await expect.element(b).toStartBelow(a)
  await expect.element(c).toStartBelow(a, 8)
  await expect.element(c).not.toStartBelow(a, 7)
})

test('toEndInVisualViewport compares the bottom edge with the visual viewport height', async () => {
  const h = window.visualViewport!.height
  await expect.element(box(`top:${h - 30}px;left:0;width:10px;height:20px`)).toEndInVisualViewport()
  await expect.element(box(`top:${h - 10}px;left:0;width:10px;height:20px`)).not.toEndInVisualViewport()
})

// Regression: a shifted visual viewport rejected boxes above its visible bottom.
test('toEndInVisualViewport includes the visual viewport offset', async () => {
  vi.stubGlobal('visualViewport', { offsetTop: 100, height: 200 })
  await expect.element(box('top:270px;left:0;width:10px;height:20px')).toEndInVisualViewport()
  await expect.element(box('top:291px;left:0;width:10px;height:20px')).not.toEndInVisualViewport()
})

test('toLieInside keeps a margin', async () => {
  const outer = box('top:0;left:0;width:100px;height:100px')
  await expect.element(box('top:10px;left:10px;width:80px;height:20px')).toLieInside(outer, { right: 8 })
  await expect.element(box('top:10px;left:10px;width:85px;height:20px')).not.toLieInside(outer, { right: 8 })
})

// Regression: an absent element passed a negated layout assertion.
test.each([
  [
    'toHaveEdgeAt',
    (x: unknown) => expect(x).toHaveEdgeAt('top', 58, 0),
    (x: unknown) => expect(x).not.toHaveEdgeAt('top', 58, 0),
  ],
  [
    'toHaveSameSize',
    (x: unknown) => expect(x).toHaveSameSize([], 0),
    (x: unknown) => expect(x).not.toHaveSameSize([], 0),
  ],
  [
    'toHaveContentFit',
    (x: unknown) => expect(x).toHaveContentFit(),
    (x: unknown) => expect(x).not.toHaveContentFit(),
  ],
  [
    'toHaveHorizontalGap',
    (x: unknown) => expect(x).toHaveHorizontalGap([], 6),
    (x: unknown) => expect(x).not.toHaveHorizontalGap([], 6),
  ],
  [
    'toBeTouchSized',
    (x: unknown) => expect(x).toBeTouchSized(),
    (x: unknown) => expect(x).not.toBeTouchSized(),
  ],
  [
    'toBeWiderThan',
    (x: unknown) => expect(x).toBeWiderThan(10),
    (x: unknown) => expect(x).not.toBeWiderThan(10),
  ],
  [
    'toHaveNoHorizontalOverflow',
    (x: unknown) => expect(x).toHaveNoHorizontalOverflow(),
    (x: unknown) => expect(x).not.toHaveNoHorizontalOverflow(),
  ],
  ['toLieInside', (x: unknown) => expect(x).toLieInside([]), (x: unknown) => expect(x).not.toLieInside([])],
  ['toOverlap', (x: unknown) => expect(x).toOverlap([]), (x: unknown) => expect(x).not.toOverlap([])],
  [
    'toStartBelow',
    (x: unknown) => expect(x).toStartBelow([]),
    (x: unknown) => expect(x).not.toStartBelow([]),
  ],
] as const)('%s rejects an empty received target in both forms', (matcher, positive, negative) => {
  const missing = page.getByRole('button', { name: 'nothing has this name' })
  for (const target of [missing, []]) {
    expect(() => negative(target), matcher).toThrow(`${matcher}: received locator matched no element`)
    expect(() => positive(target), matcher).toThrow(`${matcher}: received locator matched no element`)
  }
})

// Regression: an absent comparison element passed a negated layout assertion.
test.each(['toLieInside', 'toOverlap', 'toStartBelow'] as const)(
  '%s rejects an empty comparison target in both forms',
  (matcher) => {
    const el = box('width:50px;height:50px').element()
    const missing = page.getByRole('button', { name: 'nothing has this name' })
    for (const other of [missing, []]) {
      expect(() => expect(el).not[matcher](other), matcher).toThrow(
        `${matcher}: other locator matched no element`,
      )
      expect(() => expect(el)[matcher](other), matcher).toThrow(
        `${matcher}: other locator matched no element`,
      )
    }
  },
)

test('toBeWiderThan passes above the width and fails at it', async () => {
  const el = box('width:151px;height:10px')
  await expect.element(el).toBeWiderThan(150)
  await expect.element(el).not.toBeWiderThan(151)
})

test('toHaveEdgeAt passes within the tolerance and fails beyond it', async () => {
  const el = box('top:58.5px;width:50px;height:50px')
  await expect.element(el).toHaveEdgeAt('top', 58, 0.5)
  await expect.element(el).not.toHaveEdgeAt('top', 58, 0.4)
})

test('toHaveSameSize compares width and height within the tolerance', async () => {
  const reference = box('width:50px;height:60px')
  await expect.element(box('width:50.5px;height:60.5px')).toHaveSameSize(reference, 0.5)
  await expect.element(box('width:51px;height:60px')).not.toHaveSameSize(reference, 0.5)
  await expect.element(box('width:50px;height:61px')).not.toHaveSameSize(reference, 0.5)
  const before = sizesOf(reference)
  await expect.element(reference).toHaveSameSize(before, 0)
  await expect.element(box('width:51px;height:60px')).not.toHaveSameSize(before, 0)
})

test('toHaveContentFit checks both scroll dimensions', async () => {
  const fits = box('width:50px;height:50px;overflow:auto')
  const tall = box('width:50px;height:50px;overflow:auto')
  const wide = box('width:50px;height:50px;overflow:auto')
  const vertical = document.createElement('div')
  vertical.style.height = '80px'
  tall.element().append(vertical)
  const horizontal = document.createElement('div')
  horizontal.style.width = '80px'
  wide.element().append(horizontal)
  await expect.element(fits).toHaveContentFit()
  await expect.element(tall).not.toHaveContentFit()
  await expect.element(wide).not.toHaveContentFit()
  await expect.element(tall).toHaveContentFit(30)
})

test('toHaveHorizontalGap passes at the minimum and fails below it', async () => {
  const left = box('left:10px;width:50px;height:50px')
  const right = box('left:66px;width:50px;height:50px')
  await expect.element(right).toHaveHorizontalGap(left, 6)
  await expect.element(right).not.toHaveHorizontalGap(left, 7)
})

// Regression: absent comparison targets must fail even in negated assertions.
test.each(['toHaveSameSize', 'toHaveHorizontalGap'] as const)(
  '%s rejects an empty comparison target in both forms',
  (matcher) => {
    const el = box('width:50px;height:50px').element()
    const missing = page.getByRole('button', { name: 'nothing has this name' })
    for (const other of [missing, []]) {
      expect(() => expect(el)[matcher](other, 0)).toThrow(`${matcher}: other locator matched no element`)
      expect(() => expect(el).not[matcher](other, 0)).toThrow(`${matcher}: other locator matched no element`)
    }
  },
)
