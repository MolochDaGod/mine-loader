import { joinRoom, selfId } from "trystero/nostr";
import type { SceneDoc } from "./editorTypes";

export const COOP_APP_ID = "voxel-realms-coop-v1";
export const MY_PEER_ID = selfId;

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
  /** Party id (uppercased tag). Players sharing a non-empty party are friendly
   *  — they can't damage each other. Empty/null = no party = open to PvP. */
  party: string | null;
  /** Visual equipment summary (armor tiers by slot + cosmetic model keys).
   *  Optional for back-compat with older peers; treated as untrusted and
   *  clamp-normalized by the engine on receipt. */
  eq?: {
    armor?: Record<string, string | undefined>;
    cosmetics?: Record<string, string | undefined>;
  } | null;
}

export interface WorldSnapshot {
  seed: number;
  chunkIdx: number;
  tod: number;
  scene: SceneDoc;
}

export interface BlockMsg {
  x: number;
  y: number;
  z: number;
  type: string | null;
}

/** Host→peers foe snapshot (mirrors the engine's FoeSnapshot shape; kept local
 *  so the networking module stays independent of the engine module). */
export interface FoeSnapMsg {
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

/** A relayed Play-mode combat action (mirrors the engine's CoopAction). */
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

/** Peer→host hit report (mirrors the engine's CoopHit). */
export interface HitMsg {
  i: number;
  dmg: number;
}

/** Host→peer player-damage report: foe `i` (host-authoritative) struck this peer
 *  for `dmg`. `aoe` marks an unblockable slam (dodge only). Targeted at one peer;
 *  that peer applies it to its own player (and may parry, reporting back). */
export interface PlayerHitMsg {
  i: number;
  dmg: number;
  aoe: boolean;
}

/** Peer→host parry report: this peer perfectly parried foe `i`'s blow. Targeted
 *  at the host (the foe authority), which staggers that foe and re-broadcasts. */
export interface PlayerParryMsg {
  i: number;
}

/** Player→player PvP hit: the attacker (any client) landed a melee/projectile/
 *  explosion on the targeted player for `dmg`. Targeted at the victim, who
 *  applies it to its own player (own armor / dodge i-frames). NOT host-gated —
 *  the attacker is the authority on its own swing; party friendlies are filtered
 *  out before this is ever sent. */
export interface PvpHitMsg {
  dmg: number;
}

export type CoopStatus = "connecting" | "connected" | "error";

export interface CoopHandlers {
  onPeerJoin?(id: string): void;
  onPeerLeave?(id: string): void;
  onName?(id: string, name: string): void;
  onState?(id: string, s: PeerTransform): void;
  onBlock?(id: string, b: BlockMsg): void;
  /** A shared world snapshot from the host. `isUpdate` is false for the initial
   *  adopt-on-join and true for a later re-broadcast (host changed the world). */
  onWorld?(snap: WorldSnapshot, isUpdate: boolean): void;
  /** Host-authoritative live authored-scene update (props/npcs/colliders/
   *  triggers/paths/spawn). Carries no terrain block edits — those relay live
   *  via `onBlock` — so joiners apply it on top of their existing terrain
   *  without a full world reload. Only accepted from the locked host. */
  onScene?(scene: SceneDoc): void;
  onStatus?(status: CoopStatus): void;
  /** Host→peers foe snapshots (only delivered to non-host peers, from the host). */
  onFoes?(snaps: FoeSnapMsg[]): void;
  /** A relayed combat action from peer `id` (swing / shot) — render it. */
  onAct?(id: string, a: ActionMsg): void;
  /** Peer→host hit report (only delivered to the host). */
  onHit?(h: HitMsg): void;
  /** Host→peer player-damage report (only delivered to the targeted peer, from
   *  the established host). */
  onPlayerHit?(h: PlayerHitMsg): void;
  /** Peer→host parry report (only delivered to the host). */
  onPlayerParry?(h: PlayerParryMsg): void;
  /** Player→player PvP hit (delivered to the targeted victim from any peer). */
  onPvpHit?(h: PvpHitMsg): void;
  /** A relayed transient (non-persisted) terrain change (mining). */
  onTransient?(b: BlockMsg): void;
}

export interface CoopOptions {
  code: string;
  isHost: boolean;
  playerName: string;
  getWorld: () => WorldSnapshot;
  handlers: CoopHandlers;
}

const VALID_CODE = /^[A-Z0-9]{4,12}$/;

export function makeRoomCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) {
    s += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return s;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
}

