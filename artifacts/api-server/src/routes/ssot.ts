/**
 * Nexus-era Voxel SSOT discovery (public, no auth).
 *
 * Mine-Loader is the source of truth for voxel block Codex, asset catalog
 * distribution, seed/chunk world protocol, and persistent Realms lobby for
 * all Grudge "Nexus era" voxel titles (Mine-Loader, VoxGrudge, Open voxel
 * zones, future voxel games).
 */
import { Router, type IRouter } from "express";
import { ASSET_CATALOG_VERSION } from "@workspace/asset-catalog";

const router: IRouter = Router();

const API_PUBLIC =
  process.env.PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "https://mine-loader-api-production.up.railway.app";
const SPA_PUBLIC =
  process.env.PUBLIC_SPA_URL?.replace(/\/+$/, "") ||
  "https://mine-loader.vercel.app";
const EDGE_PUBLIC =
  process.env.PUBLIC_EDGE_URL?.replace(/\/+$/, "") ||
  "https://mine.grudge-studio.com";

/** Fleet identity / characters (not voxel world data). */
const FLEET = {
  /** Login + /api/auth/* (id-gateway) — use for token exchange / me */
  grudgeId: process.env.GRUDGE_ID_URL || "https://id.grudge-studio.com",
  /** Builder Postgres — characters, account bag, wallet (shared with Open) */
  builderApi:
    process.env.GRUDGE_BUILDER_API ||
    process.env.GRUDGE_GAME_DATA ||
    "https://grudge-api-production-0d46.up.railway.app",
  objectStore: "https://objectstore.grudge-studio.com",
  assetsCdn: "https://assets.grudge-studio.com",
  infoApi: "https://info.grudge-studio.com",
  auth: {
    login: `${(process.env.GRUDGE_ID_URL || "https://id.grudge-studio.com").replace(/\/+$/, "")}/login`,
    me: `${(process.env.GRUDGE_ID_URL || "https://id.grudge-studio.com").replace(/\/+$/, "")}/api/auth/me`,
    exchange: `${(process.env.GRUDGE_ID_URL || "https://id.grudge-studio.com").replace(/\/+$/, "")}/api/auth/session/exchange`,
    bridge: `${(process.env.GRUDGE_ID_URL || "https://id.grudge-studio.com").replace(/\/+$/, "")}/api/auth/grudge-bridge`,
    /** Same-origin proxies on this API (Bearer passthrough) */
    proxyAuth: "/api/auth/*",
    proxyCharacters: "/api/characters",
  },
} as const;

/**
 * Canonical REST map for consumers (Open, VoxGrudge, Codex UIs, agents).
 * Prefer same-origin `/api/*` on the SPA (Vercel rewrites) so cookies/CORS stay simple.
 */
function restMap(base: string) {
  const b = base.replace(/\/+$/, "");
  return {
    healthz: `${b}/api/healthz`,
    readyz: `${b}/api/readyz`,
    metrics: `${b}/api/metrics`,
    /** Codex block catalog (250 placeable `cat:<slug>` blocks) */
    blocks: `${b}/api/blocks`,
    blockBySlug: `${b}/api/blocks/{slug}`,
    /** Game definitions / Codex sections */
    definitions: `${b}/api/definitions`,
    definitionsCategory: `${b}/api/definitions/{category}`,
    /** 3D + block asset distribution (license + pack zips) */
    assets: `${b}/api/assets`,
    assetsManifest: `${b}/api/assets/manifest`,
    assetsLicense: `${b}/api/assets/license`,
    assetsPack: `${b}/api/assets/pack/{category}`,
    /** Shared world codes (POST create, GET by code) */
    worldsShare: `${b}/api/worlds`,
    worldsShareByCode: `${b}/api/worlds/{code}`,
    /** Authenticated lobby (Bearer Grudge session) */
    lobbyWorlds: `${b}/api/lobby/worlds`,
    lobbyJoin: `${b}/api/lobby/join`,
    me: `${b}/api/me`,
    /** Play bootstrap — explorer defaults, skill kits, AI contracts */
    playBootstrap: `${b}/api/play/bootstrap`,
    /** Realtime persistent world (same host, WebSocket upgrade) */
    worldWs: `${b.replace(/^http/, "ws")}/api/ws`,
    ssot: `${b}/api/ssot`,
  };
}

