import { useCallback, useEffect, useRef, useState } from "react";
import {
  normalizeSessionId,
  type Cell,
  type NetStatus,
  type PlayerInfo,
} from "@workspace/net-protocol";
import type { Engine } from "@/engine/Engine";
import { NetClient } from "./NetClient";

// ---------------------------------------------------------------------------
// useMultiplayer — glue between the React UI, the NetClient transport, and the
// Engine. It wires the Engine's edit-capture hook to the socket, applies inbound
// world/transform updates back onto the Engine, and exposes session state
// (status, players, code) for the UI. Single-player is the default: nothing here
// runs until connect() is called, and disconnect() fully restores offline mode.
// ---------------------------------------------------------------------------

export interface Multiplayer {
  status: NetStatus;
  session: string;
  self: PlayerInfo | null;
  players: PlayerInfo[];
  connect: (room: string, name: string) => void;
  disconnect: () => void;
}

export function useMultiplayer(getEngine: () => Engine | null): Multiplayer {
  const [status, setStatus] = useState<NetStatus>("offline");
  const [session, setSession] = useState("");
  const [self, setSelf] = useState<PlayerInfo | null>(null);
  const [players, setPlayers] = useState<PlayerInfo[]>([]);

  const clientRef = useRef<NetClient | null>(null);
  const selfIdRef = useRef<string>("");
  const othersAtJoinRef = useRef(0);
  const snapBufRef = useRef<Cell[]>([]);

  const disconnect = useCallback(() => {
    clientRef.current?.disconnect();
    clientRef.current = null;
    getEngine()?.disableNetworking();
    selfIdRef.current = "";
    setStatus("offline");
    setSession("");
    setSelf(null);
    setPlayers([]);
  }, [getEngine]);

  const connect = useCallback(
    (room: string, name: string) => {
      const engine = getEngine();
      const code = normalizeSessionId(room);
      if (!engine || !code) return;

      const client = new NetClient();
      clientRef.current = client;
      snapBufRef.current = [];

      engine.enableNetworking({
        emitCells: (cells) => client.queueEdit(cells),
        emitClear: () => client.sendClear(),
      });

      client.connect({
        session: code,
        name: name.trim() || "Player",
        getTransform: () => engine.getSelfTransform(),
        handlers: {
          onStatus: (s) => setStatus(s),
          onWelcome: (msg) => {
            selfIdRef.current = msg.id;
            othersAtJoinRef.current = msg.players.length;
            setSelf(msg.you);
            setSession(msg.session);
            setPlayers([msg.you, ...msg.players]);
            for (const p of msg.players) engine.netUpsertPlayer(p.id, p.name, p.color);
            snapBufRef.current = [];
          },
          onSnapshot: (cells, done) => {
            if (cells.length) snapBufRef.current.push(...cells);
            if (!done) return;
            const all = snapBufRef.current;
            snapBufRef.current = [];
            // Fresh, empty session with no peers → we're the host: seed the
            // server with our current local world. Otherwise adopt the server's
            // authoritative snapshot (replacing our local world).
            if (all.length === 0 && othersAtJoinRef.current === 0) {
              client.queueEdit(engine.exportCells());
            } else {
              engine.applyNetSnapshot(all);
            }
          },
          onPlayerJoin: (player) => {
            engine.netUpsertPlayer(player.id, player.name, player.color);
            setPlayers((prev) =>
              prev.some((p) => p.id === player.id) ? prev : [...prev, player],
            );
          },
          onPlayerLeave: (id) => {
            engine.netRemovePlayer(id);
            setPlayers((prev) => prev.filter((p) => p.id !== id));
          },
          onTransforms: (list) => {
            for (const t of list) {
              if (t.id === selfIdRef.current) continue;
              engine.netSetTransform(t.id, { p: t.p, r: t.r, m: t.m });
            }
          },
          onEdit: (cells) => engine.applyNetCells(cells),
          onClear: () => engine.applyNetClear(),
        },
      });
    },
    [getEngine],
  );

  useEffect(() => {
    return () => {
      clientRef.current?.disconnect();
      clientRef.current = null;
    };
  }, []);

  return { status, session, self, players, connect, disconnect };
}