export function isValidRoomCode(raw: string): boolean {
  return VALID_CODE.test(normalizeRoomCode(raw));
}

type Room = ReturnType<typeof joinRoom>;
type Sender<T> = (data: T, options?: { target?: string | string[] | null }) => Promise<void>;

/**
 * Thin wrapper around a Trystero (serverless WebRTC) room. The host's browser is
 * the world authority: when a peer joins it requests the world snapshot and the
 * host replies. All peers broadcast their play-mode transform and editor block
 * edits. No application server is involved — signaling rides on public relays.
 */
export class CoopSession {
  readonly code: string;
  readonly isHost: boolean;
  readonly selfId = selfId;

  private room: Room;
  private sendStateFn: Sender<PeerTransform>;
  private sendNameFn: Sender<string>;
  private sendBlockFn: Sender<BlockMsg>;
  private sendWorldFn: Sender<WorldSnapshot>;
  private sendSceneFn: Sender<SceneDoc>;
  private sendReqFn: Sender<number>;
  private sendFoesFn: Sender<FoeSnapMsg[]>;
  private sendActFn: Sender<ActionMsg>;
  private sendHitFn: Sender<HitMsg>;
  private sendPlayerHitFn: Sender<PlayerHitMsg>;
  private sendPlayerParryFn: Sender<PlayerParryMsg>;
  private sendPvpHitFn: Sender<PvpHitMsg>;
  private sendTblockFn: Sender<BlockMsg>;

  private handlers: CoopHandlers;
  private playerName: string;
  private getWorld: () => WorldSnapshot;
  private left = false;
  // Joiner-side: the peer we accept the shared world from. Locked to the first
  // responder to our world request (the host) so a non-host peer can't push a
  // world snapshot onto us, and so we only adopt the world once.
  private hostId: string | null = null;

