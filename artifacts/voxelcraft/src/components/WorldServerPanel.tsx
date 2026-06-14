import type { UseWorldServerApi } from "@/hooks/useWorldServer";

interface Props {
  world: UseWorldServerApi;
  /** True when the player is signed in with a Grudge ID (required to join). */
  canJoin: boolean;
  onClose: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  offline: "Offline",
  connecting: "Connecting…",
  connected: "Connected",
  reconnecting: "Reconnecting…",
  error: "Connection error",
};

const STATUS_DOT: Record<string, string> = {
  offline: "bg-muted-foreground",
  connecting: "bg-amber-400 animate-pulse",
  connected: "bg-emerald-400",
  reconnecting: "bg-amber-400 animate-pulse",
  error: "bg-destructive",
};

export function WorldServerPanel({ world, canJoin, onClose }: Props) {
  const live = world.status !== "offline";

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-card-border bg-card/95 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">🌍</span>
            <h2 className="font-mono text-sm font-black uppercase tracking-tight">
              Shared World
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
          <span
            className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[world.status]}`}
          />
          <span className="font-bold">{STATUS_LABEL[world.status]}</span>
          {world.foeAuthority && live && (
            <span className="ml-auto rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-primary">
              Foe host
            </span>
          )}
        </div>

        {world.error && (
          <div className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 font-mono text-[11px] text-destructive">
            {world.error}
          </div>
        )}

        {!live ? (
          <div className="space-y-4">
            <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
              Join the one persistent world shared by every player. The server
              keeps the terrain, builds, and your progress saved — what you do
              here stays here, and you'll see everyone else live.
            </p>
            {!canJoin && (
              <p className="font-mono text-[11px] leading-relaxed text-amber-300">
                Sign in with Grudge ID to join — offline guests can't enter the
                shared world.
              </p>
            )}
            <button
              onClick={() => world.join()}
              disabled={!canJoin}
              className="btn-pop w-full bg-primary px-4 py-2.5 font-mono text-xs font-black uppercase tracking-wide text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              🌐 Enter the shared world
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase text-muted-foreground">
                Players online ({world.peers.length + 1})
              </div>
              <ul className="space-y-1.5">
                <li className="flex items-center gap-2 rounded-md border border-card-border bg-background/40 px-3 py-1.5 font-mono text-xs">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="font-bold">You</span>
                </li>
                {world.peers.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center gap-2 rounded-md border border-card-border bg-background/40 px-3 py-1.5 font-mono text-xs"
                  >
                    <span className="h-2 w-2 rounded-full bg-sky-400" />
                    <span className="truncate">{p.name}</span>
                  </li>
                ))}
                {world.peers.length === 0 && (
                  <li className="px-3 py-1.5 font-mono text-[11px] italic text-muted-foreground">
                    You're the only one here right now…
                  </li>
                )}
              </ul>
            </div>

            <button
              onClick={() => world.leave()}
              className="btn-pop w-full bg-destructive px-4 py-2.5 font-mono text-xs font-black uppercase tracking-wide text-destructive-foreground"
            >
              Leave shared world
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
