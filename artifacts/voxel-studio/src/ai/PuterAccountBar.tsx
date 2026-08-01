import { usePuter } from "./PuterContext";

/**
 * Compact account row shown atop the AI panels. Surfaces the opt-in toggle for
 * the free Puter backup AI (used automatically when the main AI is down) and,
 * once enabled, the Puter login that powers it.
 */
export function PuterAccountBar() {
  const { enabled, setEnabled, ready, available, signedIn, user, signIn, signOut } =
    usePuter();

  if (!enabled) {
    return (
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <span className="text-[11px] text-muted-foreground">
          Backup AI off
        </span>
        <button
          onClick={() => setEnabled(true)}
          className="rounded-md bg-secondary px-2 py-1 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-muted"
        >
          Enable free backup AI
        </button>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground">
        Loading free backup AI…
      </div>
    );
  }

  if (!available) {
    return (
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <span className="text-[11px] text-muted-foreground">
          Backup AI unavailable
        </span>
        <button
          onClick={() => setEnabled(false)}
          className="text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
        >
          Turn off
        </button>
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <span className="text-[11px] text-muted-foreground">
          Free backup AI available
        </span>
        <span className="flex items-center gap-2">
          <button
            onClick={() => void signIn()}
            className="rounded-md bg-secondary px-2 py-1 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-muted"
          >
            Sign in with Puter
          </button>
          <button
            onClick={() => setEnabled(false)}
            className="text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
          >
            Turn off
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_1px] shadow-emerald-400/60" />
        Backup AI ready{user?.username ? ` · ${user.username}` : ""}
      </span>
      <span className="flex items-center gap-2">
        <button
          onClick={signOut}
          className="text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
        >
          Sign out
        </button>
        <button
          onClick={() => setEnabled(false)}
          className="text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
        >
          Turn off
        </button>
      </span>
    </div>
  );
}
