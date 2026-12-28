/** Simulate the storage notification a goal opened in another tab sends to this one. */
import { recentGoals } from '../../../src/lib/prefs'

export function openGoalInOtherTab(id: string): void {
  recentGoals.add(id)
  window.dispatchEvent(new StorageEvent('storage', { key: recentGoals.key, storageArea: localStorage }))
}