  constructor(opts: CoopOptions) {
    this.code = normalizeRoomCode(opts.code);
    this.isHost = opts.isHost;
    this.playerName = opts.playerName;
    this.getWorld = opts.getWorld;
    this.handlers = opts.handlers;

    let room: Room;
    try {
      room = joinRoom({ appId: COOP_APP_ID }, this.code);
    } catch {
      this.handlers.onStatus?.("error");
      throw new Error("Failed to open co-op room");
    }
    this.room = room;

    const stateAct = room.makeAction<PeerTransform>("state");
    const nameAct = room.makeAction<string>("name");
    const blockAct = room.makeAction<BlockMsg>("block");
    const worldAct = room.makeAction<WorldSnapshot>("world");
    const sceneAct = room.makeAction<SceneDoc>("scene");
    const reqAct = room.makeAction<number>("req");
    const foesAct = room.makeAction<FoeSnapMsg[]>("foes");
    const actAct = room.makeAction<ActionMsg>("act");
    const hitAct = room.makeAction<HitMsg>("hit");
    const phitAct = room.makeAction<PlayerHitMsg>("phit");
    const pparryAct = room.makeAction<PlayerParryMsg>("pparry");
    const pvpAct = room.makeAction<PvpHitMsg>("pvp");
    const tblockAct = room.makeAction<BlockMsg>("tblock");

    this.sendStateFn = stateAct.send;
    this.sendNameFn = nameAct.send;
    this.sendBlockFn = blockAct.send;
    this.sendWorldFn = worldAct.send;
    this.sendSceneFn = sceneAct.send;
    this.sendReqFn = reqAct.send;
    this.sendFoesFn = foesAct.send;
    this.sendActFn = actAct.send;
    this.sendHitFn = hitAct.send;
    this.sendPlayerHitFn = phitAct.send;
    this.sendPlayerParryFn = pparryAct.send;
    this.sendPvpHitFn = pvpAct.send;
    this.sendTblockFn = tblockAct.send;

    stateAct.onMessage = (data, ctx) => {
      if (this.left) return;
      this.handlers.onState?.(ctx.peerId, data);
    };
    nameAct.onMessage = (data, ctx) => {
      if (this.left) return;
      this.handlers.onName?.(ctx.peerId, String(data));
    };
    blockAct.onMessage = (data, ctx) => {
      if (this.left) return;
      this.handlers.onBlock?.(ctx.peerId, data);
    };
    worldAct.onMessage = (data, ctx) => {
      if (this.left || this.isHost) return;
      // Authority: only accept the world from the first responder to our request
      // (the host); ignore world pushes from any other (non-host) peer. We DO
      // accept later snapshots from the locked host so its world regenerations /
      // time-of-day changes re-sync us — flagged as updates, not the first adopt.
      if (this.hostId && this.hostId !== ctx.peerId) return;
      const isUpdate = this.hostId !== null;
      this.hostId = ctx.peerId;
      this.handlers.onWorld?.(data, isUpdate);
    };
    sceneAct.onMessage = (data, ctx) => {
      if (this.left || this.isHost) return;
      // Authority mirror of `world`: only the locked host may push live scene
      // updates. (Accept before the world adopt too, since hostId is set the
      // moment we adopt the host's world on join.)
      if (this.hostId && this.hostId !== ctx.peerId) return;
      this.handlers.onScene?.(data);
    };
    reqAct.onMessage = (_data, ctx) => {
      if (this.left) return;
      if (this.isHost) {
        void this.sendWorldFn(this.getWorld(), { target: ctx.peerId }).catch(
          () => {},
        );
      }
    };
    foesAct.onMessage = (data, ctx) => {
      // foes are host-authoritative: only non-host peers apply them, and only
      // from the established host (the peer we adopted the world from).
      if (this.left || this.isHost) return;
      if (!this.hostId || this.hostId !== ctx.peerId) return;
      this.handlers.onFoes?.(data);
    };
    actAct.onMessage = (data, ctx) => {
      if (this.left) return;
      this.handlers.onAct?.(ctx.peerId, data);
    };
    hitAct.onMessage = (data) => {
      // hit reports are applied only by the host (the foe authority).
      if (this.left || !this.isHost) return;
      this.handlers.onHit?.(data);
    };
    phitAct.onMessage = (data, ctx) => {
      // player-damage reports are host-authoritative: only non-host peers apply
      // them, and only from the established host (the world/foe authority).
      if (this.left || this.isHost) return;
      if (!this.hostId || this.hostId !== ctx.peerId) return;
      this.handlers.onPlayerHit?.(data);
    };
    pparryAct.onMessage = (data) => {
      // parry reports are applied only by the host (the foe authority), mirroring
      // the `hit` channel — a peer reports it parried; the host staggers the foe.
      if (this.left || !this.isHost) return;
      this.handlers.onPlayerParry?.(data);
    };
    pvpAct.onMessage = (data) => {
      // PvP hits are NOT host-authoritative: any peer may strike any other peer.
      // The attacker already filtered out party friendlies; the victim applies
      // the damage to its own player (its own armor / dodge i-frames).
      if (this.left) return;
      this.handlers.onPvpHit?.(data);
    };
    tblockAct.onMessage = (data) => {
      if (this.left) return;
      this.handlers.onTransient?.(data);
    };

    room.onPeerJoin = (id) => {
      void this.sendNameFn(this.playerName, { target: id }).catch(() => {});
      if (!this.isHost) {
        void this.sendReqFn(0, { target: id }).catch(() => {});
      }
      this.handlers.onPeerJoin?.(id);
    };
    room.onPeerLeave = (id) => this.handlers.onPeerLeave?.(id);

    this.handlers.onStatus?.("connecting");
  }

