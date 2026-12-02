/** MD5 (RFC 1321) over the UTF-8 bytes of a string. Used by Minecraft's `fromHashOf`. */

const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0)

export function md5(text: string): Uint8Array {
  const msg = new TextEncoder().encode(text)
  const len = msg.length
  const n = (((len + 8) >> 6) + 1) * 16
  const w = new Int32Array(n)
  for (let i = 0; i < len; i++) w[i >> 2]! |= msg[i]! << ((i % 4) * 8)
  w[len >> 2]! |= 0x80 << ((len % 4) * 8)
  w[n - 2] = len * 8
  let a0 = 0x67452301
  let b0 = 0xefcdab89 | 0
  let c0 = 0x98badcfe | 0
  let d0 = 0x10325476
  for (let o = 0; o < n; o += 16) {
    let A = a0
    let B = b0
    let C = c0
    let D = d0
    for (let i = 0; i < 64; i++) {
      let F: number
      let g: number
      if (i < 16) {
        F = (B & C) | (~B & D)
        g = i
      } else if (i < 32) {
        F = (D & B) | (~D & C)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        F = B ^ C ^ D
        g = (3 * i + 5) % 16
      } else {
        F = C ^ (B | ~D)
        g = (7 * i) % 16
      }
      const s = S[(i >> 4) * 4 + (i % 4)]!
      const x = (A + F + K[i]! + w[o + g]!) | 0
      A = D
      D = C
      C = B
      B = (B + ((x << s) | (x >>> (32 - s)))) | 0
    }
    a0 = (a0 + A) | 0
    b0 = (b0 + B) | 0
    c0 = (c0 + C) | 0
    d0 = (d0 + D) | 0
  }
  const out = new Uint8Array(16)
  ;[a0, b0, c0, d0].forEach((v, i) => {
    for (let k = 0; k < 4; k++) out[i * 4 + k] = (v >>> (8 * k)) & 255
  })
  return out
}
