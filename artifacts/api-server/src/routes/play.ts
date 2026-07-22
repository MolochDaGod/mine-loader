/**
 * Play bootstrap REST — shared contracts for SPA + fleet voxel games.
 * Public (no auth): guest Explorer defaults, skill kit shapes, AI roles.
 */
import { Router, type IRouter } from "express";

const router: IRouter = Router();

const EXPLORER = {
  id: "guest_explorer",
  name: "Explorer",
  raceId: "explorer",
  classId: "explorer",
  catalogKey: "box_hero",
  pipeline: "box_hero",
  targetHeight: 2.4,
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
      spaPlay: "https://mine-loader.vercel.app/#/play",
      characters: "https://mine-loader.vercel.app/#/characters",
      avatarEditor:
        "https://threejs-rapier-react-three-controll.vercel.app/avatar",
      foundry: "https://character.grudge-studio.com?era=warlords",
      assetsCdn: "https://assets.grudge-studio.com",
    },
    practices: {
      alwaysSpawnBody: true,
      fallBackToExplorerIfNoClips: true,
      lastSelectedCharacterOnEnter: true,
      thirdPersonDefault: true,
      boneAliasAttachWeapons: true,
    },
  });
});

export default router;
