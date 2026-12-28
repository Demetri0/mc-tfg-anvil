/** Frozen audit judgments: no judged query may rank lower than its recorded rank. */
import { readFileSync } from 'node:fs'
import { DatasetSchema, type Dataset } from '../../../src/lib/data/schema'
import { BUNDLED_PACK_VERSIONS } from '../../../src/lib/data/registry'
import judgments from '../../fixtures/search-eval.json'
import { rankAll, recordRanks, recordedRanks } from './search-eval-ranks'

describe.each([...BUNDLED_PACK_VERSIONS])('%s', (version) => {
  let d: Dataset
  beforeAll(() => {
    d = DatasetSchema.parse(JSON.parse(readFileSync(`public/data/${version}/dataset.json`, 'utf8')))
  })

  if (process.env.UPDATE_SEARCH_EVAL === '1')
    test('records the ranks', () => {
      const now = rankAll(d)
      recordRanks(version, now)
      expect(recordedRanks(version)).toEqual(now)
    })

  // one test per locale: each searches its own index, and half the judgments stay well inside the unit time cap
  test.each(['en', 'ru'] as const)('no judged %s query ranks lower than recorded', (loc) => {
    const now = rankAll(d, loc)
    const was = recordedRanks(version)
    expect(was, 'the recorded ranks cover every judgment').toHaveLength(judgments.length)
    const worse = judgments
      .map((j, i) => ({ q: j.q, loc: j.loc, was: was[i]!, now: now[i] }))
      .filter((r) => r.loc === loc && r.was !== 0 && (r.now === 0 || r.now! > r.was))
    expect(worse, 'queries that rank lower than recorded').toEqual([])
  })
})
