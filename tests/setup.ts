import '@testing-library/jest-dom/vitest'

// jsdom has no matchMedia: behave like a desktop browser (no media query matches).
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// jsdom has no Web Animations API, which Svelte transitions use: finish every animation at once.
if (!Element.prototype.animate) {
  Element.prototype.animate = function () {
    const a = {
      onfinish: null as null | (() => void),
      oncancel: null,
      currentTime: 0,
      playState: 'finished',
      cancel() {},
      finish() {},
      pause() {},
      play() {},
      finished: Promise.resolve(),
    }
    setTimeout(() => a.onfinish?.())
    return a as unknown as Animation
  }
}
