import { useState } from "react";
import type { UseCoopApi } from "@/hooks/useCoop";

interface Props {
  coop: UseCoopApi;
  onClose: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  offline: "Offline",
  connecting: "Connecting…",
  connected: "Connected",
  error: "Connection error",
};

const STATUS_DOT: Record<string, string> = {
  offline: "bg-muted-foreground",
  connecting: "bg-amber-400 animate-pulse",
  connected: "bg-emerald-400",
  error: "bg-destructive",
};

export function CoopPanel({ coop, onClose }: Props) {
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);
  const live = coop.status !== "offline";

  const copyCode = async () => {
    if (!coop.code) return;
    try {
      await navigator.clipboard.writeText(coop.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — ignore */
    }
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-card-border bg-card/95 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">🌐</span>
            <h2 className="font-mono text-sm font-black uppercase tracking-tight">
              Co-op Multiplayer
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="btn-pop flex h-7 w-7 items-center justify-center bg-card text-foreground hover:bg-muted"
          >
            ✕
          </button>
        </div>

        {/* connection status */}
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-card-border bg-background/40 px-3 py-2 font-mono text-xs">
          <span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[coop.status]}`} />
          <span className="font-bold">{STATUS_LABEL[coop.status]}</span>
          {coop.isHost && live && (
            <span className="ml-auto rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-primary">
              Host
            </span>
          )}
          {!coop.isHost && live && (
            <span className="ml-auto rounded bg-accent/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-accent-foreground">
              Guest
            </span>
          )}
        </div>

        {coop.error && (
          <div className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 font-mono text-[11px] text-destructive">
            {coop.error}
          </div>
        )}

        {!live ? (
          <div className="space-y-4">
            <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
              Play together in the same world — no server needed. Host a room and
              share the code, or enter a friend's code to join. The host's world
              is the shared world.
            </p>

            {/* host */}
            <button
              onClick={() => coop.host()}
              className="btn-pop w-full bg-primary px-4 py-2.5 font-mono text-xs font-black uppercase tracking-wide text-primary-foreground"
            >
              🚀 Host a new room
            </button>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-card-border" />
              <span className="font-mono text-[10px] uppercase text-muted-foreground">
                or
              </span>
              <div className="h-px flex-1 bg-card-border" />
            </div>

            {/* join */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (coop.join(joinCode)) setJoinCode("");
              }}
              className="space-y-2"
            >
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ENTER ROOM CODE"
                maxLength={12}
                autoCapitalize="characters"
                spellCheck={false}
                className="w-full rounded-lg border border-card-border bg-background/60 px-3 py-2.5 text-center font-mono text-base font-black uppercase tracking-[0.25em] text-foreground outline-none placeholder:tracking-normal placeholder:text-muted-foreground focus:border-primary"
              />
              <button
                type="submit"
                disabled={!joinCode.trim()}
                className="btn-pop w-full bg-card px-4 py-2.5 font-mono text-xs font-black uppercase tracking-wide text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              >
                🔗 Join room
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            {/* room code */}
            <div className="rounded-lg border border-card-border bg-background/40 p-3">
              <div className="mb-1 font-mono text-[10px] uppercase text-muted-foreground">
                Room code
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 font-mono text-2xl font-black tracking-[0.3em] text-primary">
                  {coop.code}
                </code>
                <button
                  onClick={copyCode}
                  className="btn-pop bg-card px-3 py-1.5 font-mono text-[11px] font-black uppercase text-foreground hover:bg-muted"
                >
                  {copied ? "✓ Copied" : "Copy"}
                </button>
              </div>
            </div>

            {/* party / PvP */}
            <div className="rounded-lg border border-card-border bg-background/40 p-3">
              <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase text-muted-foreground">
                <span>⚔️</span>
                <span>Party (friendly fire off)</span>
              </div>
              <input
                value={coop.party}
                onChange={(e) => coop.setParty(e.target.value)}
                placeholder="NO PARTY — PVP ON"
                maxLength={12}
                autoCapitalize="characters"
                spellCheck={false}
                className="w-full rounded-lg border border-card-border bg-background/60 px-3 py-2 text-center font-mono text-sm font-black uppercase tracking-[0.2em] text-foreground outline-none placeholder:tracking-normal placeholder:text-muted-foreground focus:border-primary"
              />
              <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-muted-foreground">
                {coop.party
                  ? `In party “${coop.party}” — teammates with the same tag can't hurt you. Everyone else is fair game.`
                  : "No party: you can damage — and be damaged by — every other player. Share a tag to team up."}
              </p>
            </div>

            {/* peers */}
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase text-muted-foreground">
                Players in room ({coop.peers.length + 1})
              </div>
              <ul className="space-y-1.5">
                <li className="flex items-center gap-2 rounded-md border border-card-border bg-background/40 px-3 py-1.5 font-mono text-xs">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="font-bold">You</span>
                  {coop.isHost && (
                    <span className="ml-auto text-[10px] uppercase text-muted-foreground">
                      host
                    </span>
                  )}
                </li>
                {coop.peers.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center gap-2 rounded-md border border-card-border bg-background/40 px-3 py-1.5 font-mono text-xs"
                  >
                    <span className="h-2 w-2 rounded-full bg-sky-400" />
                    <span className="truncate">{p.name}</span>
                  </li>
                ))}
                {coop.peers.length === 0 && (
                  <li className="px-3 py-1.5 font-mono text-[11px] italic text-muted-foreground">
                    Waiting for others to join…
                  </li>
                )}
              </ul>
            </div>

            <button
              onClick={() => coop.leave()}
              className="btn-pop w-full bg-destructive px-4 py-2.5 font-mono text-xs font-black uppercase tracking-wide text-destructive-foreground"
            >
              Leave room
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
