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

export type CoopStatus = "connecting" | "connected" | "error";

export interface CoopHandlers {
  onPeerJoin?(id: string): void;
  onPeerLeave?(id: string): void;
  onName?(id: string, name: string): void;
  onState?(id: string, s: PeerTransform): void;
  onBlock?(id: string, b: BlockMsg): void;
  onWorld?(snap: WorldSnapshot): void;
  onStatus?(status: CoopStatus): void;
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
  private sendReqFn: Sender<number>;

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
    const reqAct = room.makeAction<number>("req");

    this.sendStateFn = stateAct.send;
    this.sendNameFn = nameAct.send;
    this.sendBlockFn = blockAct.send;
    this.sendWorldFn = worldAct.send;
    this.sendReqFn = reqAct.send;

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
      // Authority + adopt-once: only accept the world from the first responder
      // to our request (the host); ignore any later or non-host world pushes.
      if (this.hostId && this.hostId !== ctx.peerId) return;
      this.hostId = ctx.peerId;
      this.handlers.onWorld?.(data);
    };
    reqAct.onMessage = (_data, ctx) => {
      if (this.left) return;
      if (this.isHost) {
        void this.sendWorldFn(this.getWorld(), { target: ctx.peerId }).catch(
          () => {},
        );
      }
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
