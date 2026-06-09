import { useCallback, useEffect, useRef, useState } from "react";
import {
  CoopSession,
  makeRoomCode,
  normalizeRoomCode,
  isValidRoomCode,
  type CoopStatus,
  type WorldSnapshot,
} from "@/lib/coop";
import type { VoxelEngine, RemoteBlockEdit } from "@/lib/voxelEngine";
import { emptyScene } from "@/lib/editorTypes";

const STATE_HZ = 15; // transform broadcast rate

export interface CoopPeer {
  id: string;
  name: string;
}

export interface UseCoopOptions {
  /** Resolve the live engine (may be null before it mounts). */
  getEngine: () => VoxelEngine | null;
  /** Local player's display name. */
  playerName: string;
  /** Build the host's shareable world snapshot (params + authored scene). */
  getWorldSnapshot: () => WorldSnapshot | null;
  /** Joiner: adopt the host's world (regenerate terrain + apply scene).
   *  `isUpdate` is false for the initial adopt-on-join and true for a later
   *  re-broadcast (the host changed the world after we joined). */
  onAdoptWorld: (snap: WorldSnapshot, isUpdate: boolean) => void;
}

export interface UseCoopApi {
  status: CoopStatus | "offline";
  isHost: boolean;
  code: string | null;
  peers: CoopPeer[];
  error: string | null;
  host: () => string;
  join: (code: string) => boolean;
  leave: () => void;
  /** Relay a locally-made block edit to peers (wired to engine.onBlockEdit). */
  relayBlock: (e: RemoteBlockEdit) => void;
  /** Host-only: re-broadcast the current world to all peers (after regenerate /
   *  time-of-day change) so joiners re-sync. No-op when not hosting. */
  broadcastWorld: () => void;
}

export function useCoop(opts: UseCoopOptions): UseCoopApi {
  const sessionRef = useRef<CoopSession | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<CoopStatus | "offline">("offline");
  const [isHost, setIsHost] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [peers, setPeers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  // keep the latest option closures in a ref so the long-lived session handlers
  // (and the relayBlock callback set once on the engine) always see fresh values
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const stopInterval = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const leave = useCallback(() => {
    stopInterval();
    sessionRef.current?.leave();
    sessionRef.current = null;
    optsRef.current.getEngine()?.resetRemotePlayers();
    setStatus("offline");
    setIsHost(false);
    setCode(null);
    setPeers({});
    setError(null);
  }, [stopInterval]);

  const start = useCallback(
    (roomCode: string, asHost: boolean): boolean => {
      const normalized = normalizeRoomCode(roomCode);
      if (!isValidRoomCode(normalized)) {
        setError("Enter a valid room code (4–12 letters/numbers).");
        return false;
      }
      // tear down any prior session first
      stopInterval();
      sessionRef.current?.leave();
      optsRef.current.getEngine()?.resetRemotePlayers();
      setError(null);
      setPeers({});

      let session: CoopSession;
      try {
        session = new CoopSession({
          code: normalized,
          isHost: asHost,
          playerName: optsRef.current.playerName,
          getWorld: () =>
            optsRef.current.getWorldSnapshot() ?? {
              seed: 0,
              chunkIdx: 0,
              tod: 12,
              scene: emptyScene(),
            },
          handlers: {
            onStatus: (s) => setStatus(s),
            onPeerJoin: (id) => {
              setStatus("connected");
              setPeers((p) => (p[id] ? p : { ...p, [id]: "Player" }));
            },
            onPeerLeave: (id) => {
              optsRef.current.getEngine()?.removeRemoteAvatar(id);
              setPeers((p) => {
                if (!p[id]) return p;
                const next = { ...p };
                delete next[id];
                return next;
              });
            },
            onName: (id, name) => {
              optsRef.current.getEngine()?.setRemoteName(id, name);
              setPeers((p) => ({ ...p, [id]: name }));
            },
            onState: (id, s) => {
              optsRef.current.getEngine()?.setRemoteState(id, s);
            },
            onBlock: (_id, b) => {
              optsRef.current.getEngine()?.applyRemoteBlock(b);
            },
            onWorld: (snap, isUpdate) => {
              optsRef.current.onAdoptWorld(snap, isUpdate);
            },
          },
        });
      } catch {
        setError("Could not open the co-op room. Try again.");
        setStatus("offline");
        return false;
      }

      sessionRef.current = session;
      setIsHost(asHost);
      setCode(normalized);
      setStatus("connecting");

      // broadcast our transform at a fixed rate
      intervalRef.current = setInterval(() => {
        const eng = optsRef.current.getEngine();
        if (!eng) return;
        session.sendState(eng.getLocalPlayerState());
      }, 1000 / STATE_HZ);

      return true;
    },
    [stopInterval],
  );

  const host = useCallback((): string => {
    const c = makeRoomCode();
    start(c, true);
    return c;
  }, [start]);

  const join = useCallback(
    (c: string): boolean => start(c, false),
    [start],
  );

  const relayBlock = useCallback((e: RemoteBlockEdit) => {
    sessionRef.current?.sendBlock(e);
  }, []);

  const broadcastWorld = useCallback(() => {
    sessionRef.current?.broadcastWorld();
  }, []);

  // push name changes to the live session
  useEffect(() => {
    sessionRef.current?.setName(opts.playerName);
  }, [opts.playerName]);

  // clean up on unmount
  useEffect(() => {
    return () => {
      stopInterval();
      sessionRef.current?.leave();
      sessionRef.current = null;
    };
  }, [stopInterval]);

  return {
    status,
    isHost,
    code,
    peers: Object.entries(peers).map(([id, name]) => ({ id, name })),
    error,
    host,
    join,
    leave,
    relayBlock,
    broadcastWorld,
  };
}
