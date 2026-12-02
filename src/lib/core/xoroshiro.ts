/** Xoroshiro128++ exactly as Minecraft's XoroshiroRandomSource (1.20.1), on 64-bit BigInt arithmetic. */

const M64 = (1n << 64n) - 1n
const u64 = (x: bigint): bigint => x & M64
const rotl = (x: bigint, k: number): bigint => u64((x << BigInt(k)) | (x >> BigInt(64 - k)))

/** Stafford variant 13 mixer, as in RandomSupport.mixStafford13. */
const mix13 = (z: bigint): bigint => {
  z = u64((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n)
  z = u64((z ^ (z >> 27n)) * 0x94d049bb133111ebn)
  return z ^ (z >> 31n)
}

export class Xoroshiro {
  private lo: bigint
  private hi: bigint

  constructor(lo: bigint, hi: bigint) {
    if (lo === 0n && hi === 0n) {
      lo = 0x9e3779b97f4a7c15n
      hi = 0x6a09e667f3bcc909n
    }
    this.lo = u64(lo)
    this.hi = u64(hi)
  }

  /** `new XoroshiroRandomSource(seed)`: RandomSupport.upgradeSeedTo128bit then mixStafford13. */
  static fromSeed(seed: bigint): Xoroshiro {
    const lo = u64(seed ^ 0x6a09e667f3bcc909n)
    const hi = u64(lo + 0x9e3779b97f4a7c15n)
    return new Xoroshiro(mix13(lo), mix13(hi))
  }

  nextLong(): bigint {
    const l = this.lo
    let m = this.hi
    const n = u64(rotl(u64(l + m), 17) + l)
    m ^= l
    this.lo = rotl(l, 49) ^ m ^ u64(m << 21n)
    this.hi = rotl(m, 28)
    return n
  }

  private nextInt32(): bigint {
    return this.nextLong() & 0xffffffffn
  }

  /** `nextInt(bound)`: Lemire's method, as in XoroshiroRandomSource.nextInt(int). */
  nextBound(bound: number): number {
    const b = BigInt(bound)
    let m = this.nextInt32() * b
    let low = m & 0xffffffffn
    if (low < b) {
      const t = BigInt((-bound >>> 0) % bound)
      while (low < t) {
        m = this.nextInt32() * b
        low = m & 0xffffffffn
      }
    }
    return Number(m >> 32n)
  }
}
