/** Dataset format v2 (spec §6.4): what every DataSource must produce. Validated with Zod on every load. */
import { z } from 'zod'
import { RECIPE_ID_RE } from '../core/ids'
import { parseRule } from '../core/rules'
import { STEP_IDS } from '../core/steps'

export const LOCALES = ['en', 'ru'] as const
export type Locale = (typeof LOCALES)[number]

export const GROUPS = ['tool', 'armor', 'part', 'other'] as const

const IconIndex = z.number().int().nonnegative()
export const LocalizedNameSchema = z.object({ en: z.string().min(1), ru: z.string().min(1).optional() })

const RuleString = z.string().refine((r) => parseRule(r) !== null, { message: 'unknown anvil rule' })

const RecipeSchema = z.object({
  id: z.string().regex(RECIPE_ID_RE),
  rules: z.array(RuleString).max(3),
  tier: z.number().int().nonnegative(),
  input: z.object({
    item: z.string().min(1),
    tag: z.string().min(1).optional(),
    name: LocalizedNameSchema,
    count: z.number().int().positive().optional(),
    /** the form of a metal material ("Ingot", "Double Ingot", "Plate"...) for short group headings */
    kind: LocalizedNameSchema.optional(),
    icon: IconIndex.optional(),
  }),
  output: z.object({
    item: z.string().min(1),
    name: LocalizedNameSchema,
    count: z.number().int().positive(),
    icon: IconIndex.optional(),
  }),
  family: z.string().min(1).optional(),
  metal: z.string().min(1).optional(),
  group: z.enum(GROUPS),
})

const WeldInputSchema = z.object({
  item: z.string().min(1),
  name: LocalizedNameSchema,
  icon: IconIndex.optional(),
  kind: LocalizedNameSchema.optional(),
})

export const WeldSchema = z.object({
  id: z.string().regex(RECIPE_ID_RE),
  inputs: z.tuple([WeldInputSchema, WeldInputSchema]),
  output: RecipeSchema.shape.output,
  tier: z.number().int().nonnegative(),
  family: z.string().min(1).optional(),
  metal: z.string().min(1).optional(),
  group: z.enum(GROUPS),
})

export const ItemSchema = z.object({
  name: LocalizedNameSchema,
  icon: IconIndex.optional(),
  metal: z.string().min(1).optional(),
  form: z.string().min(1).optional(),
  kind: LocalizedNameSchema.optional(),
})

const MetalSchema = z.object({
  key: z.string().min(1),
  name: LocalizedNameSchema,
  tier: z.number().int().nonnegative(),
  icon: IconIndex.optional(),
  /** one of the pack's main progression metals (the metal menu's "Main" mode) */
  main: z.literal(true).optional(),
  /** search words the metal is known by besides its name ("Железо" for cast iron); never shown */
  synonyms: z.array(z.string().min(1)).optional(),
})

const FamilySchema = z.object({
  key: z.string().min(1),
  name: LocalizedNameSchema,
  group: z.enum(GROUPS),
  /** search words the family is known by besides its game name: "Лампа" for "Недоделанный фонарь" */
  synonyms: z.array(z.string().min(1)).optional(),
})

