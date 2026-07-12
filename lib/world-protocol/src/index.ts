import { z } from "zod/v4";

/**
 * Shared wire protocol for the server-authoritative persistent world.
 *
 * Both the api-server (authority) and the voxelcraft client speak these message
 * shapes over a single WebSocket. The design intentionally mirrors the existing
 * peer-to-peer co-op message types (`state`/`block`/`act`/`hit`/…) so the engine
 * can reuse its remote-player rendering and apply-remote-edit code paths — the
 * only difference is that the server, not a host browser, is the authority that
 * validates and relays.
 *
 * Every message carries a discriminant `t`. Client→server messages are
 * validated server-side (never trust the client). Authored scenes are treated as
 * opaque JSON here and re-normalised on the client.
 */

/** Default room id for the single shared world this milestone ships. */
export const MAIN_WORLD_ID = "main";

/** Compact visual-equipment snapshot relayed with the transform: armor slot →
 *  material tier, cosmetic slot → model key. The server only bounds-checks it;
 *  clients clamp-normalize again at the render boundary. */
export interface EquipmentBlob {
  armor?: Record<string, string | undefined>;
  cosmetics?: Record<string, string | undefined>;
}

/** A player's broadcast transform (mirror of the engine RemotePlayerState). */
export interface PeerTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  held: string | null;
  inWater: boolean;
  dead: boolean;
  embodied: boolean;
  party: string | null;
  /** Optional visual equipment (armor tiers + cosmetics) — relayed opaquely. */
  eq?: EquipmentBlob | null;
}

/** A foe snapshot from the elected foe-authority client (mirror of FoeSnapshot). */
export interface FoeSnap {
  i: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  hp: number;
  st: number;
  stg: number;
  bz: boolean;
}

/** A relayed Play-mode combat action (mirror of the engine CoopAction). */
export type ActionMsg =
  | { kind: "melee" }
  | {
      kind: "shoot";
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
    }
  | {
      kind: "spell";
      spell: "fireball" | "blizzard" | "heal" | "barrier" | "push";
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
    }
  | {
      kind: "throw";
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
      explode: boolean;
    };

/** Opaque authored-scene blob (full SceneDoc; normalised on the client). */
export type SceneBlob = Record<string, unknown>;

/** A full world snapshot handed to a client on join. `scene` here INCLUDES the
 *  authoritative terrain block edits merged into `scene.blockEdits` so the
 *  client can regenerate the exact shared world from seed + scene. */
export interface WorldSnapshot {
  seed: number;
  chunkIdx: number;
  tod: number;
  scene: SceneBlob;
}

/** Persisted per-player progress carried back to the client on join. */
export interface ProgressData {
  data: SceneBlob;
  pos: { x: number; y: number; z: number; yaw: number; pitch: number } | null;
}

export interface PeerInfo {
  id: string;
  name: string;
}

// ---------------------------------------------------------------------------
// Client → Server
// ---------------------------------------------------------------------------

export type ClientMessage =
  | { t: "xf"; p: PeerTransform }
  | { t: "name"; name: string }
  | { t: "blk"; x: number; y: number; z: number; b: string | null }
  | { t: "tblk"; x: number; y: number; z: number; b: string | null }
  | { t: "scene"; scene: SceneBlob }
  | { t: "wmeta"; tod: number }
  | { t: "act"; a: ActionMsg }
  | { t: "foes"; f: FoeSnap[] }
  | { t: "hit"; i: number; dmg: number }
  | { t: "phit"; target: string; i: number; dmg: number; aoe: boolean }
  | { t: "pparry"; i: number }
  | { t: "pvp"; target: string; dmg: number }
  | {
      t: "prog";
      data: SceneBlob;
      pos: {
        x: number;
        y: number;
        z: number;
        yaw: number;
        pitch: number;
      } | null;
    };

// ---------------------------------------------------------------------------
// Server → Client
// ---------------------------------------------------------------------------

export type ServerMessage =
  | {
      t: "welcome";
      id: string;
      foeAuthority: boolean;
      world: WorldSnapshot;
      progress: ProgressData | null;
      peers: PeerInfo[];
    }
  | { t: "peerJoin"; id: string; name: string }
  | { t: "peerLeave"; id: string }
  | { t: "name"; id: string; name: string }
  | { t: "xf"; id: string; p: PeerTransform }
  | { t: "blk"; x: number; y: number; z: number; b: string | null }
  | { t: "tblk"; x: number; y: number; z: number; b: string | null }
  | { t: "scene"; scene: SceneBlob }
  | { t: "wmeta"; tod: number }
  | { t: "act"; id: string; a: ActionMsg }
  | { t: "foes"; f: FoeSnap[] }
  | { t: "phit"; i: number; dmg: number; aoe: boolean }
  | { t: "hit"; i: number; dmg: number }
  | { t: "pparry"; i: number }
  | { t: "pvp"; dmg: number }
  | { t: "role"; foeAuthority: boolean };

