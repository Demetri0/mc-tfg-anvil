/**
 * The completed architecture migration's zero baseline (spec 4.3). FROZEN and KNOWN_EDGES stay empty;
 * suppressions.test.ts locks them and the absence of eslint-suppressions.json. Fix a violation's design,
 * never add a baseline entry or frozen imported value name.
 */

export type Phase = 'P1' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8' | 'P9'

export interface FrozenBreak {
  /** the inventory or review ids this break belongs to */
  readonly ids: string
  /** how many of the findings each phase removes; their sum is the frozen count */
  readonly phases: Readonly<Partial<Record<Phase, number>>>
}

/** file → arch rule → the frozen findings (eslint-suppressions.json must stay within these counts) */
export const FROZEN: Readonly<Record<string, Readonly<Record<string, FrozenBreak>>>> = {}

export const countOf = (b: FrozenBreak): number => Object.values(b.phases).reduce((sum, n) => sum + n, 0)

/**
 * The arch/layers findings as file → file value edges, read by architecture.test.ts without ESLint (G1b). It must
 * equal the forbidden edges of the source tree exactly: a fixed edge is deleted here, a new one fails.
 * Each edge freezes its original imported value names too; adding a name (even aliased) fails G1b.
 */
export const KNOWN_EDGES: Readonly<Record<string, readonly string[]>> = {}
