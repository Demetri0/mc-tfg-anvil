/** How a seed is shown: its name, or "Seed <number>" when unnamed. */
import { parseSeed } from '../core/seed'
import { m } from '../paraglide/messages.js'
import type { SeedEntry } from './storage'

export const seedLabel = (s: SeedEntry): string =>
  s.name || m.seed_unnamed({ value: String(parseSeed(s.input)?.value ?? s.input) })