// ---------------------------------------------------------------------------
// Validation (server-side, for inbound client messages)
// ---------------------------------------------------------------------------

const finite = z.number().finite();
/** A coordinate-sized integer guard so a single edit can't address far outside
 *  any sane world (also rejects NaN/Infinity). */
const coord = z.number().int().gte(-100_000).lte(100_000);
const blockType = z.string().min(1).max(64).nullable();
const sceneBlob = z.record(z.string(), z.unknown());

/** Bounded slot→string map for the equipment blob: at most 8 short keys with
 *  short values, so a hostile client can't inflate relayed transforms. */
const eqSlotMap = z
  .record(z.string().max(16), z.string().max(64))
  .refine((m) => Object.keys(m).length <= 8, "too many slots");

const equipmentBlob = z.object({
  armor: eqSlotMap.optional(),
  cosmetics: eqSlotMap.optional(),
});

const peerTransform = z.object({
  x: finite,
  y: finite,
  z: finite,
  yaw: finite,
  pitch: finite,
  vx: finite,
  vz: finite,
  held: z.string().max(64).nullable(),
  inWater: z.boolean(),
  dead: z.boolean(),
  embodied: z.boolean(),
  party: z.string().max(16).nullable(),
  eq: equipmentBlob.nullish(),
});

const foeSnap = z.object({
  i: z.number().int(),
  x: finite,
  y: finite,
  z: finite,
  ry: finite,
  hp: finite,
  st: z.number().int(),
  stg: z.number().int(),
  bz: z.boolean(),
});

const actionMsg = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("melee") }),
  z.object({
    kind: z.literal("shoot"),
    ox: finite,
    oy: finite,
    oz: finite,
    dx: finite,
    dy: finite,
    dz: finite,
  }),
  // spell casts relay origin + direction; the relay MUST know this shape or it
  // strips the message (same invariant as PeerTransform fields)
  z.object({
    kind: z.literal("spell"),
    spell: z.enum(["fireball", "blizzard", "heal", "barrier", "push"]),
    ox: finite,
    oy: finite,
    oz: finite,
    dx: finite,
    dy: finite,
    dz: finite,
  }),
  // thrown items (bombs) relay origin + launch direction; the relay MUST know
  // this shape or it strips the message (same invariant as PeerTransform)
  z.object({
    kind: z.literal("throw"),
    ox: finite,
    oy: finite,
    oz: finite,
    dx: finite,
    dy: finite,
    dz: finite,
    explode: z.boolean(),
  }),
]);

const posLite = z
  .object({
    x: finite,
    y: finite,
    z: finite,
    yaw: finite,
    pitch: finite,
  })
  .nullable();

const clientMessage = z.discriminatedUnion("t", [
  z.object({ t: z.literal("xf"), p: peerTransform }),
  z.object({ t: z.literal("name"), name: z.string().min(1).max(40) }),
  z.object({
    t: z.literal("blk"),
    x: coord,
    y: coord,
    z: coord,
    b: blockType,
  }),
  z.object({
    t: z.literal("tblk"),
    x: coord,
    y: coord,
    z: coord,
    b: blockType,
  }),
  z.object({ t: z.literal("scene"), scene: sceneBlob }),
  z.object({ t: z.literal("wmeta"), tod: z.number().gte(0).lte(24) }),
  z.object({ t: z.literal("act"), a: actionMsg }),
  z.object({ t: z.literal("foes"), f: z.array(foeSnap).max(256) }),
  z.object({ t: z.literal("hit"), i: z.number().int(), dmg: finite }),
  z.object({
    t: z.literal("phit"),
    target: z.string().min(1).max(64),
    i: z.number().int(),
    dmg: finite,
    aoe: z.boolean(),
  }),
  z.object({ t: z.literal("pparry"), i: z.number().int() }),
  z.object({
    t: z.literal("pvp"),
    target: z.string().min(1).max(64),
    dmg: finite,
  }),
  z.object({ t: z.literal("prog"), data: sceneBlob, pos: posLite }),
]);

/** Parse + validate a raw inbound client message; returns null when invalid. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  const result = clientMessage.safeParse(raw);
  return result.success ? (result.data as ClientMessage) : null;
}

/** Serialise a server message for sending over the socket. */
export function encode(msg: ServerMessage): string {
  return JSON.stringify(msg);
}
