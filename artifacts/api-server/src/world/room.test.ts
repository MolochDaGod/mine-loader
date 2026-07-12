import { describe, it, expect, beforeEach } from "vitest";
import type { ServerMessage } from "@workspace/world-protocol";
import { WorldRoom, type Conn } from "./room";

/** A fake connection that records everything the room sends to it. */
class FakeConn implements Conn {
  sent: ServerMessage[] = [];
  constructor(
    public connId: string,
    public playerId: string,
    public name: string,
    public joinedAt: number,
  ) {}
  send(msg: ServerMessage): void {
    this.sent.push(msg);
  }
  /** The last message of a given type this conn received. */
  last<T extends ServerMessage["t"]>(
    t: T,
  ): Extract<ServerMessage, { t: T }> | undefined {
    for (let i = this.sent.length - 1; i >= 0; i--) {
      if (this.sent[i].t === t) {
        return this.sent[i] as Extract<ServerMessage, { t: T }>;
      }
    }
    return undefined;
  }
  count(t: ServerMessage["t"]): number {
    return this.sent.filter((m) => m.t === t).length;
  }
}

function makeRoom() {
  return new WorldRoom(
    "main",
    { seed: 42, chunkIdx: 3, tod: 12, scene: { props: [], blockEdits: [] } },
    [["1,2,3", "stone"]],
  );
}

let room: WorldRoom;
let a: FakeConn;
let b: FakeConn;

beforeEach(() => {
  room = makeRoom();
  a = new FakeConn("connA", "playerA", "Alice", 1000);
  b = new FakeConn("connB", "playerB", "Bob", 2000);
});

describe("WorldRoom join / authority", () => {
  it("elects the first joiner as foe authority and welcomes it with the snapshot", () => {
    room.addPlayer(a, null);
    const w = a.last("welcome");
    expect(w).toBeTruthy();
    expect(w!.foeAuthority).toBe(true);
    expect(w!.id).toBe("connA");
    expect(w!.peers).toEqual([]);
    // snapshot carries world params + the pre-loaded block edit merged back in
    expect(w!.world.seed).toBe(42);
    expect(w!.world.chunkIdx).toBe(3);
    expect(w!.world.tod).toBe(12);
    expect(w!.world.scene.blockEdits).toEqual([
      { x: 1, y: 2, z: 3, type: "stone" },
    ]);
    expect(room.isAuthority("connA")).toBe(true);
    expect(room.playerCount()).toBe(1);
  });

  it("does not make a second joiner the authority and lists existing peers", () => {
    room.addPlayer(a, null);
    room.addPlayer(b, null);
    const w = b.last("welcome");
    expect(w!.foeAuthority).toBe(false);
    expect(w!.peers).toEqual([{ id: "connA", name: "Alice" }]);
    // the existing player is told about the newcomer
    expect(a.last("peerJoin")).toEqual({
      t: "peerJoin",
      id: "connB",
      name: "Bob",
    });
    expect(room.playerCount()).toBe(2);
  });

  it("restores per-player progress only to the joining client", () => {
    const progress = { data: { gold: 7 }, pos: null };
    room.addPlayer(a, progress);
    expect(a.last("welcome")!.progress).toEqual(progress);
  });

  it("re-elects the next-oldest player when the authority leaves", () => {
    room.addPlayer(a, null);
    room.addPlayer(b, null);
    expect(room.isAuthority("connA")).toBe(true);

    room.removePlayer("connA");
    expect(room.isAuthority("connB")).toBe(true);
    // the promoted player is notified
    expect(b.last("role")).toEqual({ t: "role", foeAuthority: true });
    // everyone is told the player left
    expect(b.last("peerLeave")).toEqual({ t: "peerLeave", id: "connA" });
  });
});

