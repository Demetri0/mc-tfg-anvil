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
  'src/App.svelte': {
    'arch/no-raw-ui': { ids: 'M15 F7', phases: { P5: 3 } },
    'arch/state-writers': { ids: 'M15 F7 (setChain)', phases: { P5: 1 } },
  },
  'src/routes/Calculator.svelte': {
    'arch/layers': {
      ids: 'names (P1); M14 F7 share, M5 chain-view, M16 select (P5); M3 prefs (P7)',
      phases: { P1: 1, P5: 3, P7: 1 },
    },
    'arch/no-raw-ui': { ids: 'M16 F6', phases: { P3: 13 } },
    'arch/state-writers': { ids: 'M14 M15 F7', phases: { P5: 3 } },
    'arch/one-address-writer': { ids: 'M14 F7', phases: { P5: 1 } },
    'arch/decode-in-select': { ids: 'M16 F6', phases: { P3: 1 } },
    'arch/no-ui-as-game-name': { ids: 'M5', phases: { P3: 2 } },
    'arch/no-dataset-scan': { ids: 'M5 F8', phases: { P5: 1 } },
    'arch/app-only-dom': { ids: 'M5 (document.title)', phases: { P6: 2 } },
  },
  'src/routes/Welcome.svelte': {
    'arch/layers': { ids: 'M4 core/seed', phases: { P8: 1 } },
  },
  'src/lib/components/ChainCard.svelte': {
    'arch/layers': {
      ids: 'names (P1); M18 F8 chain-view, select, target, rules, solver (P4)',
      phases: { P1: 1, P4: 5 },
    },
    'arch/no-dataset-read': { ids: 'M18 F8', phases: { P4: 5 } },
  },
  'src/lib/components/ForgeStep.svelte': {
    'arch/layers': { ids: 'names (P1); M4 solver (P4)', phases: { P1: 1, P4: 1 } },
  },
  'src/lib/components/StepDetails.svelte': {
    'arch/layers': { ids: 'names (P1); M4 rules, solver, steps (P4)', phases: { P1: 1, P4: 3 } },
    'arch/no-dataset-read': { ids: 'M7 M23 F12', phases: { P4: 2 } },
  },
  'src/lib/components/WeldStep.svelte': {
    'arch/layers': { ids: 'names', phases: { P1: 1 } },
    'arch/no-dataset-read': { ids: 'M23 F12', phases: { P4: 1 } },
  },
  'src/lib/components/PlanChips.svelte': {
    'arch/layers': { ids: 'M4 core/steps', phases: { P4: 1 } },
    'arch/no-dataset-read': { ids: 'M7', phases: { P4: 1 } },
  },
  'src/lib/components/RuleList.svelte': {
    'arch/layers': { ids: 'M4 core/rules', phases: { P4: 1 } },
  },
  'src/lib/components/AnvilRuler.svelte': {
    'arch/layers': { ids: 'M4 core/steps', phases: { P4: 1 } },
  },
  'src/lib/components/ruler/RulerSimple.svelte': {
    'arch/layers': { ids: 'M4 core/steps', phases: { P4: 1 } },
  },
  'src/lib/components/ruler/RulerStandard.svelte': {
    'arch/layers': { ids: 'M4 core/steps', phases: { P4: 1 } },
  },
  'src/lib/components/Icon.svelte': {
    'arch/no-dataset-read': { ids: 'M7 (atlas)', phases: { P4: 1 } },
  },
  'src/lib/components/Header.svelte': {
    'arch/no-dataset-read': { ids: 'M7 (packVersion)', phases: { P4: 2 } },
  },
  'src/lib/components/HeatScale.svelte': {
    'arch/layers': { ids: 'M8 (deleted)', phases: { P1: 1 } },
  },
  'src/lib/components/MetalNav.svelte': {
    'arch/layers': { ids: 'names (P1); M6 M21 F11 select, prefs (P7)', phases: { P1: 1, P7: 2 } },
    'arch/no-raw-ui': { ids: 'M16 F6', phases: { P3: 4 } },
    'arch/state-writers': { ids: 'M17 F7', phases: { P5: 3 } },
    'arch/decode-in-select': { ids: 'M16 F6', phases: { P3: 3 } },
  },
  'src/lib/components/RecipePicker.svelte': {
    'arch/layers': { ids: 'names (P1); M1 M21 F11 entries, select, prefs (P7)', phases: { P1: 1, P7: 3 } },
    'arch/no-raw-ui': { ids: 'M16 F6', phases: { P3: 4 } },
    'arch/state-writers': { ids: 'M17 F7', phases: { P5: 1 } },
    'arch/decode-in-select': { ids: 'M16 F6', phases: { P3: 2 } },
    'arch/no-dataset-scan': { ids: 'M1 M23 F12', phases: { P7: 2 } },
  },
  'src/lib/components/SearchBox.svelte': {
    'arch/layers': {
      ids: 'names (P1); M2 select (P5); M2 M3 entries, prefs (P7)',
      phases: { P1: 1, P5: 1, P7: 2 },
    },
    'arch/no-raw-ui': { ids: 'M16 F6', phases: { P3: 2 } },
    'arch/state-writers': { ids: 'M2 M17 F7', phases: { P5: 2 } },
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
  'src/lib/state/seed-label.ts': {
    'arch/layers': { ids: 'M25 F14 paraglide', phases: { P1: 1 } },
  },
  'src/lib/state/links.ts': {
    'arch/state-writers': { ids: 'M11 M17 F7 (setUi ×3, setChain, .unavailable = ×2)', phases: { P5: 6 } },
    'arch/decode-in-select': { ids: 'M16 F6', phases: { P3: 2 } },
  },
  'src/lib/data/entries.ts': {
    'arch/one-tokeniser': { ids: 'M12 M20 F10', phases: { P1: 6 } },
    'arch/decode-in-select': { ids: 'M16 F6 (template literals)', phases: { P3: 5 } },
  },
}

