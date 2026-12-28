/** Dataset names and icons for the pure crafting chain. */
import { chainTo, type ChainOptions } from '../core/chain'
import { LOCALES, nameIn, goalInputs, isWeld, type Dataset, type Goal, type LocalizedName } from './schema'
import { goalById, graphOf, producerOfGoal, metalByKey, siblingsOf } from './goals'
import { goalKey, type CardState } from './select'

export interface StepView {
  kind: 'forge' | 'weld'
  id: string
  rules: string[]
  name: LocalizedName | null
  icon?: number
  times: number
  made: number
  spare: number
  inputs: { name: LocalizedName; icon?: number; count: number }[]
  /** other producers of this step's output: what each is made from, its cost and output per run */
  options: { id: string; via: LocalizedName[]; forgings: number; perRun: number }[]
  /** the anvil tier the step needs; none for a custom recipe */
  tier?: number
  anvil?: { name: LocalizedName; icon?: number }
  isGoal: boolean
  /** a plate forged from a double ingot: machines make it from fewer ingots */
  plateHint: boolean
}
export interface ChainView {
  steps: StepView[]
  materials: Material[]
  welds: number
  forgings: number
  flux: number
}

/** What a goal is made from, by form where the input has one ("Double Ingot", "Plate + Plate") */
export const inputLabels = (g: Goal): LocalizedName[] => goalInputs(g).map((i) => i.kind ?? i.name)

/** A forging that turns a double ingot into a plate (a sheet item). */
export const plateFromDoubleIngot = (d: Dataset, g: Goal): boolean =>
  !isWeld(g) && d.items[g.input.item]?.form === 'double_ingot' && d.items[g.output.item]?.form === 'sheet'

/** A recipe that is not in the data (id and rules typed in): one forging, no materials. */
function customView(id: string, rules: string[], quantity: number): ChainView {
  const step: StepView = {
    kind: 'forge',
    id,
    rules,
    name: null,
    times: quantity,
    made: quantity,
    spare: 0,
    inputs: [],
    options: [],
    isGoal: true,
    plateHint: false,
  }
  return { steps: [step], materials: [], welds: 0, forgings: quantity, flux: 0 }
}

export function chainView(d: Dataset, goal: Goal, opts: ChainOptions): ChainView {
  const graph = graphOf(d)
  const chain = chainTo(graph, producerOfGoal(goal), opts)
  const goals = goalById(d)
  const steps = chain.steps.map((step): StepView => {
    const g = goals.get(step.producer.id)!
    const item = d.items[g.output.item]
    return {
      kind: step.producer.kind,
      id: g.id,
      rules: isWeld(g) ? [] : g.rules,
      // a bare form ("Ingot") names only items of the chain's own metal; high carbon steel keeps its full name
      name: (item?.metal && item.metal === goal.metal ? item.kind : undefined) ?? g.output.name,
      icon: g.output.icon ?? item?.icon,
      times: step.times,
      made: step.made,
      spare: step.spare,
      inputs: goalInputs(g).map((i) => ({
        name: i.name,
        count: 'count' in i ? (i.count ?? 1) : 1,
        icon: i.icon ?? d.items[i.item]?.icon,
      })),
      options: step.options.map((p) => {
        const alternative = goals.get(p.id)!
        // Price the actual demand, before this route's rounded spare output.
        const cost = chainTo(graph, p, { ...opts, quantity: step.made - step.spare })
        return {
          id: p.id,
          via: inputLabels(alternative),
          forgings: cost.forgings,
          perRun: p.count,
        }
      }),
      tier: g.tier,
      anvil: g.tier === undefined ? undefined : d.anvils?.[String(g.tier)],
      isGoal: g.id === goal.id,
      plateHint: plateFromDoubleIngot(d, g),
    }
  })
  return {
    steps,
    materials: chain.materials.map((m) => ({
      item: m.item,
      producerGoalId: graph.producers.get(m.item)?.find((p) => p.metal === goal.metal)?.id,
      name: d.items[m.item]!.name,
      icon: d.items[m.item]?.icon,
      count: m.count,
    })),
    welds: chain.welds,
    forgings: chain.forgings,
    // TFC consumes one flux per successful weld: SLOT_CATALYST.shrink(1).
    // https://github.com/TerraFirmaCraft/TerraFirmaCraft/blob/1.20.x/src/main/java/net/dries007/tfc/common/blockentities/AnvilBlockEntity.java#L445
    flux: chain.welds,
  }
}

/** The producer variants a goal's chain can take: `via` without ids that no step of the chain offers. */
export function allowedVia(d: Dataset, goal: Goal, opts: ChainOptions): string[] {
  const offered = new Set(
    chainTo(graphOf(d), producerOfGoal(goal), opts).steps.flatMap((step) => step.options.map((p) => p.id)),
  )
  return (opts.via ?? []).filter((id) => offered.has(id))
}

/** `via` after choosing producer `id` for its step: it replaces the choice for the same item, and is left out
 * when it is what the chain picks by default anyway. */
export function chooseVia(d: Dataset, goal: Goal, opts: ChainOptions, id: string): string[] {
  const chosen = goalById(d).get(id)
  const via = opts.via ?? []
  if (!chosen) return [...via]
  const keep = via.filter((v) => goalById(d).get(v)?.output.item !== chosen.output.item)
  const step = chainTo(graphOf(d), producerOfGoal(goal), { ...opts, via: keep }).steps.find(
    (s) => s.producer.output === chosen.output.item,
  )
  return step?.producer.id === id ? keep : [...keep, id]
}

export interface Material {
  item: string
  producerGoalId?: string
  name: LocalizedName
  icon?: number
  count: number
}
export interface GoalVariant {
  id: string
  name: LocalizedName
  inputs: LocalizedName[]
  forgings: number
  perRun: number
  current: boolean
}
export interface CardView {
  key: string
  custom: boolean
  goalId: string
  title: LocalizedName | null
  icon?: number
  metal?: LocalizedName
  tier?: number
  chain: ChainView
  variants: GoalVariant[]
  variantsByInput: boolean
}

/** The complete card, including sibling prices at the requested quantity without via choices. */
export function cardView(
  d: Dataset,
  card: Extract<CardState, { kind: 'goal' | 'custom' }>,
  opts: { quantity: number; via: readonly string[] },
): CardView {
  if (card.kind === 'custom')
    return {
      key: goalKey(card)!,
      custom: true,
      goalId: card.id,
      title: null,
      chain: customView(card.id, [...card.rules], opts.quantity),
      variants: [],
      variantsByInput: false,
    }
  const goal = card.goal
  const siblings = siblingsOf(d, goal)
  const siblingIds = new Set(siblings.map((g) => g.id))
  const variants = siblings.length
    ? [...goalById(d).values()]
        .filter((g) => g.id === goal.id || siblingIds.has(g.id))
        .map((g): GoalVariant => ({
          id: g.id,
          name: g.output.name,
          inputs: inputLabels(g),
          forgings: chainView(d, g, { quantity: opts.quantity }).forgings,
          perRun: g.output.count,
          current: g.id === goal.id,
        }))
    : []
  return {
    key: goalKey(card)!,
    custom: false,
    goalId: goal.id,
    title: goal.output.name,
    icon: goal.output.icon,
    metal: goal.metal ? metalByKey(d).get(goal.metal)?.name : undefined,
    tier: goal.tier,
    chain: chainView(d, goal, { quantity: opts.quantity, via: [...opts.via] }),
    variants,
    variantsByInput:
      variants.length > 0 &&
      LOCALES.every((locale) => new Set(variants.map((v) => nameIn(v.name, locale))).size === 1),
  }
}
