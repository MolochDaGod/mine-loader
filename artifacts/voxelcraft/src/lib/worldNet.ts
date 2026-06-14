import {
  parseClientMessage as _unusedParse,
  type ClientMessage,
  type ServerMessage,
  type PeerTransform,
  type FoeSnap,
  type ActionMsg,
  type WorldSnapshot,
  type ProgressData,
  type PeerInfo,
  type SceneBlob,
  MAIN_WORLD_ID,
} from "@workspace/world-protocol";

// `parseClientMessage` is server-only; referenced here purely so the type-only
// import of the protocol package isn't tree-shaken away in some toolchains.
void _unusedParse;

export type WorldNetStatus =
  | "offline"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error";

export interface WorldBlock {
  x: number;
  y: number;
  z: number;
  type: string | null;
}

export interface WorldNetHandlers {
  onStatus?(status: WorldNetStatus): void;
  /** Full world snapshot on join (or after a reconnect). `isUpdate` is false on
   *  the very first welcome and true for any later one (reconnect / re-sync). */
  onWelcome?(
    snap: WorldSnapshot,
    isUpdate: boolean,
    foeAuthority: boolean,
    progress: ProgressData | null,
    selfId: string,
    peers: PeerInfo[],
  ): void;
  /** The server (re-)elected us as (or away from) the foe-sim authority. */
  onRole?(foeAuthority: boolean): void;
  onPeerJoin?(id: string, name: string): void;
  onPeerLeave?(id: string): void;
  onName?(id: string, name: string): void;
  onState?(id: string, p: PeerTransform): void;
  onBlock?(b: WorldBlock): void;
  onTransient?(b: WorldBlock): void;
  onScene?(scene: SceneBlob): void;
  onMeta?(tod: number): void;
  onAct?(id: string, a: ActionMsg): void;
  onFoes?(f: FoeSnap[]): void;
  onHit?(i: number, dmg: number): void;
  onPlayerHit?(i: number, dmg: number, aoe: boolean): void;
  onPlayerParry?(i: number): void;
  onPvpHit?(dmg: number): void;
}

export interface WorldNetOptions {
  /** Resolve the live Grudge session token (may change across reconnects). */
  getToken: () => string | null;
  /** Optional explicit room id (defaults to the single shared world). */
  worldId?: string;
  handlers: WorldNetHandlers;
}

const BACKOFF_BASE_MS = 1000;
const BACKOFF_MAX_MS = 15000;

function worldUrl(token: string, worldId: string): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const params = new URLSearchParams({ token });
  if (worldId !== MAIN_WORLD_ID) params.set("world", worldId);
  return `${proto}//${window.location.host}/api/world?${params.toString()}`;
}

/**
 * Client for the server-authoritative persistent world. This is the networking
 * counterpart to {@link CoopSession} (P2P co-op): instead of a host browser,
 * the api-server is the world authority. The wire shapes intentionally mirror
 * co-op so the engine reuses the exact same remote-player / remote-edit code,
 * and the surrounding hook wires identical handlers. Adds reconnect-with-backoff
 * since a single server is a single point a client can drop from and rejoin.
 */
export class WorldNetSession {
  readonly worldId: string;
  selfId: string | null = null;
  foeAuthority = false;

  private ws: WebSocket | null = null;
  private handlers: WorldNetHandlers;
  private getToken: () => string | null;
  private left = false;
  private adopted = false;
  private backoff = BACKOFF_BASE_MS;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(opts: WorldNetOptions) {
    this.worldId = opts.worldId ?? MAIN_WORLD_ID;
    this.handlers = opts.handlers;
    this.getToken = opts.getToken;
    this.connect();
  }