export const DatasetSchema = z
  .object({
    schema: z.literal(2),
    packVersion: z.string().min(1),
    generatedAt: z.string().min(1),
    icons: z
      .object({
        atlas: z.string().min(1),
        cell: z.number().int().positive(),
        cols: z.number().int().positive(),
        rows: z.number().int().positive(),
      })
      .optional(),
    steps: z.partialRecord(z.enum(STEP_IDS), z.object({ icon: IconIndex.optional() })),
    /** the anvil a recipe of each tier needs at least, keyed by tier ("0".."9") */
    anvils: z
      .record(
        z.string().regex(/^\d+$/),
        z.object({ item: z.string().min(1), name: LocalizedNameSchema, icon: IconIndex.optional() }),
      )
      .optional(),
    metals: z.array(MetalSchema),
    families: z.array(FamilySchema),
    recipes: z.array(RecipeSchema),
    welds: z.array(WeldSchema),
    items: z.record(z.string().min(1), ItemSchema),
  })
  .superRefine((d, ctx) => {
    const families = new Set(d.families.map((f) => f.key))
    const metals = new Set(d.metals.map((m) => m.key))
    const issue = (message: string, path: (string | number)[]) => {
      ctx.addIssue({ code: 'custom', message: `${path.join('.')}: ${message}`, path })
    }
    const uniqueKeys = (entries: { key: string }[], collection: string) => {
      const seen = new Set<string>()
      entries.forEach(({ key }, i) => {
        if (seen.has(key)) issue(`duplicate key ${key}`, [collection, i, 'key'])
        seen.add(key)
      })
    }
    uniqueKeys(d.metals, 'metals')
    uniqueKeys(d.families, 'families')
    const ids = new Set<string>()
    const familyMetals = new Map<string, Set<string | undefined>>()
    const checkGoal = (goal: { id: string; family?: string; metal?: string }, path: (string | number)[]) => {
      if (ids.has(goal.id)) issue(`duplicate goal id ${goal.id}`, [...path, 'id'])
      ids.add(goal.id)
      if (goal.family) {
        const seen = familyMetals.get(goal.family) ?? new Set<string | undefined>()
        if (seen.has(goal.metal))
          issue(`duplicate goal for family ${goal.family} and metal ${goal.metal ?? '(none)'}`, [
            ...path,
            'family',
          ])
        seen.add(goal.metal)
        familyMetals.set(goal.family, seen)
      }
    }
    const checkItem = (item: string, path: (string | number)[]) => {
      if (!Object.hasOwn(d.items, item)) issue(`unknown item ${item}`, path)
    }
    const cells = d.icons ? d.icons.cols * d.icons.rows : 0
    const checkIcon = (icon: number | undefined, path: (string | number)[]) => {
      if (icon !== undefined && icon >= cells)
        ctx.addIssue({ code: 'custom', message: `icon ${icon} outside the atlas`, path })
    }
    d.recipes.forEach((r, i) => {
      checkGoal(r, ['recipes', i])
      checkItem(r.input.item, ['recipes', i, 'input', 'item'])
      checkItem(r.output.item, ['recipes', i, 'output', 'item'])
      if (r.family && !families.has(r.family))
        ctx.addIssue({
          code: 'custom',
          message: `unknown family ${r.family}`,
          path: ['recipes', i, 'family'],
        })
      if (r.metal && !metals.has(r.metal))
        ctx.addIssue({ code: 'custom', message: `unknown metal ${r.metal}`, path: ['recipes', i, 'metal'] })
      checkIcon(r.output.icon, ['recipes', i, 'output', 'icon'])
      checkIcon(r.input.icon, ['recipes', i, 'input', 'icon'])
    })
    d.welds.forEach((w, i) => {
      checkGoal(w, ['welds', i])
      w.inputs.forEach((input, j) => checkItem(input.item, ['welds', i, 'inputs', j, 'item']))
      checkItem(w.output.item, ['welds', i, 'output', 'item'])
      if (w.family && !families.has(w.family))
        ctx.addIssue({ code: 'custom', message: `unknown family ${w.family}`, path: ['welds', i, 'family'] })
      if (w.metal && !metals.has(w.metal))
        ctx.addIssue({ code: 'custom', message: `unknown metal ${w.metal}`, path: ['welds', i, 'metal'] })
      w.inputs.forEach((input, j) => checkIcon(input.icon, ['welds', i, 'inputs', j, 'icon']))
      checkIcon(w.output.icon, ['welds', i, 'output', 'icon'])
    })
    Object.entries(d.items).forEach(([id, item]) => {
      checkIcon(item.icon, ['items', id, 'icon'])
    })
    Object.entries(d.steps).forEach(([step, value]) => checkIcon(value.icon, ['steps', step, 'icon']))
    d.metals.forEach((m, i) => checkIcon(m.icon, ['metals', i, 'icon']))
    Object.entries(d.anvils ?? {}).forEach(([t, a]) => checkIcon(a.icon, ['anvils', t, 'icon']))
  })

export type Dataset = z.infer<typeof DatasetSchema>
export type Recipe = Dataset['recipes'][number]
export type Weld = Dataset['welds'][number]
export type Item = Dataset['items'][string]
export type Goal = Recipe | Weld

export const isWeld = (goal: Goal): goal is Weld => 'inputs' in goal
export type GoalInput = Recipe['input'] | Weld['inputs'][number]
/** The named inputs, without expanding a forging's input count. */
export const goalInputs = (goal: Goal): readonly GoalInput[] => (isWeld(goal) ? goal.inputs : [goal.input])
export type Family = Dataset['families'][number]
export type Metal = Dataset['metals'][number]
export type Group = (typeof GROUPS)[number]
export type LocalizedName = z.infer<typeof LocalizedNameSchema>

export const nameIn = (n: LocalizedName, locale: Locale): string => n[locale] ?? n.en

/** The English name to show in brackets after a translated one ("Топор (Axe Head)"); none in English. */
export const altName = (n: LocalizedName, locale: Locale): string | undefined =>
  locale !== 'en' && n[locale] && n[locale] !== n.en ? n.en : undefined

/** "Топор (Axe Head)" in Russian, "Axe Head" in English. */
export const withAlt = (n: LocalizedName, locale: Locale): string => {
  const alt = altName(n, locale)
  return alt ? `${nameIn(n, locale)} (${alt})` : nameIn(n, locale)
}
