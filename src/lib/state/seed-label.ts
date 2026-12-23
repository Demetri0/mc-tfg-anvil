/** How a seed is shown: its name, or "Seed <number>" when unnamed. */
import { parseSeed } from '../core/seed'
import { m } from '../paraglide/messages.js'
import type { CurrentSeed } from './app-state.svelte'
import type { SeedEntry } from './storage'

export const seedLabel = (s: SeedEntry): string =>
  s.name || m.seed_unnamed({ value: String(parseSeed(s.input)?.value ?? s.input) })

/** The seed in effect: a library seed by its label, a link's seed the library lacks by its number. */
export const currentSeedLabel = (s: CurrentSeed): string =>
  s.entry ? seedLabel(s.entry) : m.seed_unnamed({ value: String(s.value) })
