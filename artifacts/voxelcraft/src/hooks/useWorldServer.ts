import { useCallback, useEffect, useRef, useState } from "react";
import {
  WorldNetSession,
  type WorldNetStatus,
  type WorldBlock,
} from "@/lib/worldNet";
import type {
  WorldSnapshot,
  ProgressData,
  SceneBlob,
} from "@workspace/world-protocol";
import type {
  VoxelEngine,
  RemoteBlockEdit,
  CoopAction,
  CoopHit,
} from "@/lib/voxelEngine";
import type { SceneDoc } from "@/lib/editorTypes";
import { logNetEquip } from "@/lib/characterEquipment";

/** Transform + foe-snapshot broadcast rate (matches the P2P co-op cadence). */
const STATE_HZ = 15;
/** How often the local player's progress is persisted to the server. */
const PROGRESS_INTERVAL_MS = 10000;

export interface WorldPeer {
  id: string;
  name: string;
}

/** What the local player wants persisted server-side for the shared world. */
export interface WorldProgress {
  data: SceneBlob;
  pos: ProgressData["pos"];
}

export interface UseWorldServerOptions {
  getEngine: () => VoxelEngine | null;
  /** Resolve the Grudge session token (null when signed out / offline guest). */
  getToken: () => string | null;
  /** Resolve the room id to join (null/undefined → the default public world). */
  getWorldId?: () => string | null;
  playerName: string;
  /** Adopt the server's authoritative world (regenerate terrain + scene). */
  onAdoptWorld: (snap: WorldSnapshot, isUpdate: boolean) => void;
  /** Apply a live authored-scene update on top of the existing world. */
  onAdoptScene: (scene: SceneBlob) => void;
  /** Apply restored per-account progress (inventory/stats) on first join. */
  onRestoreProgress: (progress: ProgressData) => void;
  /** Build the local player's progress payload to persist. */
  getProgress: () => WorldProgress | null;
}

export interface UseWorldServerApi {
  status: WorldNetStatus | "offline";
  connected: boolean;
  /** True once we've adopted the world and aren't an offline guest. */
  inWorld: boolean;
  foeAuthority: boolean;
  peers: WorldPeer[];
  error: string | null;
  join: () => void;
  leave: () => void;
  relayBlock: (e: RemoteBlockEdit) => void;
  relayTransient: (e: RemoteBlockEdit) => void;
  relayAction: (a: CoopAction) => void;
  relayHit: (h: CoopHit) => void;
  relayScene: (scene: SceneDoc) => void;
  relayMeta: (tod: number) => void;
  relayPlayerHit: (id: string, foeIdx: number, dmg: number, aoe: boolean) => void;
  relayPlayerParry: (foeIdx: number) => void;
  relayPvpHit: (id: string, dmg: number) => void;
}

/**
 * React hook for the server-authoritative persistent world — the counterpart to
 * {@link useCoop}. It opens a {@link WorldNetSession}, wires the wire protocol
 * into the SAME engine remote-player/edit methods co-op uses, streams the local
 * transform (and, when elected authority, foe snapshots) at a fixed rate, and
 * periodically persists the player's progress to the server.
 */
