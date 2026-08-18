/**
 * Fleet account recipe book — Railway /api/account/recipes via same-origin rewrite.
 */
import { fleetApiFetch } from "./grudgeAuth";
import { sanitizeRecipeIds } from "./recipeBookLaw";

export interface AccountRecipeBook {
  accountId?: string;
  recipeIds: string[];
  scope: "account";
}

export async function fetchAccountRecipes(): Promise<string[]> {
  try {
    const res = await fleetApiFetch("/api/account/recipes", { method: "GET" });
    if (!res.ok) return [];
    const json = (await res.json()) as { recipeIds?: unknown };
    return sanitizeRecipeIds(json.recipeIds);
  } catch {
    return [];
  }
}

export async function postAccountRecipes(recipeIds: string[]): Promise<string[]> {
  const ids = sanitizeRecipeIds(recipeIds);
  if (!ids.length) return [];
  try {
    const res = await fleetApiFetch("/api/account/recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipeIds: ids }),
    });
    if (!res.ok) return ids;
    const json = (await res.json()) as { recipeIds?: unknown };
    return sanitizeRecipeIds(json.recipeIds);
  } catch {
    return ids;
  }
}

export async function checkAccountRecipe(
  recipeId: string,
): Promise<{ known: boolean; allowed: boolean } | null> {
  try {
    const res = await fleetApiFetch("/api/account/recipes/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipeId }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { known?: boolean; allowed?: boolean };
    return { known: !!json.known, allowed: json.allowed !== false };
  } catch {
    return null;
  }
}

export async function fetchWorldBannedRecipes(
  worldId: string | null | undefined,
): Promise<string[]> {
  if (!worldId) return [];
  try {
    const res = await fleetApiFetch(
      `/api/lobby/worlds/${encodeURIComponent(worldId)}/rules`,
      { method: "GET" },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { bannedRecipeIds?: unknown };
    return sanitizeRecipeIds(json.bannedRecipeIds);
  } catch {
    return [];
  }
}

export async function checkCraftOnServer(
  recipeId: string,
  worldId?: string | null,
): Promise<{ allowed: boolean; banned: boolean; known: boolean } | null> {
  try {
    const res = await fleetApiFetch("/api/play/craft-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipeId, worldId: worldId || undefined }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      allowed?: boolean;
      banned?: boolean;
      known?: boolean;
    };
    return {
      allowed: !!json.allowed,
      banned: !!json.banned,
      known: !!json.known,
    };
  } catch {
    return null;
  }
}
