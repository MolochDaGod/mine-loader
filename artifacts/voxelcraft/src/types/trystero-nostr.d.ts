declare module "trystero/nostr" {
  type JsonPrimitive = string | number | boolean | null;
  type JsonValue =
    | JsonPrimitive
    | JsonValue[]
    | { [key: string]: JsonValue };
  type DataPayload = JsonValue | Blob | ArrayBuffer | ArrayBufferView;

  type PeerTarget = string | string[] | null;

  interface SendOptions {
    target?: PeerTarget;
    metadata?: JsonValue;
    signal?: AbortSignal;
  }

  interface MessageContext {
    peerId: string;
    metadata?: JsonValue;
  }

  // NOTE: Trystero serializes arbitrary JSON-able payloads at runtime. We
  // intentionally do NOT constrain the action payload to DataPayload here —
  // requiring a string index signature would reject our plain typed interfaces
  // (PeerTransform/BlockMsg/WorldSnapshot) for no runtime benefit.
  interface MessageAction<T = DataPayload> {
    send: (data: T, options?: SendOptions) => Promise<void>;
    onMessage:
      | ((data: T, context: MessageContext) => void | Promise<void>)
      | null;
  }

  interface MessageActionConfig<T = DataPayload> {
    kind?: "message";
    onMessage?: (data: T, context: MessageContext) => void | Promise<void>;
  }

  interface Room {
    makeAction<T = DataPayload>(
      namespace: string,
      config?: MessageActionConfig<T>,
    ): MessageAction<T>;
    leave: () => Promise<void>;
    getPeers: () => Record<string, RTCPeerConnection>;
    onPeerJoin: ((peerId: string) => void) | null;
    onPeerLeave: ((peerId: string) => void) | null;
  }

  interface BaseRoomConfig {
    appId: string;
    password?: string;
    rtcConfig?: RTCConfiguration;
  }

  export const selfId: string;
  export const joinRoom: (config: BaseRoomConfig, roomId: string) => Room;
}
