import {
  parseClientMessage,
  type ServerMessage,
  type WorldSnapshot,
  type SceneBlob,
  type PeerInfo,
  type ProgressData,
} from "@workspace/world-protocol";

/**
 * One connected client (a single browser tab). `connId` is a per-connection id
 * used as the network peer id for avatar rendering — a player with two tabs is
 * two avatars — while `playerId` is the stable Grudge account id used for
 * persisted progress. `send` is injected so this module stays free of any
 * WebSocket dependency and can be unit-tested with a fake sink.
 */
export interface Conn {
  connId: string;
  playerId: string;
  name: string;
  joinedAt: number;
  send(msg: ServerMessage): void;
}

export interface WorldState {
  seed: number;
  chunkIdx: number;
  tod: number;
  /** Authored scene (props/npcs/colliders/triggers/paths/spawn), no blockEdits. */
  scene: SceneBlob;
}

/** Latest per-player progress awaiting persistence. */
export interface PendingProgress {
  playerId: string;
  data: SceneBlob;
  pos: ProgressData["pos"];
}

function key(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

/** Drop any terrain blockEdits from an authored-scene blob (terrain diffs are
 *  tracked separately, one row per cell). */
function authoredOnly(scene: SceneBlob): SceneBlob {
  const { blockEdits: _drop, ...rest } = scene as Record<string, unknown>;
  return rest as SceneBlob;
}

/**
 * In-memory authoritative state for a single persistent world. Holds the world
 * params + authored scene + the running terrain block-edit diff, the set of
 * connected players, and the elected foe-simulation authority. It validates and
 * relays the wire protocol and tracks what has changed since the last DB flush.
 *
 * This class is deliberately persistence-agnostic: the surrounding server feeds
 * it loaded state on construction and polls the `take*Dirty` methods to flush.
 * That keeps the relay/authority logic unit-testable without a database.
 */
export class WorldRoom {
  readonly id: string;
  private seed: number;
  private chunkIdx: number;
  private tod: number;
  private scene: SceneBlob;

  /** cell key → block type name (or null for an authored-air edit). */
  private readonly blockEdits: Map<string, string | null>;
  private readonly dirtyBlocks = new Set<string>();
  private sceneDirty = false;
  private metaDirty = false;

  private readonly players = new Map<string, Conn>();
  /** connId of the client that runs foe AI for everyone (first-joined wins). */
  private authorityConnId: string | null = null;

  /** playerId → latest progress, persisted on the flush loop and on disconnect. */
  private readonly pendingProgress = new Map<string, PendingProgress>();

  constructor(
    id: string,
    initial: WorldState,
    blockEdits: Iterable<readonly [string, string | null]>,
  ) {
    this.id = id;
    this.seed = initial.seed;
    this.chunkIdx = initial.chunkIdx;
    this.tod = initial.tod;
    this.scene = authoredOnly(initial.scene ?? {});
    this.blockEdits = new Map(blockEdits);
  }

  playerCount(): number {
    return this.players.size;
  }

  /** True if the room still holds un-persisted state. Used by the idle-room
   *  evictor to refuse unloading a room whose dirty queues haven't drained
   *  (e.g. a flush is still pending or last flush failed and re-queued). */
  hasPendingState(): boolean {
    return (
      this.dirtyBlocks.size > 0 ||
      this.sceneDirty ||
      this.metaDirty ||
      this.pendingProgress.size > 0
    );
  }

  /** The full snapshot a joining client adopts: world params + authored scene
   *  with the live terrain edits merged back into `scene.blockEdits`. */
  snapshot(): WorldSnapshot {
    const edits = [...this.blockEdits.entries()].map(([k, type]) => {
      const [x, y, z] = k.split(",").map(Number);
      return { x, y, z, type };
    });
    return {
      seed: this.seed,
      chunkIdx: this.chunkIdx,
      tod: this.tod,
      scene: { ...this.scene, blockEdits: edits },
    };
  }

  private peerList(exceptConnId?: string): PeerInfo[] {
    const out: PeerInfo[] = [];
    for (const c of this.players.values()) {
      if (c.connId === exceptConnId) continue;
      out.push({ id: c.connId, name: c.name });
    }
    return out;
  }

  private broadcast(msg: ServerMessage, exceptConnId?: string): void {
    for (const c of this.players.values()) {
      if (c.connId === exceptConnId) continue;
      c.send(msg);
    }
  }

  private sendTo(connId: string, msg: ServerMessage): void {
    this.players.get(connId)?.send(msg);
  }

  /** Register a new connection: elect it as authority if it's the first in,
   *  send it the welcome snapshot (+ its restored progress), and announce it to
   *  everyone else. */
  addPlayer(conn: Conn, progress: ProgressData | null): void {
    if (!this.authorityConnId) this.authorityConnId = conn.connId;
    const isAuthority = this.authorityConnId === conn.connId;

    conn.send({
      t: "welcome",
      id: conn.connId,
      foeAuthority: isAuthority,
      world: this.snapshot(),
      progress,
      peers: this.peerList(conn.connId),
    });

    this.broadcast(
      { t: "peerJoin", id: conn.connId, name: conn.name },
      conn.connId,
    );
    this.players.set(conn.connId, conn);
  }

  /** Drop a connection, re-electing the foe authority if it was the one leaving,
   *  and announce the departure. */
  removePlayer(connId: string): void {
    const existing = this.players.get(connId);
    if (!existing) return;
    this.players.delete(connId);

    if (this.authorityConnId === connId) {
      this.authorityConnId = null;
      let oldest: Conn | null = null;
      for (const c of this.players.values()) {
        if (!oldest || c.joinedAt < oldest.joinedAt) oldest = c;
      }
      if (oldest) {
        this.authorityConnId = oldest.connId;
        oldest.send({ t: "role", foeAuthority: true });
      }
    }

    this.broadcast({ t: "peerLeave", id: connId });
  }

  isAuthority(connId: string): boolean {
    return this.authorityConnId === connId;
  }

  /** Validate + handle one raw inbound message from `conn`. Returns false when
   *  the payload failed validation (so the caller can rate-limit garbage). */
  handleMessage(conn: Conn, raw: unknown): boolean {
    const msg = parseClientMessage(raw);
    if (!msg) return false;

    switch (msg.t) {
      case "xf":
        this.broadcast({ t: "xf", id: conn.connId, p: msg.p }, conn.connId);
        break;
      case "name": {
        conn.name = msg.name;
        const stored = this.players.get(conn.connId);
        if (stored) stored.name = msg.name;
        this.broadcast(
          { t: "name", id: conn.connId, name: msg.name },
          conn.connId,
        );
        break;
      }
      case "blk": {
        this.blockEdits.set(key(msg.x, msg.y, msg.z), msg.b);
        this.dirtyBlocks.add(key(msg.x, msg.y, msg.z));
        this.broadcast(
          { t: "blk", x: msg.x, y: msg.y, z: msg.z, b: msg.b },
          conn.connId,
        );
        break;
      }
      case "tblk":
        // Transient (mining feedback) — relayed but never persisted.
        this.broadcast(
          { t: "tblk", x: msg.x, y: msg.y, z: msg.z, b: msg.b },
          conn.connId,
        );
        break;
      case "scene":
        this.scene = authoredOnly(msg.scene);
        this.sceneDirty = true;
        this.broadcast({ t: "scene", scene: this.scene }, conn.connId);
        break;
      case "wmeta":
        this.tod = msg.tod;
        this.metaDirty = true;
        this.broadcast({ t: "wmeta", tod: msg.tod }, conn.connId);
        break;
      case "act":
        this.broadcast({ t: "act", id: conn.connId, a: msg.a }, conn.connId);
        break;
      case "foes":
        // Only the elected authority's foe sim is broadcast to everyone else.
        if (this.isAuthority(conn.connId)) {
          this.broadcast({ t: "foes", f: msg.f }, conn.connId);
        }
        break;
      case "hit":
        // Foe-hit report → routed to the foe authority, which applies it.
        if (this.authorityConnId && this.authorityConnId !== conn.connId) {
          this.sendTo(this.authorityConnId, {
            t: "hit",
            i: msg.i,
            dmg: msg.dmg,
          });
        }
        break;
      case "phit":
        // Foe→player damage: only the authority may issue it, targeted at a peer.
        if (this.isAuthority(conn.connId)) {
          this.sendTo(msg.target, {
            t: "phit",
            i: msg.i,
            dmg: msg.dmg,
            aoe: msg.aoe,
          });
        }
        break;
      case "pparry":
        // Parry report → routed to the foe authority, which staggers the foe.
        if (this.authorityConnId && this.authorityConnId !== conn.connId) {
          this.sendTo(this.authorityConnId, { t: "pparry", i: msg.i });
        }
        break;
      case "pvp":
        // Player-vs-player hit: any attacker → the targeted victim only.
        this.sendTo(msg.target, { t: "pvp", dmg: msg.dmg });
        break;
      case "prog":
        this.pendingProgress.set(conn.playerId, {
          playerId: conn.playerId,
          data: msg.data,
          pos: msg.pos,
        });
        break;
    }
    return true;
  }

  // --- dirty-state accessors for the persistence layer ---------------------

  /** Pull and clear the pending terrain edits as DB-ready rows. */
  takeDirtyBlocks(): { x: number; y: number; z: number; type: string | null }[] {
    if (this.dirtyBlocks.size === 0) return [];
    const rows = [...this.dirtyBlocks].map((k) => {
      const [x, y, z] = k.split(",").map(Number);
      return { x, y, z, type: this.blockEdits.get(k) ?? null };
    });
    this.dirtyBlocks.clear();
    return rows;
  }

  /** Pull and clear the pending authored-scene change, if any. */
  takeDirtyScene(): SceneBlob | null {
    if (!this.sceneDirty) return null;
    this.sceneDirty = false;
    return this.scene;
  }

  /** Pull and clear the pending world-meta (seed/chunkIdx/tod) change, if any. */
  takeDirtyMeta(): WorldState | null {
    if (!this.metaDirty) return null;
    this.metaDirty = false;
    return {
      seed: this.seed,
      chunkIdx: this.chunkIdx,
      tod: this.tod,
      scene: this.scene,
    };
  }

  /** Pull and clear all pending per-player progress writes. */
  takeProgress(): PendingProgress[] {
    if (this.pendingProgress.size === 0) return [];
    const out = [...this.pendingProgress.values()];
    this.pendingProgress.clear();
    return out;
  }

  /** Pull and clear one player's pending progress (used to persist immediately
   *  when that player disconnects). Returns null if nothing is pending. */
  takePlayerProgress(playerId: string): PendingProgress | null {
    const p = this.pendingProgress.get(playerId);
    if (!p) return null;
    this.pendingProgress.delete(playerId);
    return p;
  }

  // --- requeue accessors: restore dirty state when a flush write fails so a
  //     transient DB error retries on the next tick instead of losing data ----

  /** Re-mark block cells dirty (the values still live in `blockEdits`). */
  requeueBlocks(rows: { x: number; y: number; z: number }[]): void {
    for (const r of rows) this.dirtyBlocks.add(`${r.x},${r.y},${r.z}`);
  }

  /** Re-mark the authored scene dirty after a failed write. */
  requeueScene(): void {
    this.sceneDirty = true;
  }

  /** Re-mark world-meta dirty after a failed write. */
  requeueMeta(): void {
    this.metaDirty = true;
  }

  /** Re-queue progress writes, but never clobber a newer write that arrived
   *  for the same player between the take and the failed flush. */
  requeueProgress(pending: PendingProgress[]): void {
    for (const p of pending) {
      if (!this.pendingProgress.has(p.playerId)) {
        this.pendingProgress.set(p.playerId, p);
      }
    }
  }
}
