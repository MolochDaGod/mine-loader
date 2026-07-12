import { useCallback, useEffect, useRef, useState } from "react";
import {
  CoopSession,
  makeRoomCode,
  normalizeRoomCode,
  isValidRoomCode,
  type CoopStatus,
  type WorldSnapshot,
} from "@/lib/coop";
import type {
  VoxelEngine,
  RemoteBlockEdit,
  CoopAction,
  CoopHit,
} from "@/lib/voxelEngine";
import { emptyScene, type SceneDoc } from "@/lib/editorTypes";
import { logNetEquip } from "@/lib/characterEquipment";

const STATE_HZ = 15; // transform + foe-snapshot broadcast rate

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
  /** Joiner: apply a host-authoritative live authored-scene update on top of
   *  the existing world (no terrain reload). Fired when the host edits props,
   *  NPCs, colliders, triggers, paths, or the spawn point in the editor. */
  onAdoptScene: (scene: SceneDoc) => void;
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
  /** Relay a transient mining edit to peers (wired to engine.onCoopTransient). */
  relayTransient: (e: RemoteBlockEdit) => void;
  /** Relay a local combat action to peers (wired to engine.onCoopAction). */
  relayAction: (a: CoopAction) => void;
  /** Relay a foe hit to the host (wired to engine.onCoopHit). */
  relayHit: (h: CoopHit) => void;
  /** Host-only: relay a live authored-scene edit to all peers (wired to the
   *  editor's onSceneChange). No-op when not hosting. */
  relayScene: (scene: SceneDoc) => void;
  /** Host-only: relay a foe→peer-player hit to that peer (wired to
   *  engine.onCoopPlayerHit). */
  relayPlayerHit: (id: string, foeIdx: number, dmg: number, aoe: boolean) => void;
  /** Peer-only: relay a successful parry of a foe to the host (wired to
   *  engine.onCoopPlayerParry). */
  relayPlayerParry: (foeIdx: number) => void;
  /** Relay a player→player PvP hit to the victim (wired to engine.onCoopPvpHit). */
  relayPvpHit: (id: string, dmg: number) => void;
  /** The local player's party tag (uppercased, or "" for none). Players sharing
   *  a non-empty party can't damage each other; everyone else is open to PvP. */
  party: string;
  /** Set the local party tag (blank clears it). Mirrored into the engine and
   *  broadcast to peers via the player transform. */
  setParty: (p: string) => void;
}

export function useCoop(opts: UseCoopOptions): UseCoopApi {
  const sessionRef = useRef<CoopSession | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<CoopStatus | "offline">("offline");
  const [isHost, setIsHost] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [peers, setPeers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [party, setPartyState] = useState("");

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
    const eng = optsRef.current.getEngine();
    eng?.resetRemotePlayers();
    eng?.setCoopRole(false, false);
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
              logNetEquip(id, s.held, s.eq);
              optsRef.current.getEngine()?.setRemoteState(id, s);
            },
            onBlock: (_id, b) => {
              optsRef.current.getEngine()?.applyRemoteBlock(b);
            },
            onWorld: (snap, isUpdate) => {
              optsRef.current.onAdoptWorld(snap, isUpdate);
            },
            onFoes: (snaps) => {
              optsRef.current.getEngine()?.applyRemoteFoes(snaps);
            },
            onAct: (id, a) => {
              optsRef.current.getEngine()?.applyRemoteAction(id, a);
            },
            onHit: (h) => {
              optsRef.current.getEngine()?.applyRemoteHit(h);
            },
            onPlayerHit: (h) => {
              optsRef.current
                .getEngine()
                ?.applyRemotePlayerHit(h.i, h.dmg, h.aoe);
            },
            onPlayerParry: (h) => {
              optsRef.current.getEngine()?.applyRemotePlayerParry(h.i);
            },
            onPvpHit: (h) => {
              optsRef.current.getEngine()?.applyRemotePvpHit(h.dmg);
            },
            onTransient: (b) => {
              optsRef.current.getEngine()?.applyRemoteTransient(b);
            },
            onScene: (scene) => {
              optsRef.current.onAdoptScene(scene);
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
      // mark our co-op role so the engine knows whether to run foe AI (host) or
      // render the host's foe snapshots (peer).
      const eng0 = optsRef.current.getEngine();
      eng0?.setCoopRole(true, asHost);
      // re-apply the chosen party tag to the (possibly freshly-mounted) engine
      eng0?.setLocalParty(partyRef.current || null);

      // broadcast our transform — and, as host, the foe snapshots — at a fixed rate
      intervalRef.current = setInterval(() => {
        const eng = optsRef.current.getEngine();
        if (!eng) return;
        session.sendState(eng.getLocalPlayerState());
        if (asHost) session.sendFoes(eng.getFoeSnapshots());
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

  const relayTransient = useCallback((e: RemoteBlockEdit) => {
    sessionRef.current?.sendTransient(e);
  }, []);

  const relayAction = useCallback((a: CoopAction) => {
    sessionRef.current?.sendAction(a);
  }, []);

  const relayHit = useCallback((h: CoopHit) => {
    sessionRef.current?.sendHit(h);
  }, []);

  const relayScene = useCallback((scene: SceneDoc) => {
    sessionRef.current?.broadcastScene(scene);
  }, []);

  const relayPlayerHit = useCallback(
    (id: string, foeIdx: number, dmg: number, aoe: boolean) => {
      sessionRef.current?.sendPlayerHit(id, foeIdx, dmg, aoe);
    },
    [],
  );

  const relayPlayerParry = useCallback((foeIdx: number) => {
    sessionRef.current?.sendPlayerParry(foeIdx);
  }, []);

  const relayPvpHit = useCallback((id: string, dmg: number) => {
    sessionRef.current?.sendPvpHit(id, dmg);
  }, []);

  // latest party tag, so session start (which closes over a snapshot) can
  // re-apply it to a freshly-created engine.
  const partyRef = useRef("");
  partyRef.current = party;

  const setParty = useCallback((p: string) => {
    const tag = p.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    setPartyState(tag);
    optsRef.current.getEngine()?.setLocalParty(tag || null);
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
    relayTransient,
    relayAction,
    relayHit,
    relayScene,
    relayPlayerHit,
    relayPlayerParry,
    relayPvpHit,
    party,
    setParty,
  };
}
