/** All available data sources. The single place where user sources (IndexedDB) will be added later. */
import { createBundledSource } from './bundled'
import type { DataSource } from './source'

/** Pack versions with a generated dataset in public/data/. Newest first. */
export const BUNDLED_PACK_VERSIONS: readonly string[] = ['0.13.19']

export async function listSources(): Promise<DataSource[]> {
  return BUNDLED_PACK_VERSIONS.map((v) => createBundledSource(v))
}

export async function getSource(id: string): Promise<DataSource | undefined> {
  return (await listSources()).find((s) => s.id === id)
}
