// Fails when messages/<locale>.json files do not have exactly the same keys as the base locale (en).
import { readFileSync, readdirSync } from 'node:fs'

const dir = new URL('../messages/', import.meta.url)
const keys = (f) =>
  new Set(Object.keys(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).filter((k) => k !== '$schema'))
const base = keys('en.json')
let failed = false
for (const f of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'en.json')) {
  const other = keys(f)
  const missing = [...base].filter((k) => !other.has(k))
  const extra = [...other].filter((k) => !base.has(k))
  if (missing.length || extra.length) {
    failed = true
    console.error(`${f}: missing [${missing.join(', ')}] extra [${extra.join(', ')}]`)
  }
}
if (failed) process.exit(1)
console.log(`i18n: ${base.size} keys, all locales complete`)
