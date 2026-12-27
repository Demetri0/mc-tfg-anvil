/** The target the game gives recipeId in a fixture file's text (`<recipe id> <target>` lines). */
export function targetIn(fixture: string, recipeId: string): number {
  const line = fixture.split(/\r?\n/).find((line) => line.trim().split(/\s+/)[0] === recipeId)
  if (!line) throw new Error(`missing target for ${recipeId}`)
  const target = Number(line.trim().split(/\s+/)[1])
  if (!Number.isFinite(target)) throw new Error(`invalid target for ${recipeId}`)
  return target
}
