// Types of eslint.arch.js for the tooling tests that import its tables (tests/unit/tooling/), so the plain-JS
// config needs no annotations of its own.
import type { Linter, Rule } from 'eslint'

export type Layer =
  | 'paraglide'
  | 'core'
  | 'view'
  | 'data'
  | 'state'
  | 'i18n'
  | 'share'
  | 'components'
  | 'routes'
  | 'app'
  | 'main'
  | 'prefs'
  | 'platform'

export const PACKAGES: Set<string>
export const LAYERS: readonly (readonly [Layer, string])[]
export const ALLOWED: Readonly<Record<Exclude<Layer, 'paraglide'>, readonly Layer[]>>
export const REEXPORT: Readonly<Partial<Record<Layer, readonly Layer[]>>>
export const TYPE_ONLY: Readonly<Partial<Record<Layer, readonly Layer[]>>>
export const WRITERS: Readonly<Record<string, readonly string[]>>
export const relOf: (abs: string) => string
export const layerOf: (abs: string) => Layer | undefined
export const pkgOf: (spec: string) => string
export const isTypeOnly: (node: Rule.Node) => boolean

declare const config: Linter.Config[]
export default config
