/**
 * Account recipe book + per-server ban overlay.
 * Definitions stay in gridCraft. Knowledge is account-scoped.
 * A world may only hide/ban — it does not own a second book.
 */

export type RecipeBookPaint = "known" | "hidden" | "banned";

export function sanitizeRecipeId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const id = raw.trim().toLowerCase();
  return /^[a-z0-9_]{2,64}$/.test(id) ? id : null;
}

export function sanitizeRecipeIds(raw: unknown, cap = 256): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const id = sanitizeRecipeId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= cap) break;
  }
  return out;
}

export function mergeLearned(local: string[], remote: string[]): string[] {
  return sanitizeRecipeIds([...local, ...remote]);
}

export function paintRecipe(
  id: string,
  discovered: string[],
  banned: string[],
): RecipeBookPaint {
  if (banned.includes(id)) return "banned";
  if (discovered.includes(id)) return "known";
  return "hidden";
}

export function isRecipeBanned(id: string, banned: string[]): boolean {
  return banned.includes(id);
}

export function bannedRecipeIdsFromScene(scene: unknown): string[] {
  if (!scene || typeof scene !== "object") return [];
  const rules = (scene as { rules?: { bannedRecipeIds?: unknown } }).rules;
  return sanitizeRecipeIds(rules?.bannedRecipeIds);
}
