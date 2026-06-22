import type { Server as HttpServer } from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { db, playersTable } from "@workspace/db";
import {
  encode,
  MAIN_WORLD_ID,
  type ServerMessage,
} from "@workspace/world-protocol";
import { verifyGrudgeSession, type GrudgeUser } from "../lib/grudge";
import { logger } from "../lib/logger";
import { bus } from "../runtime/eventBus";
import { onShutdown } from "../runtime/lifecycle";
import { WorldRoom } from "./room";
import {
  loadOrCreateWorld,
  loadBlockEdits,
  loadProgress,
  flushBlocks,
  flushScene,
  flushMeta,
  flushProgress,
  ensurePublicWorld,
  canAccessWorld,
} from "./persistence";

/** WebSocket path the realtime persistent-world server listens on (behind the
 *  shared `/api` proxy route). */
const WORLD_PATH = "/api/world";
/** Cap a single inbound frame (authored scenes can be a few hundred KB). */
const MAX_PAYLOAD = 2 * 1024 * 1024;
/** How often dirty world/progress state is flushed to Postgres. */
const FLUSH_INTERVAL_MS = 5_000;
/** Liveness ping cadence; a socket that misses a round is terminated. */
const HEARTBEAT_MS = 30_000;
/** Soft per-connection inbound message budget per second (drops floods). */
const MSG_PER_SEC = 120;

interface RoomEntry {
  room: WorldRoom;
  /** Timestamp (ms) the room last became empty, or null while it has players.
   *  Drives idle eviction; set on load (rooms start empty) and on the last
   *  disconnect, cleared when a player joins. */
  lastEmptyAt: number | null;
}

/** How long a non-public room may sit empty before it's flushed and unloaded
 *  from memory (it reloads on demand from Postgres on the next join). */
const ROOM_IDLE_MS = 60_000;
/** How often the idle-room sweep runs. */
const ROOM_SWEEP_MS = 30_000;

/** Lazily-loaded rooms by id. Rooms are loaded on demand on first join and
 *  unloaded when they've sat empty past {@link ROOM_IDLE_MS} (except the
 *  always-on public world, which stays resident). */
const rooms = new Map<string, RoomEntry>();
const roomLoads = new Map<string, Promise<RoomEntry>>();

async function getRoom(worldId: string): Promise<RoomEntry> {
  const existing = rooms.get(worldId);
  if (existing) return existing;
  const pending = roomLoads.get(worldId);
  if (pending) return pending;

  const load = (async () => {
    const state = await loadOrCreateWorld(worldId);
    const edits = await loadBlockEdits(worldId);
    const entry: RoomEntry = {
      room: new WorldRoom(worldId, state, edits),
      lastEmptyAt: Date.now(),
    };
    rooms.set(worldId, entry);
    roomLoads.delete(worldId);
    bus.emit("world.room.loaded", { worldId });
    return entry;
  })();
  roomLoads.set(worldId, load);
  return load;
}

/** Flush dirty state, then unload rooms that have sat empty past the idle
 *  window. The public world is never evicted. Re-checks emptiness/dirtiness
 *  after the (async) flush so a room a player just rejoined — or one whose
 *  flush failed and re-queued — is kept resident. */
async function sweepIdleRooms(): Promise<void> {
  const now = Date.now();
  const candidates: string[] = [];
  for (const [worldId, entry] of rooms) {
    if (worldId === MAIN_WORLD_ID) continue;
    if (
      entry.room.playerCount() === 0 &&
      entry.lastEmptyAt !== null &&
      now - entry.lastEmptyAt > ROOM_IDLE_MS
    ) {
      candidates.push(worldId);
    }
  }
  if (candidates.length === 0) return;

  await flushAll();

  for (const worldId of candidates) {
    const entry = rooms.get(worldId);
    if (
      entry &&
      entry.room.playerCount() === 0 &&
      entry.lastEmptyAt !== null &&
      Date.now() - entry.lastEmptyAt > ROOM_IDLE_MS &&
      !entry.room.hasPendingState()
    ) {
      rooms.delete(worldId);
      bus.emit("world.room.evicted", { worldId });
      logger.info({ worldId }, "Idle world room unloaded");
    }
  }
}

/** Live count of players currently connected to a room (0 if not loaded). */
export function getRoomPlayerCount(worldId: string): number {
  return rooms.get(worldId)?.room.playerCount() ?? 0;
}

