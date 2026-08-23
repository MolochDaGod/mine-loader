/**
 * Play bootstrap REST — shared contracts for SPA + fleet voxel games.
 * Public (no auth): guest Explorer defaults, skill kit shapes, AI roles.
 * Craft-check: account book (Builder) + this world's banned recipes.
 */
import { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { GRID_RECIPE_CATALOG, isKnownGridRecipe } from "../data/gridRecipeCatalog";
import {
  bannedRecipeIdsFromScene,
  getWorldById,
} from "../world/persistence";
import { getGameClockSnapshot } from "../lib/gameClock";

const router: IRouter = Router();

const EXPLORER = {
  id: "guest_explorer",
  name: "Explorer",
  raceId: "explorer",
  classId: "explorer",
  catalogKey: "grudge_explorer",
  pipeline: "explorer_mixamo",
  targetHeight: 1.8,
  preferThirdPerson: true,
  weaponStyle: "sword",
  clips: [
    "Idle",
    "Walk",
    "Run",
    "Jump",
    "Punch",
    "Kick",
    "Hit",
    "Death",
    "SwordAttack",
    "SwordRun",
    "GreatSword",
    "MagicCast",
    "BowDraw",
    "RifleRun",
  ],
};

const PARTY = [
  { name: "Bulwark", role: "tank", weapon: "War Hammer", skills: ["guard", "taunt", "block"] },
  { name: "Marksman", role: "ranged", weapon: "Crossbow", skills: ["marksman", "snipe", "volley"] },
  { name: "Mender", role: "support", weapon: "Oak Staff", skills: ["heal", "bless", "mend"] },
];

const FOE_ROLES = ["swarm", "bruiser", "skirmisher", "caster", "boss"] as const;

const LOADING_PHASES = [
  "session",
  "roster",
  "assets",
  "terrain",
  "entities",
  "ready",
] as const;

router.get("/play/bootstrap", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=120");
  res.json({
    version: 1,
    domain: "voxel",
    guestExplorer: EXPLORER,
    party: {
      size: 4,
      player: "slot0",
      crew: PARTY,
    },
    skills: {
      slots: [1, 2, 3, 4, 5],
      classKey: "F",
      ultimateKey: "R",
      styles: ["sword", "bow", "magic", "gun", "unarmed"],
    },
    foeRoles: FOE_ROLES,
    loadingPhases: LOADING_PHASES,
    hud: {
      holdQ: { top: "combat", bottom: "harvest" },
      block: "E",
      parry: "C",
      dodge: "double_tap_A_D",
      roll: "X",
    },
    links: {
      spaPlay: "https://mine.grudge-studio.com/#/play",
      characters: "https://mine.grudge-studio.com/#/characters",
      avatarEditor:
        "https://threejs-rapier-react-three-controll.vercel.app/?door=avatar&era=voxel",
      foundry: "https://character.grudge-studio.com/foundry?era=voxel&mode=create",
      assetsCdn: "https://assets.grudge-studio.com",
    },
    practices: {
      alwaysSpawnBody: true,
      fallBackToExplorerIfNoClips: true,
      lastSelectedCharacterOnEnter: true,
      thirdPersonDefault: true,
      boneAliasAttachWeapons: true,
      recipesOnAccount: true,
      serverMayBanRecipes: true,
    },
    clock: getGameClockSnapshot(),
    locomotion: { walkMps: 1.8, sprintMps: 4.8, unit: "m/s" },
  });
});

function builderHost(): string {
  return (
    process.env.GRUDGE_BUILDER_API ||
    process.env.GRUDGE_GAME_DATA ||
    "https://grudge-api-production-0d46.up.railway.app"
  ).replace(/\/+$/, "");
}

async function fetchAccountRecipeIds(authHeader: string | undefined): Promise<string[]> {
  if (!authHeader) return [];
  try {
    const res = await fetch(`${builderHost()}/api/account/recipes`, {
      headers: { accept: "application/json", authorization: authHeader },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { recipeIds?: unknown };
    return Array.isArray(json.recipeIds)
      ? json.recipeIds.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

router.get("/play/recipe-book", requireAuth, async (req, res) => {
  const worldId = typeof req.query.worldId === "string" ? req.query.worldId : "";
  let banned: string[] = [];
  if (worldId) {
    const world = await getWorldById(worldId);
    if (world) banned = bannedRecipeIdsFromScene(world.scene);
  }
  const learned = await fetchAccountRecipeIds(req.headers.authorization);
  res.json({
    scope: "account",
    recipeIds: learned,
    bannedRecipeIds: banned,
    catalog: GRID_RECIPE_CATALOG,
  });
});

router.post("/play/craft-check", requireAuth, async (req, res) => {
  const recipeId =
    typeof req.body?.recipeId === "string" ? req.body.recipeId.trim().toLowerCase() : "";
  if (!/^[a-z0-9_]{2,64}$/.test(recipeId)) {
    res.status(400).json({ error: "invalid recipeId" });
    return;
  }
  const worldId = typeof req.body?.worldId === "string" ? req.body.worldId : "";
  let banned = false;
  if (worldId) {
    const world = await getWorldById(worldId);
    if (world) banned = bannedRecipeIdsFromScene(world.scene).includes(recipeId);
  }
  const learned = await fetchAccountRecipeIds(req.headers.authorization);
  const inCatalog = isKnownGridRecipe(recipeId);
  const known = learned.includes(recipeId);
  const blueprint = GRID_RECIPE_CATALOG.find((r) => r.id === recipeId)?.blueprint;
  const allowed = !banned && inCatalog && (!blueprint || known);
  res.json({
    recipeId,
    inCatalog,
    known,
    banned,
    allowed,
    scope: "account",
  });
});

export default router;
