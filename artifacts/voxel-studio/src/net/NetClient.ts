import {
  MAX_CELLS_PER_MESSAGE,
  NET_PATH,
  TICK_MS,
  type Cell,
  type NetStatus,
  type PlayerInfo,
  type NetTransform,
  type ServerMessage,
} from "@workspace/net-protocol";
import type { RemoteState } from "@/engine/net/RemotePlayers";

// ---------------------------------------------------------------------------
// NetClient — the browser WebSocket transport.
// ---------------------------------------------------------------------------
// Connects to the multiplayer server through the shared proxy ("/api/ws"),
// dispatches inbound server messages to typed callbacks, and batches outbound
// traffic on a fixed timer: queued voxel edits and the latest local transform
// are flushed together at the server tick rate to keep bandwidth small.
// ---------------------------------------------------------------------------

export interface NetHandlers {
  onStatus(status: NetStatus): void;
  onWelcome(msg: {
    id: string;
    you: PlayerInfo;
    players: PlayerInfo[];
    session: string;
    cap: number;
  }): void;
  onSnapshot(cells: Cell[], done: boolean): void;
  onPlayerJoin(player: PlayerInfo): void;
  onPlayerLeave(id: string): void;
  onTransforms(players: NetTransform[]): void;
  onEdit(cells: Cell[], from: string): void;
  onClear(from: string): void;
}

export interface ConnectOptions {
  session: string;
  name: string;
  getTransform: () => RemoteState | null;
  handlers: NetHandlers;
}

export class NetClient {
  private ws: WebSocket | null = null;
  private handlers: NetHandlers | null = null;
  private getTransform: (() => RemoteState | null) | null = null;
  private editQueue: Cell[] = [];
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private closedByUser = false;

  connect(opts: ConnectOptions): void {
    this.disconnect();
    this.closedByUser = false;
    this.handlers = opts.handlers;
    this.getTransform = opts.getTransform;

    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const url =
      `${proto}//${location.host}${NET_PATH}` +
      `?room=${encodeURIComponent(opts.session)}&name=${encodeURIComponent(opts.name)}`;

    opts.handlers.onStatus("connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      opts.handlers.onStatus("error");
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.flushTimer = setInterval(() => this.flush(), TICK_MS);
    };
    ws.onmessage = (ev) => this.onMessage(ev.data);
    ws.onerror = () => {
      this.handlers?.onStatus("error");
    };
    ws.onclose = () => {
      this.stopFlush();
      this.handlers?.onStatus(this.closedByUser ? "offline" : "closed");
    };
  }

  private onMessage(data: unknown): void {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(String(data)) as ServerMessage;
    } catch {
      return;
    }
    const h = this.handlers;
    if (!h) return;
    switch (msg.t) {
      case "welcome":
        h.onStatus("connected");
        h.onWelcome(msg);
        break;
      case "snapshot":
        h.onSnapshot(msg.c, msg.done);
        break;
      case "join":
        h.onPlayerJoin(msg.player);
        break;
      case "leave":
        h.onPlayerLeave(msg.id);
        break;
      case "xforms":
        h.onTransforms(msg.players);
        break;
      case "edit":
        h.onEdit(msg.c, msg.from);
        break;
      case "clear":
        h.onClear(msg.from);
        break;
      case "full":
        h.onStatus("full");
        break;
      case "error":
        h.onStatus("error");
        break;
    }
  }

  /** Queue local voxel edits; sent batched on the next flush tick. */
  queueEdit(cells: Cell[]): void {
    if (cells.length === 0) return;
    for (const c of cells) this.editQueue.push(c);
  }

  /** Send a "clear world" to the session immediately. */
  sendClear(): void {
    this.send({ t: "clear" });
  }

  private flush(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    // Drain queued edits in capped chunks so no single message exceeds limits.
    while (this.editQueue.length > 0) {
      const chunk = this.editQueue.splice(0, MAX_CELLS_PER_MESSAGE);
      this.send({ t: "edit", c: chunk });
    }
    const xf = this.getTransform?.();
    if (xf) this.send({ t: "xform", p: xf.p, r: xf.r, m: xf.m });
  }

  private send(msg: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private stopFlush(): void {
    if (this.flushTimer !== null) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  disconnect(): void {
    this.closedByUser = true;
    this.stopFlush();
    this.editQueue.length = 0;
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.handlers = null;
    this.getTransform = null;
  }
}
