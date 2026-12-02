/** World seed text → 64-bit seed, the way Minecraft's world creation screen reads it. */

export type ParsedSeed = { value: bigint; fromText: boolean }

const MIN = -(1n << 63n)
const MAX = (1n << 63n) - 1n

/** Java String.hashCode over UTF-16 code units. */
function javaStringHash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}

/** Trim; a decimal long (Java Long.parseLong, sign allowed) is used as is, anything else is hashed. */
export function parseSeed(input: string): ParsedSeed | null {
  const s = input.trim()
  if (!s) return null
  if (/^[+-]?\d+$/.test(s)) {
    const v = BigInt(s)
    if (v >= MIN && v <= MAX) return { value: v, fromText: false }
  }
  return { value: BigInt(javaStringHash(s)), fromText: true }
}
