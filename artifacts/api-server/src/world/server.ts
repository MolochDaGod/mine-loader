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
import { WorldRoom } from "./room";
import {
  loadOrCreateWorld,
  loadBlockEdits,
  loadProgress,
  flushBlocks,
  flushScene,
  flushMeta,
  flushProgress,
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
}

/** Lazily-loaded rooms by id. The first milestone only ever loads `main`, but
 *  the map keeps the door open for multiple rooms later. */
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
    const entry: RoomEntry = { room: new WorldRoom(worldId, state, edits) };
    rooms.set(worldId, entry);
    roomLoads.delete(worldId);
    return entry;
  })();
  roomLoads.set(worldId, load);
  return load;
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
  for (const [worldId, { room }] of rooms) {
    const blocks = room.takeDirtyBlocks();
    if (blocks.length) {
      try {
        await flushBlocks(worldId, blocks);
      } catch (err) {
        room.requeueBlocks(blocks);
        logger.error({ err, worldId }, "World block flush failed (re-queued)");
      }
    }

    const meta = room.takeDirtyMeta();
    if (meta) {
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
    // Single-world milestone: only the one shared world may be joined. The
    // `world` param plumbing stays so multiple rooms can be enabled later, but
    // we refuse arbitrary ids now so authenticated users can't spin up unlimited
    // rooms/DB rows.
    if (worldId !== MAIN_WORLD_ID) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    void (async () => {
      const user = await verifyGrudgeSession(token);
      if (!user) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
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

  const shutdown = () => {
    clearInterval(heartbeat);
    clearInterval(flushTimer);
    // Wait for any in-flight flush to settle, then run one final guaranteed pass
    // so last-moment dirty state is persisted before connections are dropped.
    void Promise.resolve(flushInFlight)
      .catch(() => {})
      .then(() => flushAll())
      .finally(() => {
        for (const ws of wss.clients) ws.terminate();
        wss.close();
      });
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);

  logger.info({ path: WORLD_PATH }, "Persistent world server attached");
}
