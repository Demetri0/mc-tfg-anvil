/** Replace window.localStorage for one test. */
export function setLocalStorage(value: Storage | (() => never)) {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get: typeof value === 'function' ? value : () => value,
  })
}

export class MemoryStorage implements Storage {
  private m = new Map<string, string>()
  get length() {
    return this.m.size
  }
  clear() {
    this.m.clear()
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v))
  }
  keys() {
    return [...this.m.keys()]
  }
}
