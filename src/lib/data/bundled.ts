/** A dataset shipped with the site under public/data/<packVersion>/. */
import { DataLoadError, validateDataset, type DataSource } from './source'

export function createBundledSource(
  packVersion: string,
  baseUrl: string = import.meta.env.BASE_URL,
): DataSource {
  const dir = `${baseUrl}data/${packVersion}/`
  return {
    id: `bundled:tfg-${packVersion}`,
    kind: 'bundled',
    label: `TerraFirmaGreg-Modern ${packVersion}`,
    packVersion,
    assetUrl: (file) => dir + file,
    async load() {
      let res: Response
      try {
        res = await fetch(`${dir}dataset.json`)
      } catch (e) {
        throw new DataLoadError('network', e instanceof Error ? e.message : String(e))
      }
      if (!res.ok) throw new DataLoadError('http', `HTTP ${res.status}`, res.status)
      let json: unknown
      try {
        json = JSON.parse(await res.text())
      } catch (e) {
        throw new DataLoadError('parse', e instanceof Error ? e.message : String(e))
      }
      return validateDataset(json)
    },
  }
}

/** URL of a file next to a bundled dataset (icon atlases). */
export const bundledAssetUrl = (
  packVersion: string,
  file: string,
  baseUrl: string = import.meta.env.BASE_URL,
) => `${baseUrl}data/${packVersion}/${file}`
