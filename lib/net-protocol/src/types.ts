// ---------------------------------------------------------------------------
// Shared wire types.
// ---------------------------------------------------------------------------
// A "cell" is the atomic unit of world sync: [x, y, z, value] where value is an
// RGB integer (0..0xffffff) for a placed/painted voxel, or REMOVE (-1) for a
// deleted voxel. Capturing edits at the cell level lets every edit source
// (tools, brushes, generators, AI ops) sync through one uniform, bounded path.
// ---------------------------------------------------------------------------

/** [x, y, z, value] — value is an RGB int, or REMOVE (-1) to delete. */
export type Cell = [number, number, number, number];

/** Public, broadcastable identity of a player in a session. */
export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
}

/** A player's transform on the wire: position, [yaw, pitch], and mode tag. */
export interface NetTransform {
  id: string;
  p: [number, number, number];
  r: [number, number];
  m: string;
}

// --- Server -> Client messages ---------------------------------------------
// These are produced by code we control, so the client trusts the shape and
// switches on `t` rather than re-validating with zod.

export type ServerMessage =
  | {
      t: "welcome";
      id: string;
      you: PlayerInfo;
      players: PlayerInfo[];
      session: string;
      cap: number;
    }
  | { t: "snapshot"; c: Cell[]; done: boolean }
  | { t: "join"; player: PlayerInfo }
  | { t: "leave"; id: string }
  | { t: "xforms"; players: NetTransform[] }
  | { t: "edit"; c: Cell[]; from: string }
  | { t: "clear"; from: string }
  | { t: "full" }
  | { t: "pong" }
  | { t: "error"; message: string };

/** Connection/session status surfaced to the UI. */
export type NetStatus =
  | "offline"
  | "connecting"
  | "connected"
  | "full"
  | "error"
  | "closed";
