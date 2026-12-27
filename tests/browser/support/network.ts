/** The browser suite's only network: routed answers for the dataset and the pack release; anything else fails the test. */
import { UPSTREAM_URL } from '../../../src/lib/github'
import type { Dataset } from '../../../src/lib/data/schema'
import { minimalDataset } from '../../fixtures/datasets'

export interface NetworkRoutes {
  /** `<base>data/<version>/dataset.json`; default minimalDataset() for every version */
  dataset?: Dataset | ((packVersion: string) => Dataset | Response | Promise<Dataset | Response>)
  /** UPSTREAM_URL: a tag answers `{ tag_name }`, null (default) answers 403, a function answers itself */
  upstream?: string | null | (() => Response | Promise<Response>)
}
export interface NetworkLog {
  /** every URL fetched since routeNetwork, in order */
  readonly requests: readonly string[]
}

const DATASET = /\/data\/([^/]+)\/dataset\.json$/
let routes: NetworkRoutes = {}
let log: string[] = []
let stray: string[] = []

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

async function answer(url: string): Promise<Response> {
  const data = DATASET.exec(url)
  if (data) {
    const d = routes.dataset ?? minimalDataset()
    const got = typeof d === 'function' ? await d(data[1]!) : d
    return got instanceof Response ? got : json(got)
  }
  if (url === UPSTREAM_URL) {
    const u = routes.upstream ?? null
    if (typeof u === 'function') return u()
    return u === null ? json({}, 403) : json({ tag_name: u })
  }
  stray.push(url)
  throw new TypeError(`unexpected request ${url}`)
}

/** setup.ts only: a fresh fetch before every test. */
export function installNetwork(): void {
  routes = {}
  log = []
  stray = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      log.push(url)
      return answer(url)
    }),
  )
}

/** setup.ts only: what nothing answered in this test. */
export const unexpectedRequests = (): readonly string[] => stray

/** Replaces the routes and starts a new log. */
export function routeNetwork(next: NetworkRoutes): NetworkLog {
  routes = next
  log = []
  const mine = log
  return {
    get requests() {
      return mine
    },
  }
}
