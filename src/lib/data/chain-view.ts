/** Dataset names and icons for the pure crafting chain. */
import { chainTo, type ChainOptions } from '../core/chain'
import { isWeld, type Dataset, type Goal, type LocalizedName } from './schema'
import { goalsOf, graphOf, producerOfGoal } from './select'

export interface StepView {
  kind: 'forge' | 'weld'
  id: string
  rules: string[]
  name: LocalizedName
  icon?: number
  times: number
  made: number
  spare: number
  inputs: { name: LocalizedName; icon?: number }[]
  /** other producers of this step's output: what each is made from, its cost and output per run */
  options: { id: string; via: LocalizedName[]; forgings: number; perRun: number }[]
  isGoal: boolean
  /** a plate forged from a double ingot: machines make it from fewer ingots */
  plateHint: boolean
}
export interface ChainView {
  steps: StepView[]
  materials: { item: string; producerGoalId?: string; name: LocalizedName; icon?: number; count: number }[]
  welds: number
  forgings: number
  flux: number
}

/** A forging that turns a double ingot into a plate (a sheet item). */
/** What a goal is made from, by form where the input has one ("Double Ingot", "Plate + Plate") */
export const inputLabels = (g: Goal): LocalizedName[] =>
  (isWeld(g) ? g.inputs : [g.input]).map((i) => i.kind ?? i.name)

export const plateFromDoubleIngot = (d: Dataset, g: Goal): boolean =>
  !isWeld(g) && d.items[g.input.item]?.form === 'double_ingot' && d.items[g.output.item]?.form === 'sheet'

export function chainView(d: Dataset, goal: Goal, opts: ChainOptions): ChainView {
  const graph = graphOf(d)
  const chain = chainTo(graph, producerOfGoal(goal), opts)
  const goals = new Map(goalsOf(d).map((g) => [g.id, g]))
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
      inputs: (isWeld(g) ? g.inputs : [g.input]).map((i) => ({
        name: i.name,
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
