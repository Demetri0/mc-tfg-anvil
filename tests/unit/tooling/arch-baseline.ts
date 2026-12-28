/**
 * The architecture breaks that existed when the guards were installed (Phase 0), frozen. They may only shrink.
 *
 * Spec: docs/superpowers/specs/2026-12-29-target-architecture.md, 4.3 (the ratchet) and 5.1 (this table).
 * Ids: M<n> = inventory.md §3, F<n> = docs/superpowers/specs/2026-12-28-architecture-review.md, "names" = the
 * data/view/names.ts facade of spec 2.3 (value imports of schema.ts). Phases are the migration phases of spec 5.
 *
 * When a phase fixes a break: `npx eslint src --prune-suppressions`, then delete or lower the same entry here (and
 * its KNOWN_EDGES lines for arch/layers). Never add an entry, raise a count or move one to another file:
 * suppressions.test.ts fails, on purpose. If a guard blocks a needed change, change the design or ask the owner.
 */

export type Phase = 'P1' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8' | 'P9'

export interface FrozenBreak {
  /** the inventory or review ids this break belongs to */
  readonly ids: string
  /** how many of the findings each phase removes; their sum is the frozen count */
  readonly phases: Readonly<Partial<Record<Phase, number>>>
}

/** file → arch rule → the frozen findings (eslint-suppressions.json must stay within these counts) */
export const FROZEN: Readonly<Record<string, Readonly<Record<string, FrozenBreak>>>> = {
  'src/routes/Calculator.svelte': {
    'arch/layers': {
      ids: 'M3 prefs (P7)',
      phases: { P7: 1 },
    },
    'arch/app-only-dom': { ids: 'M5 (document.title)', phases: { P6: 2 } },
  },
  'src/routes/Welcome.svelte': {
    'arch/layers': { ids: 'M4 core/seed', phases: { P8: 1 } },
  },
  'src/lib/components/MetalNav.svelte': {
    'arch/layers': { ids: 'M6 M21 F11 select, prefs (P7)', phases: { P7: 2 } },
  },
  'src/lib/components/RecipePicker.svelte': {
    'arch/layers': { ids: 'M1 M21 F11 entries, select, prefs (P7)', phases: { P7: 3 } },
    'arch/no-dataset-scan': { ids: 'M1 M23 F12', phases: { P7: 2 } },
  },
  'src/lib/components/SearchBox.svelte': {
    'arch/layers': {
      ids: 'M2 M3 entries, prefs (P7)',
      phases: { P7: 2 },
    },
    'arch/no-dataset-scan': { ids: 'M2 M23 F12', phases: { P7: 1 } },
    'arch/no-document-query': { ids: 'M9', phases: { P9: 1 } },
  },
  'src/lib/components/CustomRecipe.svelte': {
    'arch/layers': { ids: 'M4 core/ids, core/rules', phases: { P8: 2 } },
  },
  'src/lib/components/PackSwitch.svelte': {
    'arch/layers': { ids: 'M4 core/semver', phases: { P8: 1 } },
  },
  'src/lib/components/MenuDrawer.svelte': {
    'arch/layers': { ids: 'M3 theme (P7); M4 core/seed (P8)', phases: { P7: 1, P8: 1 } },
    'arch/no-document-query': { ids: 'M9', phases: { P9: 1 } },
  },
  'src/lib/components/SideDrawer.svelte': {
    'arch/app-only-dom': { ids: 'M9 (inert)', phases: { P9: 2 } },
  },
}

export const countOf = (b: FrozenBreak): number => Object.values(b.phases).reduce((sum, n) => sum + n, 0)

/**
 * The arch/layers findings as file → file value edges, read by architecture.test.ts without ESLint (G1b). It must
 * equal the forbidden edges of the source tree exactly: a fixed edge is deleted here, a new one fails.
 * Each edge freezes its original imported value names too; adding a name (even aliased) fails G1b.
 */
export const KNOWN_EDGES: Readonly<Record<string, readonly string[]>> = {
  'src/lib/components/CustomRecipe.svelte -> src/lib/core/ids.ts': ['isRecipeId'],
  'src/lib/components/CustomRecipe.svelte -> src/lib/core/rules.ts': ['RULE_ORDERS', 'RULE_TYPES'],
  'src/lib/components/MenuDrawer.svelte -> src/lib/core/seed.ts': ['parseSeed'],
  'src/lib/components/MenuDrawer.svelte -> src/lib/theme.ts': ['getTheme', 'setTheme'],
  'src/lib/components/MetalNav.svelte -> src/lib/data/select.ts': [
    'browseMetals',
    'favouriteGoals',
    'goalsOf',
    'mainMetals',
  ],
  'src/lib/components/MetalNav.svelte -> src/lib/prefs.ts': ['metalsMain'],
  'src/lib/components/PackSwitch.svelte -> src/lib/core/semver.ts': ['compareVersions'],
  'src/lib/components/RecipePicker.svelte -> src/lib/data/entries.ts': [
    'favouriteEntries',
    'groupEntries',
    'makingGoals',
  ],
  'src/lib/components/RecipePicker.svelte -> src/lib/data/select.ts': ['browseMetals', 'groupMetals'],
  'src/lib/components/RecipePicker.svelte -> src/lib/prefs.ts': ['favGrouped'],
  'src/lib/components/SearchBox.svelte -> src/lib/data/entries.ts': [
    'favouriteResults',
    'metalMatches',
    'relaxedSearch',
    'searchEntries',
    'searchResults',
  ],
  'src/lib/components/SearchBox.svelte -> src/lib/prefs.ts': ['recentGoals'],
  'src/routes/Calculator.svelte -> src/lib/prefs.ts': ['recentGoals'],
  'src/routes/Welcome.svelte -> src/lib/core/seed.ts': ['parseSeed'],
}
