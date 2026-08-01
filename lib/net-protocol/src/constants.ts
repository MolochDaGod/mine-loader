// ---------------------------------------------------------------------------
// Shared multiplayer constants and bounds.
// ---------------------------------------------------------------------------
// These mirror the engine's bounded-action philosophy: everything that crosses
// the wire is capped and clamped so malformed or adversarial input can never
// run away (huge payloads, out-of-range coordinates, unbounded sessions).
// Both the server and the browser client import the SAME values from here, so
// the two ends can never drift out of agreement.
// ---------------------------------------------------------------------------

/** WebSocket path. Routed to the API server through the shared proxy ("/api"). */
export const NET_PATH = "/api/ws";

/** Bumped if the wire format changes incompatibly. */
export const PROTOCOL_VERSION = 1;

/** Transform broadcast rate (Hz) — drives remote-avatar interpolation. */
export const TICK_HZ = 15;
export const TICK_MS = Math.round(1000 / TICK_HZ);

/** Hard cap on concurrent players in a single session. */
export const MAX_PLAYERS_PER_SESSION = 8;

/** Cap on voxel cells accepted in one edit message. */
export const MAX_CELLS_PER_MESSAGE = 4096;

/** Cap on total authoritative voxels a session will store. */
export const MAX_WORLD_CELLS = 200_000;

/** Cells per outgoing snapshot batch (join sync is chunked to stay under caps). */
export const SNAPSHOT_BATCH = 4096;

/** Display-name length cap. */
export const MAX_NAME_LEN = 24;

/** Session-code length cap. */
export const MAX_SESSION_ID_LEN = 32;

/** World bounds (mirror of the engine clamps used by AI actions). */
export const NET_BOUND_XZ = 80;
export const NET_BOUND_Y = 128;

/** Sentinel value used in a cell's 4th slot to mean "remove this voxel". */
export const REMOVE = -1;

/** Per-player avatar colors, handed out round-robin by the server. */
export const PLAYER_COLORS = [
  "#ef4444",
  "#f59e0b",
  "#10b981",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
  "#14b8a6",
  "#eab308",
];

/** True when (x,y,z) is inside the synced world volume. */
export function inBounds(x: number, y: number, z: number): boolean {
  return (
    Math.abs(x) <= NET_BOUND_XZ &&
    y >= 0 &&
    y <= NET_BOUND_Y &&
    Math.abs(z) <= NET_BOUND_XZ
  );
}

/** Normalize a free-form room code: lowercase, safe charset, length-capped. */
export function normalizeSessionId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, MAX_SESSION_ID_LEN);
}
