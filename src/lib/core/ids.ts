/** Recipe ids as Minecraft writes them: "namespace:path/with/slashes". */
export const RECIPE_ID_RE = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/

export const isRecipeId = (s: string): boolean => RECIPE_ID_RE.test(s)