  sendState(s: PeerTransform): void {
    if (!this.left) void this.sendStateFn(s).catch(() => {});
  }

  sendBlock(b: BlockMsg): void {
    if (!this.left) void this.sendBlockFn(b).catch(() => {});
  }

  /** Host-only: push the current world snapshot to ALL connected peers (e.g.
   *  after the host regenerates the world or changes time of day) so joiners
   *  re-sync instead of silently desyncing into the old world. */
  broadcastWorld(): void {
    if (this.left || !this.isHost) return;
    void this.sendWorldFn(this.getWorld()).catch(() => {});
  }

  /** Host only: broadcast the current foe snapshots to all peers (~15Hz). */
  sendFoes(snaps: FoeSnapMsg[]): void {
    if (!this.left && this.isHost) void this.sendFoesFn(snaps).catch(() => {});
  }

  /** Broadcast a local combat action (swing / shot) to all peers. */
  sendAction(a: ActionMsg): void {
    if (!this.left) void this.sendActFn(a).catch(() => {});
  }

  /** Peer→host: report a hit on a foe to the host (the foe authority). No-op for
   *  the host itself (it applies its own hits directly) or before a host is set. */
  sendHit(h: HitMsg): void {
    if (this.left || this.isHost || !this.hostId) return;
    void this.sendHitFn(h, { target: this.hostId }).catch(() => {});
  }

  /** Host→peer: report that foe `i` struck the peer `peerId` for `dmg` (`aoe` =
   *  unblockable slam). Targeted at that peer only; no-op for non-hosts (the host
   *  is the foe authority). */
  sendPlayerHit(peerId: string, i: number, dmg: number, aoe: boolean): void {
    if (this.left || !this.isHost) return;
    void this.sendPlayerHitFn({ i, dmg, aoe }, { target: peerId }).catch(
      () => {},
    );
  }

  /** Peer→host: report a perfect parry of foe `i` to the host (the foe
   *  authority), which staggers it. No-op for the host or before a host is set. */
  sendPlayerParry(i: number): void {
    if (this.left || this.isHost || !this.hostId) return;
    void this.sendPlayerParryFn({ i }, { target: this.hostId }).catch(() => {});
  }

  /** Any client → another player: report a PvP hit on `peerId` for `dmg`.
   *  Targeted at the victim only (not broadcast); the victim applies it to its
   *  own player. No-op before joining. Party filtering happens at the call site
   *  so a friendly hit is never relayed. */
  sendPvpHit(peerId: string, dmg: number): void {
    if (this.left) return;
    void this.sendPvpHitFn({ dmg }, { target: peerId }).catch(() => {});
  }

  /** Broadcast a transient (non-persisted) terrain change (mining) to all peers. */
  sendTransient(b: BlockMsg): void {
    if (!this.left) void this.sendTblockFn(b).catch(() => {});
  }

  /** Host-only: push a live authored-scene update to ALL connected peers (e.g.
   *  after placing/moving/deleting a prop, NPC, collider, trigger, path, or
   *  spawn in the World Editor) so joiners see the change without a full world
   *  reload. Terrain block edits are stripped — they relay live via `sendBlock`
   *  — keeping this payload bounded to authored content. */
  broadcastScene(scene: SceneDoc): void {
    if (this.left || !this.isHost) return;
    void this.sendSceneFn({ ...scene, blockEdits: [] }).catch(() => {});
  }

  setName(name: string): void {
    this.playerName = name;
    if (!this.left) void this.sendNameFn(name).catch(() => {});
  }

  peerCount(): number {
    try {
      return Object.keys(this.room.getPeers()).length;
    } catch {
      return 0;
    }
  }

  leave(): void {
    if (this.left) return;
    this.left = true;
    this.room.onPeerJoin = null;
    this.room.onPeerLeave = null;
    void this.room.leave().catch(() => {});
  }
}