describe("WorldRoom message relay", () => {
  beforeEach(() => {
    room.addPlayer(a, null);
    room.addPlayer(b, null);
    a.sent = [];
    b.sent = [];
  });

  it("relays transforms to other players but not back to the sender", () => {
    const ok = room.handleMessage(a, {
      t: "xf",
      p: {
        x: 1,
        y: 2,
        z: 3,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vz: 0,
        held: null,
        inWater: false,
        dead: false,
        embodied: true,
        party: null,
      },
    });
    expect(ok).toBe(true);
    expect(b.last("xf")).toBeTruthy();
    expect(a.count("xf")).toBe(0);
  });

  it("relays the optional equipment blob intact (survives validation)", () => {
    const eq = {
      armor: { helmet: "gold", chest: "iron" },
      cosmetics: { hat: "pirate_hat" },
    };
    const ok = room.handleMessage(a, {
      t: "xf",
      p: {
        x: 1,
        y: 2,
        z: 3,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vz: 0,
        held: "sword_iron",
        inWater: false,
        dead: false,
        embodied: true,
        party: null,
        eq,
      },
    });
    expect(ok).toBe(true);
    const got = b.last("xf") as { p?: { eq?: unknown } } | undefined;
    expect(got?.p?.eq).toEqual(eq);
  });

  it("rejects oversized equipment blobs", () => {
    const armor: Record<string, string> = {};
    for (let i = 0; i < 20; i++) armor[`slot${i}`] = "iron";
    const ok = room.handleMessage(a, {
      t: "xf",
      p: {
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vz: 0,
        held: null,
        inWater: false,
        dead: false,
        embodied: true,
        party: null,
        eq: { armor },
      },
    });
    expect(ok).toBe(false);
  });

  it("rejects malformed messages", () => {
    expect(room.handleMessage(a, { t: "nope" })).toBe(false);
    expect(room.handleMessage(a, null)).toBe(false);
  });

  it("tracks block edits as dirty, relays them, and merges them into snapshots", () => {
    room.handleMessage(a, { t: "blk", x: 5, y: 6, z: 7, b: "dirt" });
    expect(b.last("blk")).toEqual({ t: "blk", x: 5, y: 6, z: 7, b: "dirt" });
    const rows = room.takeDirtyBlocks();
    expect(rows).toContainEqual({ x: 5, y: 6, z: 7, type: "dirt" });
    // pulled-and-cleared
    expect(room.takeDirtyBlocks()).toEqual([]);
    // the new edit is part of the snapshot for future joiners
    const snapEdits = room.snapshot().scene.blockEdits as {
      x: number;
      y: number;
      z: number;
      type: string | null;
    }[];
    expect(snapEdits).toContainEqual({ x: 5, y: 6, z: 7, type: "dirt" });
  });

  it("relays transient block feedback without persisting it", () => {
    room.handleMessage(a, { t: "tblk", x: 1, y: 1, z: 1, b: null });
    expect(b.last("tblk")).toBeTruthy();
    expect(room.takeDirtyBlocks()).toEqual([]);
  });

  it("stores authored scene (dropping blockEdits) and marks it dirty", () => {
    room.handleMessage(a, {
      t: "scene",
      scene: { props: [{ id: "x" }], blockEdits: [{ x: 0, y: 0, z: 0 }] },
    });
    const scene = room.takeDirtyScene();
    expect(scene).toBeTruthy();
    expect(scene!.props).toEqual([{ id: "x" }]);
    expect("blockEdits" in (scene as object)).toBe(false);
    // relayed without the blockEdits too
    expect(b.last("scene")!.scene).not.toHaveProperty("blockEdits");
    // cleared after taking
    expect(room.takeDirtyScene()).toBeNull();
  });

  it("relays Creator custom content (foes/missions/movement) intact and serves it to late joiners", () => {
    // The shape mirrors SceneDoc.custom on the client: authored foe stats,
    // missions, and the active movement preset must survive the relay AND the
    // welcome snapshot verbatim — the joiner engine applies them as-is.
    const custom = {
      foes: [
        {
          id: "f1",
          name: "Magma Tyrant",
          isBoss: true,
          hp: 900,
          speed: 4.5,
          dmg: 22,
          aggro: 40,
          reach: 3,
          windup: 0.6,
          maxStage: 3,
          aoeRadius: 5,
          style: "hammer",
          loot: [{ id: "obsidian", count: 3 }],
        },
      ],
      missions: [
        {
          id: "m1",
          title: "Slay the Tyrant",
          kind: "kill",
          targetId: "f1",
          count: 1,
          rewardXp: 250,
        },
      ],
      movement: [{ id: "p1", name: "Low-G", gravity: 12, jump: 14, speed: 8 }],
      activeMovementId: "p1",
    };
    room.handleMessage(a, {
      t: "scene",
      scene: {
        props: [],
        npcs: [{ id: "n1", behavior: "boss", customFoeId: "f1" }],
        custom,
        blockEdits: [],
      },
    });
    // relayed to the other connected player with custom intact
    const relayed = b.last("scene")!.scene as Record<string, unknown>;
    expect(relayed.custom).toEqual(custom);
    expect(relayed.npcs).toEqual([
      { id: "n1", behavior: "boss", customFoeId: "f1" },
    ]);
    // a late joiner's welcome snapshot carries the same custom content
    const c = new FakeConn("connC", "playerC", "Cara", 3000);
    room.addPlayer(c, null);
    const snap = c.last("welcome")!.world.scene as Record<string, unknown>;
    expect(snap.custom).toEqual(custom);
    // and the persisted (dirty) scene keeps it too
    const dirty = room.takeDirtyScene()! as Record<string, unknown>;
    expect(dirty.custom).toEqual(custom);
  });

  it("updates world meta (tod) and marks it dirty", () => {
    room.handleMessage(a, { t: "wmeta", tod: 18 });
    expect(b.last("wmeta")).toEqual({ t: "wmeta", tod: 18 });
    const meta = room.takeDirtyMeta();
    expect(meta!.tod).toBe(18);
    expect(room.takeDirtyMeta()).toBeNull();
    expect(room.snapshot().tod).toBe(18);
  });

  it("broadcasts a player's new name to others", () => {
    room.handleMessage(a, { t: "name", name: "Alicia" });
    expect(b.last("name")).toEqual({ t: "name", id: "connA", name: "Alicia" });
    // reflected in future peer lists
    const c = new FakeConn("connC", "playerC", "Cara", 3000);
    room.addPlayer(c, null);
    expect(c.last("welcome")!.peers).toContainEqual({
      id: "connA",
      name: "Alicia",
    });
  });
});

