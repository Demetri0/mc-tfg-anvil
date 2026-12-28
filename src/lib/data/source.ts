/** The DataSource contract (spec §6.3). Every source is async; the UI never reads data any other way. */
import { DatasetSchema, type Dataset } from './schema'

export interface DataSource {
  /** "bundled:tfg-<packVersion>", later "user:<uuid>" */
  id: string
  /** Nothing reads `kind` or `label` yet: they are kept for user sources (spec §6.3). */
  kind: 'bundled' | 'user'
  label: string
  /** TFG-Modern version the data was taken from */
  packVersion: string
  load(): Promise<Dataset>
  /** URL of a file referenced by the dataset (the icon atlas); absent when the source has no files. */
  assetUrl?(file: string): string
}

export type DataLoadErrorKind = 'network' | 'http' | 'parse' | 'schema'

export class DataLoadError extends Error {
  readonly kind: DataLoadErrorKind
  readonly status?: number

  constructor(kind: DataLoadErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'DataLoadError'
    this.kind = kind
    this.status = status
  }
}

/** Freeze every nested record and array before dataset-derived caches can see it. */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child)
    Object.freeze(value)
  }
  return value
}

/** Validate untrusted JSON (bundled file today, a user upload later) against the dataset schema. */
export function validateDataset(json: unknown): Dataset {
  const r = DatasetSchema.safeParse(json)
  if (!r.success) throw new DataLoadError('schema', r.error.issues.map((i) => i.message).join('; '))
  return deepFreeze(r.data)
}