router.get("/ssot", (_req, res) => {
  const body = {
    era: "nexus",
    domain: "voxel",
    name: "Mine-Loader / Voxel Realms",
    role: "source_of_truth",
    description:
      "Canonical Codex (blocks), asset catalog, seed/chunk world protocol, and Realms lobby for all Nexus-era voxel Grudge games.",
    version: {
      api: "0.1.0",
      assetCatalog: ASSET_CATALOG_VERSION,
      node: "24",
      three: "0.184.x",
    },
    hosts: {
      edge: EDGE_PUBLIC,
      spa: SPA_PUBLIC,
      api: API_PUBLIC,
    },
    rest: restMap(API_PUBLIC),
    restSameOrigin: restMap(""),
    fleet: {
      ...FLEET,
      note:
        "Identity + characters stay on Grudge ID / Builder Postgres. Voxel worlds, blocks, and asset catalog stay on Mine-Loader Railway Postgres.",
    },
    contracts: {
      placeableBlockPrefix: "cat:",
      seedChunks: {
        mcChunkSize: 16,
        noiseRef: 1024,
        chunkSizes: [16, 32, 64, 96, 128, 256, 512, 1024],
        defaultChunkIdx: 5,
        defaultWorldBlocks: 256,
      },
      auth: {
        bearer: "Grudge session JWT (sso_token from id.grudge-studio.com login)",
        verify: "GET {GRUDGE_ID_URL}/api/auth/me  (fallback Builder)",
        grudgeIdUrlEnv: "GRUDGE_ID_URL",
        grudgeApiBaseEnv: "GRUDGE_API_BASE",
        grudgeBuilderApiEnv: "GRUDGE_BUILDER_API",
        optionalSharedSecret: "SESSION_SECRET or JWT_SECRET (same as grudge-api for local verify)",
        defaults: {
          id: "https://id.grudge-studio.com",
          builder: "https://grudge-api-production-0d46.up.railway.app",
        },
      },
      database: {
        kind: "postgresql",
        env: "DATABASE_URL",
        owner: "Mine-Loader Railway service (single replica) — worlds/blocks/lobby only",
        tables: ["blocks", "players", "shared_worlds", "persistent_worlds", "world_members"],
        note:
          "players.id = Grudge user id (cache). Characters/account bag live on Builder Postgres, not this DB.",
        sharedWithFleet: {
          identity: "JWT from id.grudge-studio.com (same grudge_id / user id)",
          characters: "GET Builder /api/characters with same Bearer",
        },
      },
      assets: {
        spaPublic: "/assets/*",
        cdnEnv: ["OBJECT_STORAGE_PUBLIC_URL", "ASSET_CDN_BASE_URL", "VITE_ASSET_BASE_URL"],
        preferredCdn: FLEET.assetsCdn,
      },
    },
    play: {
      guestExplorer: {
        id: "guest_explorer",
        catalogKey: "box_hero",
        targetHeight: 2.4,
        animPack: "mixamo_box_hero",
        note: "Offline/guest body with full Idle/Walk/Run/Attack clips",
      },
      controls: {
        holdQ: "combat_top / harvest_bottom radial",
        tapQ: "weapon_tool_swap",
        skills: "1-5 weapon · F class · R ultimate",
        block: "E",
        parry: "C",
        dodge: "AA/DD",
      },
      party: { size: 4, crew: ["Bulwark", "Marksman", "Mender"] },
      avatarEditor:
        "https://threejs-rapier-react-three-controll.vercel.app/avatar",
      characterStudio: "https://character.grudge-studio.com?era=warlords",
    },
    consumers: [
      {
        id: "mine-loader",
        url: SPA_PUBLIC,
        uses: ["blocks", "definitions", "lobby", "world-ws", "assets", "play"],
      },
      {
        id: "voxgrudge",
        url: "https://voxgrudge.vercel.app",
        uses: ["blocks", "definitions", "assets"],
      },
      {
        id: "gameopen",
        url: "https://gameopen.vercel.app",
        uses: ["blocks", "definitions", "seed-chunk-contract", "assets"],
      },
    ],
    docs: {
      fleetDeploy: "https://github.com/MolochDaGod/mine-loader/blob/main/docs/FLEET_DEPLOY.md",
      seedChunks: "https://github.com/MolochDaGod/mine-loader/blob/main/docs/SEED_WORLD_CHUNKS.md",
      auth: "https://github.com/MolochDaGod/mine-loader/blob/main/docs/AUTH_GRUDGE.md",
      nexusSsot: "https://github.com/MolochDaGod/mine-loader/blob/main/docs/NEXUS_VOXEL_SSOT.md",
      openapi: "https://github.com/MolochDaGod/mine-loader/blob/main/lib/api-spec/openapi.yaml",
    },
  };
  res.setHeader("Cache-Control", "public, max-age=60");
  res.json(body);
});

/** Friendly alias used by some fleet clients */
router.get("/catalog", async (req, res) => {
  // Redirect semantics without losing query string — same as blocks list
  const q = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  res.redirect(307, `/api/blocks${q}`);
});

export default router;