describe("WorldRoom combat authority routing", () => {
  beforeEach(() => {
    room.addPlayer(a, null); // authority
    room.addPlayer(b, null); // non-authority
    a.sent = [];
    b.sent = [];
  });

  it("broadcasts foe snapshots only from the authority", () => {
    const foes = [
      { i: 0, x: 0, y: 0, z: 0, ry: 0, hp: 10, st: 0, stg: 0, bz: false },
    ];
    room.handleMessage(b, { t: "foes", f: foes }); // non-authority: ignored
    expect(a.count("foes")).toBe(0);
    room.handleMessage(a, { t: "foes", f: foes }); // authority: relayed
    expect(b.last("foes")!.f).toEqual(foes);
  });

  it("routes foe-hit reports from a peer to the authority", () => {
    room.handleMessage(b, { t: "hit", i: 2, dmg: 5 });
    expect(a.last("hit")).toEqual({ t: "hit", i: 2, dmg: 5 });
  });

  it("routes parry reports from a peer to the authority", () => {
    room.handleMessage(b, { t: "pparry", i: 4 });
    expect(a.last("pparry")).toEqual({ t: "pparry", i: 4 });
  });

  it("lets only the authority deal foe→player damage, targeted at the victim", () => {
    room.handleMessage(b, { t: "phit", target: "connA", i: 1, dmg: 9, aoe: false });
    expect(a.count("phit")).toBe(0); // non-authority phit ignored
    room.handleMessage(a, { t: "phit", target: "connB", i: 1, dmg: 9, aoe: true });
    expect(b.last("phit")).toEqual({ t: "phit", i: 1, dmg: 9, aoe: true });
  });

  it("delivers a pvp hit only to the targeted victim", () => {
    room.handleMessage(b, { t: "pvp", target: "connA", dmg: 3 });
    expect(a.last("pvp")).toEqual({ t: "pvp", dmg: 3 });
    expect(b.count("pvp")).toBe(0);
  });
});