/** Upsert the verified Grudge identity into `players` (identity only). */
async function upsertPlayer(user: GrudgeUser): Promise<void> {
  const displayName = user.displayName ?? user.username ?? user.id;
  await db
    .insert(playersTable)
    .values({
      id: user.id,
      grudgeId: user.grudgeId ?? null,
      username: user.username ?? null,
      displayName,
    })
    .onConflictDoUpdate({
      target: playersTable.id,
      set: {
        grudgeId: user.grudgeId ?? null,
        username: user.username ?? null,
        displayName,
        updatedAt: new Date(),
      },
    });
}

/** The currently-running flush, if any. `take*()` and `requeue*()` are not safe
 *  to interleave (a slow flush A could re-queue a stale snapshot after a later
 *  flush B already persisted a newer value), so cycles must never overlap. */
let flushInFlight: Promise<void> | null = null;

/** Flush every loaded room's dirty state to the database, serialized so cycles
 *  never run concurrently: a call made while one is in flight just awaits the
 *  in-flight one instead of starting a racing second pass. Each piece is written
 *  independently and, on failure, re-queued into the room so a transient DB
 *  error retries on the next tick instead of permanently losing authoritative
 *  state (the dirty queues are only cleared once their write has committed). */
function flushAll(): Promise<void> {
  if (flushInFlight) return flushInFlight;
  flushInFlight = flushRooms().finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}

async function flushRooms(): Promise<void> {
  const startedAt = Date.now();
  let flushedWorlds = 0;
  for (const [worldId, { room }] of rooms) {
    let didWork = false;
    const blocks = room.takeDirtyBlocks();
    if (blocks.length) {
      didWork = true;
      try {
        await flushBlocks(worldId, blocks);
      } catch (err) {
        room.requeueBlocks(blocks);
        logger.error({ err, worldId }, "World block flush failed (re-queued)");
      }
    }

    const meta = room.takeDirtyMeta();
    if (meta) {
      didWork = true;
      // Meta carries the scene too, so a meta write subsumes a pending scene.
      try {
        await flushMeta(worldId, meta);
      } catch (err) {
        room.requeueMeta();
        logger.error({ err, worldId }, "World meta flush failed (re-queued)");
      }
    } else {
      const scene = room.takeDirtyScene();
      if (scene) {
        didWork = true;
        try {
          await flushScene(worldId, scene);
        } catch (err) {
          room.requeueScene();
          logger.error(
            { err, worldId },
            "World scene flush failed (re-queued)",
          );
        }
      }
    }

    const progress = room.takeProgress();
    if (progress.length) {
      didWork = true;
      try {
        await flushProgress(worldId, progress);
      } catch (err) {
        room.requeueProgress(progress);
        logger.error(
          { err, worldId },
          "World progress flush failed (re-queued)",
        );
      }
    }

    if (didWork) flushedWorlds += 1;
  }

  if (flushedWorlds > 0) {
    bus.emit("world.flushed", {
      worlds: flushedWorlds,
      durationMs: Date.now() - startedAt,
    });
  }
}

interface SocketState {
  isAlive: boolean;
  windowStart: number;
  count: number;
}

/**
 * Attach the realtime persistent-world WebSocket server to the shared HTTP
 * server. Connections authenticate with a Grudge session token (query param,
 * since browsers can't set Authorization on a WebSocket handshake); each socket
 * joins a {@link WorldRoom} that relays the co-op protocol and owns the
 * authoritative world. A background loop batches dirty state to Postgres.
 */
