/** All available data sources. The single place where user sources (IndexedDB) will be added later. */
import { createBundledSource } from './bundled'
import type { DataSource } from './source'

/** Pack versions with a generated dataset in public/data/. Newest first. */
export const BUNDLED_PACK_VERSIONS: readonly string[] = ['0.13.21', '0.13.19']

export async function listSources(): Promise<DataSource[]> {
  return BUNDLED_PACK_VERSIONS.map((v) => createBundledSource(v))
}

/** The newest source follows future bundled releases without a stored override. */
export function savedSourceId(sources: readonly DataSource[], id: string): string | undefined {
  return id === sources[0]?.id ? undefined : id
}