describe("WorldRoom progress persistence", () => {
  it("records the latest progress per player and clears on take", () => {
    room.addPlayer(a, null);
    room.handleMessage(a, { t: "prog", data: { gold: 1 }, pos: null });
    room.handleMessage(a, {
      t: "prog",
      data: { gold: 2 },
      pos: { x: 1, y: 2, z: 3, yaw: 0, pitch: 0 },
    });
    const pending = room.takeProgress();
    expect(pending).toHaveLength(1);
    expect(pending[0].playerId).toBe("playerA");
    expect(pending[0].data).toEqual({ gold: 2 });
    expect(pending[0].pos).toEqual({ x: 1, y: 2, z: 3, yaw: 0, pitch: 0 });
    expect(room.takeProgress()).toEqual([]);
  });

  it("takePlayerProgress pulls one player's pending and leaves the rest", () => {
    room.addPlayer(a, null);
    room.addPlayer(b, null);
    room.handleMessage(a, { t: "prog", data: { gold: 1 }, pos: null });
    room.handleMessage(b, { t: "prog", data: { gold: 2 }, pos: null });
    const taken = room.takePlayerProgress("playerA");
    expect(taken?.playerId).toBe("playerA");
    expect(taken?.data).toEqual({ gold: 1 });
    // taking it again yields nothing; the other player is untouched
    expect(room.takePlayerProgress("playerA")).toBeNull();
    const rest = room.takeProgress();
    expect(rest).toHaveLength(1);
    expect(rest[0].playerId).toBe("playerB");
  });

  it("round-trips a player's position: persisted on prog, restored on rejoin", () => {
    room.addPlayer(a, null);
    const pos = { x: 12.5, y: 40, z: -7.25, yaw: 1.2, pitch: -0.3 };
    room.handleMessage(a, { t: "prog", data: { gold: 9 }, pos });
    const saved = room.takeProgress()[0];
    room.removePlayer("connA");
    // Reconnect with the persisted progress (what the server loads from the DB).
    room.addPlayer(a, { data: saved.data, pos: saved.pos });
    const w = a.last("welcome")!;
    expect(w.progress).toEqual({ data: { gold: 9 }, pos });
    expect(w.progress!.pos).toEqual(pos);
  });
});

describe("WorldRoom flush-failure requeue (no data loss)", () => {
  beforeEach(() => {
    room.addPlayer(a, null);
  });

  it("re-queues block edits so a failed write retries next take", () => {
    room.handleMessage(a, { t: "blk", x: 5, y: 6, z: 7, b: "gold" });
    const taken = room.takeDirtyBlocks();
    expect(taken).toContainEqual({ x: 5, y: 6, z: 7, type: "gold" });
    // simulate a failed DB write → requeue, then a clean retry returns it again
    room.requeueBlocks(taken);
    expect(room.takeDirtyBlocks()).toContainEqual({
      x: 5,
      y: 6,
      z: 7,
      type: "gold",
    });
    expect(room.takeDirtyBlocks()).toEqual([]);
  });

  it("re-queues scene and meta after a failed write", () => {
    room.handleMessage(a, {
      t: "scene",
      scene: { props: [{ id: "p1" }], blockEdits: [] },
    });
    room.handleMessage(a, { t: "wmeta", tod: 6 });
    const scene = room.takeDirtyScene();
    const meta = room.takeDirtyMeta();
    expect(scene).not.toBeNull();
    expect(meta).not.toBeNull();
    // both queues are now empty until we requeue them
    expect(room.takeDirtyScene()).toBeNull();
    expect(room.takeDirtyMeta()).toBeNull();
    room.requeueScene();
    room.requeueMeta();
    expect(room.takeDirtyScene()).not.toBeNull();
    expect(room.takeDirtyMeta()).not.toBeNull();
  });

  it("re-queues progress but never clobbers a newer write", () => {
    room.handleMessage(a, { t: "prog", data: { gold: 1 }, pos: null });
    const taken = room.takeProgress();
    expect(taken[0].data).toEqual({ gold: 1 });
    // a newer write lands before the failed flush is re-queued
    room.handleMessage(a, { t: "prog", data: { gold: 2 }, pos: null });
    room.requeueProgress(taken);
    const after = room.takeProgress();
    expect(after).toHaveLength(1);
    expect(after[0].data).toEqual({ gold: 2 });
  });
});