  private connect(): void {
    if (this.left) return;
    const token = this.getToken();
    if (!token) {
      this.handlers.onStatus?.("error");
      return;
    }
    this.handlers.onStatus?.(this.adopted ? "reconnecting" : "connecting");

    let ws: WebSocket;
    try {
      ws = new WebSocket(worldUrl(token, this.worldId));
    } catch {
      this.handlers.onStatus?.("error");
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.left) return;
      this.backoff = BACKOFF_BASE_MS;
      this.handlers.onStatus?.("connected");
    };
    ws.onmessage = (ev) => this.onMessage(ev);
    ws.onclose = () => {
      if (this.left) return;
      this.ws = null;
      this.scheduleReconnect();
    };
    ws.onerror = () => {
      // The close handler drives the reconnect; just surface the state.
      if (!this.left) this.handlers.onStatus?.("reconnecting");
    };
  }

  private scheduleReconnect(): void {
    if (this.left || this.reconnectTimer) return;
    this.handlers.onStatus?.("reconnecting");
    const delay = this.backoff;
    this.backoff = Math.min(this.backoff * 2, BACKOFF_MAX_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private onMessage(ev: MessageEvent): void {
    if (this.left) return;
    let msg: ServerMessage;
    try {
      msg = JSON.parse(String(ev.data)) as ServerMessage;
    } catch {
      return;
    }
    const h = this.handlers;
    switch (msg.t) {
      case "welcome": {
        this.selfId = msg.id;
        this.foeAuthority = msg.foeAuthority;
        const isUpdate = this.adopted;
        this.adopted = true;
        h.onWelcome?.(
          msg.world,
          isUpdate,
          msg.foeAuthority,
          msg.progress,
          msg.id,
          msg.peers,
        );
        break;
      }
      case "role":
        this.foeAuthority = msg.foeAuthority;
        h.onRole?.(msg.foeAuthority);
        break;
      case "peerJoin":
        h.onPeerJoin?.(msg.id, msg.name);
        break;
      case "peerLeave":
        h.onPeerLeave?.(msg.id);
        break;
      case "name":
        h.onName?.(msg.id, msg.name);
        break;
      case "xf":
        h.onState?.(msg.id, msg.p);
        break;
      case "blk":
        h.onBlock?.({ x: msg.x, y: msg.y, z: msg.z, type: msg.b });
        break;
      case "tblk":
        h.onTransient?.({ x: msg.x, y: msg.y, z: msg.z, type: msg.b });
        break;
      case "scene":
        h.onScene?.(msg.scene);
        break;
      case "wmeta":
        h.onMeta?.(msg.tod);
        break;
      case "act":
        h.onAct?.(msg.id, msg.a);
        break;
      case "foes":
        h.onFoes?.(msg.f);
        break;
      case "hit":
        h.onHit?.(msg.i, msg.dmg);
        break;
      case "phit":
        h.onPlayerHit?.(msg.i, msg.dmg, msg.aoe);
        break;
      case "pparry":
        h.onPlayerParry?.(msg.i);
        break;
      case "pvp":
        h.onPvpHit?.(msg.dmg);
        break;
    }
  }

  private send(msg: ClientMessage): void {
    const ws = this.ws;
    if (this.left || !ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* dropped frame; transforms/foes re-send next tick */
    }
  }

  sendState(p: PeerTransform): void {
    this.send({ t: "xf", p });
  }

  setName(name: string): void {
    this.send({ t: "name", name });
  }

  sendBlock(b: WorldBlock): void {
    this.send({ t: "blk", x: b.x, y: b.y, z: b.z, b: b.type });
  }

  sendTransient(b: WorldBlock): void {
    this.send({ t: "tblk", x: b.x, y: b.y, z: b.z, b: b.type });
  }

  broadcastScene(scene: SceneBlob): void {
    this.send({ t: "scene", scene: { ...scene, blockEdits: [] } });
  }

  sendMeta(tod: number): void {
    this.send({ t: "wmeta", tod });
  }

  sendAction(a: ActionMsg): void {
    this.send({ t: "act", a });
  }

  /** Authority-only: stream foe snapshots. No-op unless we're the elected sim. */
  sendFoes(f: FoeSnap[]): void {
    if (this.foeAuthority) this.send({ t: "foes", f });
  }

  /** Non-authority: report a foe hit to the authority. */
  sendHit(i: number, dmg: number): void {
    if (!this.foeAuthority) this.send({ t: "hit", i, dmg });
  }

  /** Authority-only: report a foe→player hit, targeted at a peer. */
  sendPlayerHit(target: string, i: number, dmg: number, aoe: boolean): void {
    if (this.foeAuthority) this.send({ t: "phit", target, i, dmg, aoe });
  }

  /** Non-authority: report a parry to the authority. */
  sendPlayerParry(i: number): void {
    if (!this.foeAuthority) this.send({ t: "pparry", i });
  }

  /** Any client → another player: report a PvP hit, targeted at the victim. */
  sendPvpHit(target: string, dmg: number): void {
    this.send({ t: "pvp", target, dmg });
  }

  /** Persist this player's progress (inventory/stats + last position). */
  sendProgress(data: SceneBlob, pos: ProgressData["pos"]): void {
    this.send({ t: "prog", data, pos });
  }

  leave(): void {
    if (this.left) return;
    this.left = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    }
  }
}