export const countOf = (b: FrozenBreak): number => Object.values(b.phases).reduce((sum, n) => sum + n, 0)

/**
 * The arch/layers findings as file → file value edges, read by architecture.test.ts without ESLint (G1b). It must
 * equal the forbidden edges of the source tree exactly: a fixed edge is deleted here, a new one fails.
 */
export const KNOWN_EDGES: readonly string[] = [
  'src/lib/components/AnvilRuler.svelte -> src/lib/core/steps.ts',
  'src/lib/components/ChainCard.svelte -> src/lib/core/rules.ts',
  'src/lib/components/ChainCard.svelte -> src/lib/core/solver.ts',
  'src/lib/components/ChainCard.svelte -> src/lib/core/target.ts',
  'src/lib/components/ChainCard.svelte -> src/lib/data/chain-view.ts',
  'src/lib/components/ChainCard.svelte -> src/lib/data/schema.ts',
  'src/lib/components/ChainCard.svelte -> src/lib/data/select.ts',
  'src/lib/components/CustomRecipe.svelte -> src/lib/core/ids.ts',
  'src/lib/components/CustomRecipe.svelte -> src/lib/core/rules.ts',
  'src/lib/components/ForgeStep.svelte -> src/lib/core/solver.ts',
  'src/lib/components/ForgeStep.svelte -> src/lib/data/schema.ts',
  'src/lib/components/HeatScale.svelte -> src/lib/core/steps.ts',
  'src/lib/components/MenuDrawer.svelte -> src/lib/core/seed.ts',
  'src/lib/components/MenuDrawer.svelte -> src/lib/theme.ts',
  'src/lib/components/MetalNav.svelte -> src/lib/data/schema.ts',
  'src/lib/components/MetalNav.svelte -> src/lib/data/select.ts',
  'src/lib/components/MetalNav.svelte -> src/lib/prefs.ts',
  'src/lib/components/PackSwitch.svelte -> src/lib/core/semver.ts',
  'src/lib/components/PlanChips.svelte -> src/lib/core/steps.ts',
  'src/lib/components/RecipePicker.svelte -> src/lib/data/entries.ts',
  'src/lib/components/RecipePicker.svelte -> src/lib/data/schema.ts',
  'src/lib/components/RecipePicker.svelte -> src/lib/data/select.ts',
  'src/lib/components/RecipePicker.svelte -> src/lib/prefs.ts',
  'src/lib/components/RuleList.svelte -> src/lib/core/rules.ts',
  'src/lib/components/SearchBox.svelte -> src/lib/data/entries.ts',
  'src/lib/components/SearchBox.svelte -> src/lib/data/schema.ts',
  'src/lib/components/SearchBox.svelte -> src/lib/data/select.ts',
  'src/lib/components/SearchBox.svelte -> src/lib/prefs.ts',
  'src/lib/components/StepDetails.svelte -> src/lib/core/rules.ts',
  'src/lib/components/StepDetails.svelte -> src/lib/core/solver.ts',
  'src/lib/components/StepDetails.svelte -> src/lib/core/steps.ts',
  'src/lib/components/StepDetails.svelte -> src/lib/data/schema.ts',
  'src/lib/components/WeldStep.svelte -> src/lib/data/schema.ts',
  'src/lib/components/ruler/RulerSimple.svelte -> src/lib/core/steps.ts',
  'src/lib/components/ruler/RulerStandard.svelte -> src/lib/core/steps.ts',
  'src/lib/state/seed-label.ts -> src/lib/paraglide/messages.js',
  'src/routes/Calculator.svelte -> src/lib/data/chain-view.ts',
  'src/routes/Calculator.svelte -> src/lib/data/schema.ts',
  'src/routes/Calculator.svelte -> src/lib/data/select.ts',
  'src/routes/Calculator.svelte -> src/lib/prefs.ts',
  'src/routes/Calculator.svelte -> src/lib/share.ts',
  'src/routes/Welcome.svelte -> src/lib/core/seed.ts',
]
