/** Per-world anvil target, as TFC's AnvilRecipe.computeTarget. */
import { md5 } from './md5'
import { Xoroshiro } from './xoroshiro'

const be64 = (b: Uint8Array, o: number): bigint => {
  let v = 0n
  for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(b[o + i]!)
  return v
}

/** target = 40 + Xoroshiro(seed).forkPositional().fromHashOf(recipeId).nextInt(74) */
export function computeTarget(seed: bigint, recipeId: string): number {
  const r = Xoroshiro.fromSeed(seed)
  const lo = r.nextLong()
  const hi = r.nextLong()
  const h = md5(recipeId)
  return 40 + new Xoroshiro(lo ^ be64(h, 0), hi ^ be64(h, 8)).nextBound(74)
}
