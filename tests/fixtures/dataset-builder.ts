import { validateDataset } from '../../src/lib/data/source'
import type { Dataset, Group } from '../../src/lib/data/schema'

export interface NameOpts {
  en: string
  ru?: string
}
export interface RecipeOpts {
  /** Item ids registered with item(); their names are copied into the recipe. */
  input: string
  output: string
  count?: number
  inputCount?: number
  inputTag?: string
  inputKind?: NameOpts
  rules?: string[]
  tier?: number
  family?: string
  metal?: string
  group?: Group
  sameOutputAs?: string
  inputName?: NameOpts
  outputName?: NameOpts
  inputIcon?: number
  outputIcon?: number
}
export interface WeldOpts {
  inputs: [string, string]
  inputKinds?: [NameOpts | undefined, NameOpts | undefined]
  output: string
  tier?: number
  family?: string
  metal?: string
  group?: Group
  sameOutputAs?: string
}
const name = ({ en, ru }: NameOpts): NameOpts => (ru === undefined ? { en } : { en, ru })

/** Builds isolated fixtures and validates both schema and goal output ownership. */
export class DatasetBuilder {
  private data: Dataset
  private siblings = new Map<string, string>()
  constructor(base?: Dataset) {
    this.data = base
      ? structuredClone(base)
      : {
          schema: 2,
          packVersion: '0.13.19',
          generatedAt: '2026-12-02T00:00:00Z',
          icons: { atlas: 'icons.png', cell: 32, cols: 4, rows: 2 },
          steps: { hit_light: { icon: 0 } },
          anvils: {},
          metals: [],
          families: [],
          recipes: [],
          welds: [],
          items: {},
        }
  }
  metal(key: string, opts: NameOpts & { tier: number; main?: true; icon?: number }): this {
    const { en, ru, ...rest } = opts
    const entry = { key, name: name({ en, ru }), ...rest }
    const index = this.data.metals.findIndex((m) => m.key === key)
    if (index < 0) this.data.metals.push(entry)
    else this.data.metals[index] = entry
    return this
  }
  family(key: string, opts: NameOpts & { group: Group; synonyms?: string[] }): this {
    const { en, ru, ...rest } = opts
    const entry = { key, name: name({ en, ru }), ...rest }
    const index = this.data.families.findIndex((f) => f.key === key)
    if (index < 0) this.data.families.push(entry)
    else this.data.families[index] = entry
    return this
  }
  item(id: string, opts: NameOpts & { metal?: string; form?: string; kind?: NameOpts; icon?: number }): this {
    const { en, ru, ...rest } = opts
    this.data.items[id] = { name: name({ en, ru }), ...rest }
    return this
  }
  anvil(tier: string, opts: NameOpts & { item: string; icon?: number }): this {
    const { en, ru, ...rest } = opts
    ;(this.data.anvils ??= {})[tier] = { name: name({ en, ru }), ...rest }
    return this
  }
  private itemRef(id: string) {
    const item = this.data.items[id]
    if (!item) throw new Error(`unknown item ${id}`)
    return { item: id, name: item.name, ...(item.icon === undefined ? {} : { icon: item.icon }) }
  }
  private group(opts: { group?: Group; family?: string }): Group {
    return opts.group ?? this.data.families.find((f) => f.key === opts.family)?.group ?? 'other'
  }
  recipe(id: string, opts: RecipeOpts): this {
    const input = this.itemRef(opts.input)
    const output = this.itemRef(opts.output)
    this.data.recipes.push({
      id,
      rules: opts.rules ?? ['hit_last'],
      tier: opts.tier ?? 1,
      input: {
        ...input,
        ...(opts.inputName ? { name: opts.inputName } : {}),
        ...(opts.inputKind ? { kind: opts.inputKind } : {}),
        ...(opts.inputIcon === undefined ? {} : { icon: opts.inputIcon }),
        ...(opts.inputCount === undefined ? {} : { count: opts.inputCount }),
        ...(opts.inputTag === undefined ? {} : { tag: opts.inputTag }),
      },
      output: {
        ...output,
        count: opts.count ?? 1,
        ...(opts.outputName ? { name: opts.outputName } : {}),
        ...(opts.outputIcon === undefined ? {} : { icon: opts.outputIcon }),
      },
      ...(opts.family ? { family: opts.family } : {}),
      ...(opts.metal ? { metal: opts.metal } : {}),
      group: this.group(opts),
    })
    if (opts.sameOutputAs) this.siblings.set(id, opts.sameOutputAs)
    return this
  }
  weld(id: string, opts: WeldOpts): this {
    this.data.welds.push({
      id,
      inputs: [
        { ...this.itemRef(opts.inputs[0]), ...(opts.inputKinds?.[0] ? { kind: opts.inputKinds[0] } : {}) },
        { ...this.itemRef(opts.inputs[1]), ...(opts.inputKinds?.[1] ? { kind: opts.inputKinds[1] } : {}) },
      ],
      output: { ...this.itemRef(opts.output), count: 1 },
      tier: opts.tier ?? 1,
      ...(opts.family ? { family: opts.family } : {}),
      ...(opts.metal ? { metal: opts.metal } : {}),
      group: this.group(opts),
    })
    if (opts.sameOutputAs) this.siblings.set(id, opts.sameOutputAs)
    return this
  }
  withoutGoals(...ids: string[]): this {
    this.data.recipes = this.data.recipes.filter((g) => !ids.includes(g.id))
    this.data.welds = this.data.welds.filter((g) => !ids.includes(g.id))
    return this
  }
  /** Unvalidated, mutable JSON for schema rejection tests only. */
  json(): Dataset {
    return structuredClone(this.data)
  }
  build(): Dataset {
    const outputs = new Map<string, string>()
    for (const goal of [...this.data.recipes, ...this.data.welds]) {
      for (const input of 'inputs' in goal ? goal.inputs : [goal.input]) this.itemRef(input.item)
      this.itemRef(goal.output.item)
      const earlier = outputs.get(goal.output.item)
      if (earlier && this.siblings.get(goal.id) !== earlier)
        throw new Error(`${goal.id} makes ${goal.output.item} like ${earlier}`)
      if (!earlier) outputs.set(goal.output.item, goal.id)
    }
    return validateDataset(this.data)
  }
}
export function dataset(base?: Dataset): DatasetBuilder {
  return new DatasetBuilder(base)
}
export function manyRecipes(
  b: DatasetBuilder,
  prefix: string,
  n: number,
  { metal = 'copper', input = 'tfc:metal/ingot/copper' }: { metal?: string; input?: string } = {},
): DatasetBuilder {
  const d = b.build()
  if (!d.items[input] || !d.metals.some((m) => m.key === metal)) throw new Error(`manyRecipes needs ${input}`)
  for (let i = 0; i < n; i++) {
    const key = `${prefix}_${i}`
    const en = `${prefix.charAt(0).toUpperCase()}${prefix.slice(1)} ${i}`
    b.family(key, { en, group: 'tool' })
      .item(`test:${key}`, { en })
      .recipe(`test:${key}`, {
        input,
        inputName: d.recipes.find((r) => r.input.item === input)?.input.name,
        output: `test:${key}`,
        family: key,
        metal,
        group: 'tool',
        rules: ['hit_last'],
        tier: 1,
        count: 1,
      })
  }
  return b
}
