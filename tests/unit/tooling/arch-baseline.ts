/**
 * The completed architecture migration's zero baseline (spec 4.3). FROZEN and KNOWN_EDGES stay empty;
 * suppressions.test.ts locks them and the absence of eslint-suppressions.json. Fix a violation's design,
 * never add a baseline entry or frozen imported value name.
 */

/** No architecture findings may be frozen again. */
export const FROZEN: Readonly<Record<string, never>> = {}

/**
 * The arch/layers findings as file → file value edges, read by architecture.test.ts without ESLint (G1b). It stays
 * empty: every forbidden edge fails G1b.
 */
export const KNOWN_EDGES: Readonly<Record<string, readonly string[]>> = {}