export function useWorldServer(
  opts: UseWorldServerOptions,
): UseWorldServerApi {
  const sessionRef = useRef<WorldNetSession | null>(null);
  const stateTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<WorldNetStatus | "offline">("offline");
  const [foeAuthority, setFoeAuthority] = useState(false);
  const [inWorld, setInWorld] = useState(false);
  const [peers, setPeers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const optsRef = useRef(opts);
  optsRef.current = opts;

  const stopTimers = useCallback(() => {
    if (stateTimer.current) {
      clearInterval(stateTimer.current);
      stateTimer.current = null;
    }
    if (progressTimer.current) {
      clearInterval(progressTimer.current);
      progressTimer.current = null;
    }
  }, []);

  const flushProgress = useCallback(() => {
    const p = optsRef.current.getProgress();
    if (p) sessionRef.current?.sendProgress(p.data, p.pos);
  }, []);

  const leave = useCallback(() => {
    flushProgress();
    stopTimers();
    sessionRef.current?.leave();
    sessionRef.current = null;
    const eng = optsRef.current.getEngine();
    eng?.resetRemotePlayers();
    eng?.setCoopRole(false, false);
    setStatus("offline");
    setFoeAuthority(false);
    setInWorld(false);
    setPeers({});
    setError(null);
  }, [flushProgress, stopTimers]);

  const join = useCallback(() => {
    if (!optsRef.current.getToken()) {
      setError("Sign in with Grudge ID to join the shared world.");
      return;
    }
    // tear down any prior session first
    stopTimers();
    sessionRef.current?.leave();
    optsRef.current.getEngine()?.resetRemotePlayers();
    setError(null);
    setPeers({});

    const session = new WorldNetSession({
      getToken: () => optsRef.current.getToken(),
      worldId: optsRef.current.getWorldId?.() ?? undefined,
      handlers: {
        onStatus: (s) => setStatus(s),
        onWelcome: (snap, isUpdate, authority, progress, _selfId, peerList) => {
          const eng = optsRef.current.getEngine();
          eng?.resetRemotePlayers();
          setFoeAuthority(authority);
          eng?.setCoopRole(true, authority);
          setPeers(() => {
            const next: Record<string, string> = {};
            for (const p of peerList) next[p.id] = p.name;
            return next;
          });
          setInWorld(true);
          optsRef.current.onAdoptWorld(snap, isUpdate);
          // Only restore progress on the FIRST join — a reconnect must not
          // clobber the live inventory/stats the player has been changing.
          if (progress && !isUpdate) {
            optsRef.current.onRestoreProgress(progress);
          }
          // (re)announce our name to peers
          session.setName(optsRef.current.playerName);
        },
        onRole: (authority) => {
          setFoeAuthority(authority);
          optsRef.current.getEngine()?.setCoopRole(true, authority);
        },
        onPeerJoin: (id, name) => {
          optsRef.current.getEngine()?.setRemoteName(id, name);
          setPeers((p) => ({ ...p, [id]: name }));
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
        onState: (id, p) => {
          logNetEquip(id, p.held, p.eq);
          optsRef.current.getEngine()?.setRemoteState(id, p);
        },
        onBlock: (b) => {
          optsRef.current.getEngine()?.applyRemoteBlock(b as RemoteBlockEdit);
        },
        onTransient: (b) => {
          optsRef.current
            .getEngine()
            ?.applyRemoteTransient(b as RemoteBlockEdit);
        },
        onScene: (s) => {
          optsRef.current.onAdoptScene(s);
        },
        onMeta: (tod) => {
          optsRef.current.getEngine()?.setTimeOfDay(tod);
        },
        onAct: (id, a) => {
          optsRef.current.getEngine()?.applyRemoteAction(id, a);
        },
        onFoes: (f) => {
          optsRef.current.getEngine()?.applyRemoteFoes(f);
        },
        onHit: (i, dmg) => {
          optsRef.current.getEngine()?.applyRemoteHit({ i, dmg });
        },
        onPlayerHit: (i, dmg, aoe) => {
          optsRef.current.getEngine()?.applyRemotePlayerHit(i, dmg, aoe);
        },
        onPlayerParry: (i) => {
          optsRef.current.getEngine()?.applyRemotePlayerParry(i);
        },
        onPvpHit: (dmg) => {
          optsRef.current.getEngine()?.applyRemotePvpHit(dmg);
        },
      },
    });
    sessionRef.current = session;
    setStatus("connecting");

    stateTimer.current = setInterval(() => {
      const eng = optsRef.current.getEngine();
      if (!eng) return;
      session.sendState(eng.getLocalPlayerState());
      if (session.foeAuthority) session.sendFoes(eng.getFoeSnapshots());
    }, 1000 / STATE_HZ);

    progressTimer.current = setInterval(flushProgress, PROGRESS_INTERVAL_MS);
  }, [flushProgress, stopTimers]);

  const toBlock = (e: RemoteBlockEdit): WorldBlock => ({
    x: e.x,
    y: e.y,
    z: e.z,
    type: e.type,
  });

  const relayBlock = useCallback((e: RemoteBlockEdit) => {
    sessionRef.current?.sendBlock(toBlock(e));
  }, []);
  const relayTransient = useCallback((e: RemoteBlockEdit) => {
    sessionRef.current?.sendTransient(toBlock(e));
  }, []);
  const relayAction = useCallback((a: CoopAction) => {
    sessionRef.current?.sendAction(a);
  }, []);
  const relayHit = useCallback((h: CoopHit) => {
    sessionRef.current?.sendHit(h.i, h.dmg);
  }, []);
  const relayScene = useCallback((scene: SceneDoc) => {
    sessionRef.current?.broadcastScene(scene as unknown as SceneBlob);
  }, []);
  const relayMeta = useCallback((tod: number) => {
    sessionRef.current?.sendMeta(tod);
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

  // push name changes to the live session
  useEffect(() => {
    sessionRef.current?.setName(opts.playerName);
  }, [opts.playerName]);

  // clean up on unmount — flush a final progress snapshot first so logout /
  // route-exit doesn't strand recent inventory/stats/position changes.
  useEffect(() => {
    return () => {
      flushProgress();
      stopTimers();
      sessionRef.current?.leave();
      sessionRef.current = null;
    };
  }, [flushProgress, stopTimers]);

  return {
    status,
    connected: status === "connected",
    inWorld,
    foeAuthority,
    peers: Object.entries(peers).map(([id, name]) => ({ id, name })),
    error,
    join,
    leave,
    relayBlock,
    relayTransient,
    relayAction,
    relayHit,
    relayScene,
    relayMeta,
    relayPlayerHit,
    relayPlayerParry,
    relayPvpHit,
  };
}
