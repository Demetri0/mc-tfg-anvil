/** What the upstream release confirms about the newest bundled pack. */
import { compareVersions } from '../../core/semver'

export type PackNote = 'latest' | 'newer' | 'unknown'
export function packNote(newest: string | undefined, upstream: string | null): PackNote {
  if (!newest || !upstream) return 'unknown'
  return compareVersions(upstream, newest) > 0 ? 'newer' : 'latest'
}
