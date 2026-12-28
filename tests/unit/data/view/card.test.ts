import { readFileSync } from 'node:fs'
import { chainView, cardView } from '../../../../src/lib/data/chain-view'
import { planChain } from '../../../../src/lib/data/view/card'
import { simulate, formatPlan } from '../../../../src/lib/core/solver'
import { chainDataset, minimalDataset } from '../../../fixtures/datasets'
import { gameVerdict, GAME_STEPS } from '../../../fixtures/game-rules'
import { targetIn } from '../../../fixtures/targets'

test.each([0n, 12345n, -7347267541319917241n])(
  'forging plans match game targets, rules, prefixes and their display fields at seed %s',
  (seed) => {
    const fixture = readFileSync(`tests/fixtures/targets/seed_${seed}.txt`, 'utf8')
    const d = minimalDataset()
    const g = d.recipes[0]!
    const chain = chainView(d, g, { quantity: 1 })
    for (const order of ['runs', 'pairs'] as const) {
      const p = planChain(d, chain, seed, order)[g.id]!
      expect(p.target).toBe(targetIn(fixture, g.id))
      expect(gameVerdict(p.hits!, p.target, g.rules)).toBeNull()
      expect(p.workAfter).toEqual(Array.from({ length: p.hits!.length + 1 }, (_, k) => simulate(p.hits!, k)))
      expect(p.groups.flatMap((g) => Array(g.n).fill(g.step))).toEqual(p.hits)
      let start = 0
      for (const group of p.groups) {
        expect(group.start).toBe(start)
        expect(group.value).toBe(GAME_STEPS[group.step])
        expect(group.icon).toBe(d.steps[group.step]?.icon)
        start += group.n
      }
      expect(p.legend.map((l) => l.step)).toEqual([...new Set(p.hits)])
      for (const l of p.legend)
        expect(l).toEqual({ step: l.step, value: GAME_STEPS[l.step], icon: d.steps[l.step]?.icon })
      expect(p.rules).toEqual(
        g.rules.map((r) => ({
          type: r.slice(0, r.indexOf('_')),
          order: r.slice(r.indexOf('_') + 1),
          met: true,
        })),
      )
      expect(p.text).toBe(formatPlan(p.hits!))
    }
  },
)

test('quantity changes reuse plans while seed, rules, order and dataset remain memo inputs', () => {
  const d = chainDataset()
  const g = d.recipes.find((r) => r.id.endsWith('_shield'))!
  const chain = chainView(d, g, { quantity: 1 })
  const first = planChain(d, chain, 12345n, 'runs')
  const more = planChain(d, chainView(d, g, { quantity: 3 }), 12345n, 'runs')
  for (const step of chain.steps.filter((s) => s.kind === 'weld')) expect(first[step.id]).toBeUndefined()
  for (const step of chain.steps.filter((s) => s.kind === 'forge')) {
    expect(more[step.id]).toBe(first[step.id])
    expect(planChain(d, chain, 0n, 'runs')[step.id]).not.toBe(first[step.id])
    expect(planChain(d, chain, 12345n, 'pairs')[step.id]).not.toBe(first[step.id])
    expect(planChain(chainDataset(), chain, 12345n, 'runs')[step.id]).not.toBe(first[step.id])
  }
  const custom = (rules: string[]) =>
    cardView(d, { kind: 'custom', id: g.id, rules }, { quantity: 1, via: [] }).chain
  expect(planChain(d, custom(['hit_last']), 12345n, 'runs')[g.id]).not.toBe(
    planChain(d, custom(['punch_last']), 12345n, 'runs')[g.id],
  )
})

test('impossible rules yield empty display fields and unmet verdicts', () => {
  const d = minimalDataset()
  const chain = cardView(
    d,
    { kind: 'custom', id: 'test:custom', rules: ['hit_last', 'draw_last'] },
    { quantity: 1, via: [] },
  ).chain
  const p = planChain(d, chain, 0n, 'runs')['test:custom']!
  expect(p).toMatchObject({ hits: null, groups: [], legend: [], workAfter: [0], text: '' })
  expect(p.rules.every((r) => !r.met)).toBe(true)
})

// Regression: a consumer could mutate a shared cached plan for every later caller.
test('cached plans and their nested display values are frozen', () => {
  const d = minimalDataset()
  const goal = d.recipes[0]!
  const chain = chainView(d, goal, { quantity: 1 })
  const first = planChain(d, chain, 12345n, 'runs')[goal.id]!
  const cached = planChain(d, chain, 12345n, 'runs')[goal.id]!
  expect(cached).toBe(first)
  expect(Object.isFrozen(cached)).toBe(true)
  for (const key of ['hits', 'groups', 'workAfter', 'legend', 'rules'] as const) {
    expect(Object.isFrozen(cached[key]), key).toBe(true)
  }
  for (const key of ['groups', 'legend', 'rules'] as const) {
    expect(cached[key].every(Object.isFrozen), key).toBe(true)
  }
})
