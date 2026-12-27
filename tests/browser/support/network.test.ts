import { UPSTREAM_URL } from '../../../src/lib/github'
import { minimalDataset } from '../../fixtures/datasets'
import { routeNetwork } from './network'

test('a dataset address answers with the routed dataset', async () => {
  const d = { ...minimalDataset(), packVersion: '9.9.9' }
  routeNetwork({ dataset: d })
  const res = await fetch(`${import.meta.env.BASE_URL}data/0.13.21/dataset.json`)
  expect((await res.json()).packVersion).toBe('9.9.9')
})

test('the pack release answers 403 unless a release is routed', async () => {
  routeNetwork({})
  expect((await fetch(UPSTREAM_URL)).status).toBe(403)
  routeNetwork({ upstream: '0.13.22' })
  expect(await (await fetch(UPSTREAM_URL)).json()).toEqual({ tag_name: '0.13.22' })
})

test('the log lists every request in order', async () => {
  const log = routeNetwork({})
  await fetch(UPSTREAM_URL)
  await fetch(`${import.meta.env.BASE_URL}data/0.13.19/dataset.json`)
  expect(log.requests).toEqual([UPSTREAM_URL, `${import.meta.env.BASE_URL}data/0.13.19/dataset.json`])
})

test.fails('a request nothing answers fails the test, even when the app catches the error', async () => {
  await expect(fetch('https://example.com/')).rejects.toThrow('unexpected request https://example.com/')
})
