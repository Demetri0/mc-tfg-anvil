/** Frozen audit judgments: no judged query may rank lower than its recorded rank. */
import { readFileSync } from 'node:fs'
import { DatasetSchema } from '../../../src/lib/data/schema'
import judgments from '../../fixtures/search-eval.json'
import { rankAll, recordedRanks } from './search-eval-ranks'

test.each(['0.13.21', '0.13.19'])('no judged query ranks lower on %s than recorded', (version) => {
  const d = DatasetSchema.parse(JSON.parse(readFileSync(`public/data/${version}/dataset.json`, 'utf8')))
  const now = rankAll(d)
  const was = recordedRanks(version, now)
  expect(was, 'the recorded ranks cover every judgment').toHaveLength(judgments.length)
  const worse = judgments
    .map((j, i) => ({ q: j.q, loc: j.loc, was: was[i]!, now: now[i]! }))
    .filter((r) => r.was !== 0 && (r.now === 0 || r.now > r.was))
  expect(worse, 'queries that rank lower than recorded').toEqual([])
})