export function attachWorldServer(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });
  const sockState = new WeakMap<WebSocket, SocketState>();

  // Ensure the always-on shared world row exists and is public, so any signed-in
  // player can join it without a membership row.
  void ensurePublicWorld(MAIN_WORLD_ID, "Main World").catch((err) => {
    logger.error({ err }, "Failed to ensure public world");
  });

  server.on("upgrade", (req, socket, head) => {
    let pathname = "";
    let token: string | null = null;
    let worldId = MAIN_WORLD_ID;
    try {
      const url = new URL(req.url ?? "", "http://localhost");
      pathname = url.pathname;
      token = url.searchParams.get("token");
      worldId = url.searchParams.get("world") || MAIN_WORLD_ID;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== WORLD_PATH) {
      // Not ours — leave it for any other upgrade handler, or drop it.
      return;
    }

    void (async () => {
      const user = await verifyGrudgeSession(token);
      if (!user) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      // Enforce membership on the realtime handshake (mirrors the lobby `join`
      // check): the public world is open to any signed-in player; a private
      // world only admits its owner + members. A non-existent world id is
      // refused, so authenticated users still can't conjure arbitrary rooms.
      let allowed = false;
      try {
        allowed = await canAccessWorld(worldId, user.id);
      } catch (err) {
        logger.error({ err, worldId }, "World access check failed");
        socket.write("HTTP/1.1 500 Internal Server Error\r\n\r\n");
        socket.destroy();
        return;
      }
      if (!allowed) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }
      try {
        await upsertPlayer(user);
      } catch (err) {
        logger.error({ err }, "World upsert player failed");
        socket.write("HTTP/1.1 500 Internal Server Error\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, { user, worldId });
      });
    })();
  });

  wss.on(
    "connection",
    (ws: WebSocket, ctx: { user: GrudgeUser; worldId: string }) => {
      sockState.set(ws, { isAlive: true, windowStart: Date.now(), count: 0 });
      const connId = randomUUID();

      void (async () => {
        let entry: RoomEntry;
        try {
          entry = await getRoom(ctx.worldId);
        } catch (err) {
          logger.error({ err }, "World room load failed");
          ws.close(1011, "world load failed");
          return;
        }
        const { room } = entry;

        const send = (msg: ServerMessage) => {
          if (ws.readyState === WebSocket.OPEN) ws.send(encode(msg));
        };
        const conn = {
          connId,
          playerId: ctx.user.id,
          name: ctx.user.displayName ?? ctx.user.username ?? "Player",
          joinedAt: Date.now(),
          send,
        };

        let progress = null;
        try {
          progress = await loadProgress(ctx.user.id, ctx.worldId);
        } catch (err) {
          logger.error({ err }, "World progress load failed");
        }

        if (ws.readyState !== WebSocket.OPEN) return;
        room.addPlayer(conn, progress);
        // Room is occupied again — cancel any pending idle eviction.
        entry.lastEmptyAt = null;
        bus.emit("player.connected", {
          playerId: ctx.user.id,
          worldId: ctx.worldId,
          connId,
        });

        ws.on("message", (raw) => {
          const st = sockState.get(ws);
          if (st) {
            const now = Date.now();
            if (now - st.windowStart > 1000) {
              st.windowStart = now;
              st.count = 0;
            }
            if (++st.count > MSG_PER_SEC) return; // drop flood
          }
          let parsed: unknown;
          try {
            parsed = JSON.parse(raw.toString());
          } catch {
            return;
          }
          room.handleMessage(conn, parsed);
        });

        ws.on("close", () => {
          room.removePlayer(connId);
          bus.emit("player.disconnected", {
            playerId: ctx.user.id,
            worldId: ctx.worldId,
            connId,
          });
          // If that was the last player, start the idle-eviction clock.
          if (room.playerCount() === 0) entry.lastEmptyAt = Date.now();
          // Persist this player's latest progress immediately on disconnect so
          // recent inventory/stats/position aren't stranded until the next
          // periodic flush (or lost if the process restarts in between).
          const pending = room.takePlayerProgress(conn.playerId);
          if (pending) {
            void flushProgress(ctx.worldId, [pending]).catch((err) => {
              room.requeueProgress([pending]);
              logger.error(
                { err, worldId: ctx.worldId },
                "World disconnect progress flush failed (re-queued)",
              );
            });
          }
        });
      })();

      ws.on("pong", () => {
        const st = sockState.get(ws);
        if (st) st.isAlive = true;
      });

      ws.on("error", (err) => {
        logger.warn({ err }, "World socket error");
      });
    },
  );

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      const st = sockState.get(ws);
      if (st && !st.isAlive) {
        ws.terminate();
        continue;
      }
      if (st) st.isAlive = false;
      try {
        ws.ping();
      } catch {
        /* ignore */
      }
    }
  }, HEARTBEAT_MS);

  const flushTimer = setInterval(() => {
    void flushAll();
  }, FLUSH_INTERVAL_MS);

  const sweepTimer = setInterval(() => {
    void sweepIdleRooms().catch((err) => {
      logger.error({ err }, "Idle room sweep failed");
    });
  }, ROOM_SWEEP_MS);

  // Register the world's graceful shutdown with the central lifecycle so order
  // is explicit (world flush → … → http close) and the process actually exits.
  // Returns a promise the lifecycle awaits, so the final flush completes before
  // connections are dropped — world state survives a Reserved-VM redeploy.
  onShutdown("world-server", async () => {
    clearInterval(heartbeat);
    clearInterval(flushTimer);
    clearInterval(sweepTimer);
    // Wait for any in-flight flush to settle, then run one final guaranteed pass
    // so last-moment dirty state is persisted before connections are dropped.
    try {
      await Promise.resolve(flushInFlight).catch(() => {});
      await flushAll();
    } finally {
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    }
  });

  logger.info({ path: WORLD_PATH }, "Persistent world server attached");
}
