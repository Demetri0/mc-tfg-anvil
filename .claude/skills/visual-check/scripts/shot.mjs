// Screenshot pages of the built app as a user sees them.
//
//   node .claude/skills/visual-check/scripts/shot.mjs <out-dir> <hash> [<hash> ...] [--ru|--en] [--dark|--light] [--phone]
//        [--click=<button name> ...]
//
// <hash> is the part after "#", e.g. "/m/steel?seed=1" or "/r/tfc:anvil/steel_ingot?seed=1&at=steel".
// Expects `npx vite preview --port 4317 --strictPort` to be serving dist/ (build first). Writes one full-page PNG
// per hash, named after it, and prints the paths. --click presses buttons by their accessible name (exact, in the
// chosen language), in order, after the page loads: --click=Все opens the All metals tab. Keep the script in the
// repository: `playwright` resolves from the script's folder, so a copy elsewhere cannot import it.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const args = process.argv.slice(2)
const out = args.shift()
const flag = (f) => args.includes(f)
const hashes = args.filter((a) => !a.startsWith('--'))
const clicks = args.filter((a) => a.startsWith('--click=')).map((a) => a.slice(8))
if (!out || hashes.length === 0) {
  console.error(
    'usage: shot.mjs <out-dir> <hash> [...] [--ru|--en] [--dark|--light] [--phone] [--click=<name> ...]',
  )
  process.exit(2)
}
mkdirSync(out, { recursive: true })
const locale = flag('--en') ? 'en' : 'ru'
const theme = flag('--light') ? 'light' : 'dark'
const phone = flag('--phone')

const browser = await chromium.launch()
const page = await browser.newPage(
  phone
    ? { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 900 } },
)
// the keys the app reads before its first paint (Paraglide locale, theme.ts)
await page.addInitScript(
  ([l, t]) => {
    localStorage.setItem('PARAGLIDE_LOCALE', l)
    localStorage.setItem('mc-tfg-anvil:theme', t)
  },
  [locale, theme],
)
for (const hash of hashes) {
  await page.goto(`http://localhost:4317/mc-tfg-anvil/#${hash}`)
  await page.waitForLoadState('networkidle')
  for (const name of clicks) await page.getByRole('button', { name, exact: true }).first().click()
  await page.waitForTimeout(400) // icons, fonts and the clicked state settle
  const name = hash.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home'
  const after = clicks.length ? '-' + clicks.join('-').replace(/[^\p{L}\p{N}]+/gu, '_') : ''
  const file = `${out}/${name}${phone ? '-phone' : ''}${after}.png`
  await page.screenshot({ path: file, fullPage: true })
  console.log(file)
}
await browser.close()
