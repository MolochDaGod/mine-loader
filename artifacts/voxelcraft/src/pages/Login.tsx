import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { getSharedWorld } from "@workspace/api-client-react";
import { useGame } from "@/hooks/useGame";
import { parseWorldFile, type WorldFile } from "@/lib/worldShare";
import {
  consumeRedirectHandoff,
  consumeAuthReturn,
  signInWithGrudge,
  GrudgeAuthError,
  type GrudgeSession,
} from "@/lib/grudgeAuth";
import {
  capturePlayHandoff,
  handoffNavigatePath,
} from "@/lib/playHandoff";
import { Button } from "@/components/ui/button";
import RealmBackground from "@/components/RealmBackground";
import grudgeLogo from "@/assets/grudge-logo.png";

export default function Login() {
  const { login, loginWithGrudge, account } = useGame();
  const [, navigate] = useLocation();
  const [shared, setShared] = useState<WorldFile | null>(null);
  const [shareState, setShareState] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Already signed in (stay logged in) → lobby, unless an SSO handoff is in flight.
  // useGame also consumes URL handoff at provider level (hash-router safe).
  useEffect(() => {
    const q = window.location.search + window.location.hash;
    if (/sso_token|grudge_token|access_token|launch_token/.test(q)) return;
    if (account?.sessionToken) navigate("/lobby");
  }, [account?.sessionToken, navigate]);

  // If the page was opened with a ?w=<code> share link, fetch that world so we
  // can drop the player straight into it once they sign in.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("w");
    if (!code) return;
    let cancelled = false;
    setShareState("loading");
    getSharedWorld(code)
      .then((res) => {
        if (cancelled) return;
        const wf = parseWorldFile(res.data);
        if (wf) {
          setShared(wf);
          setShareState("idle");
        } else {
          setShareState("error");
        }
      })
      .catch(() => {
        if (!cancelled) setShareState("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Provision Realms player row (Mine-Loader Postgres). Best effort only —
  // never blocks lobby after Grudge ID. Use raw fetch so 401 does not surface
  // as an unhandled rejection that looks like "login broken".
  const provisionPlayer = async (session: GrudgeSession) => {
    if (!session.sessionToken) return;
    try {
      const r = await fetch("/api/me", {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.sessionToken}`,
        },
        credentials: "include",
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) {
        // Multiplayer lobby list needs this later; solo play does not.
        return;
      }
    } catch {
      /* offline / Realms API cold — ignore */
    }
  };

  const completeSignIn = (session: GrudgeSession) => {
    loginWithGrudge(session, shared ?? undefined);
    void provisionPlayer(session);
    // Capture mode=harvest|drc, mapId, room, baseId=explorer before routing.
    const play = capturePlayHandoff();
    // Share link → play; else restore pre-login route (join invite, etc.) or lobby.
    if (shared) {
      navigate("/play");
      return;
    }
    // Fleet play handoff takes priority over generic /lobby when mode/map set.
    if (
      play.autoPlay ||
      play.mapId ||
      play.room ||
      play.harvestFocus ||
      play.combatFocus
    ) {
      navigate(handoffNavigatePath(play));
      return;
    }
    const dest = consumeAuthReturn("/lobby");
    // Only allow same-app paths (no open redirect)
    navigate(dest.startsWith("/") && !dest.startsWith("//") ? dest : "/lobby");
  };

  // Handle SSO redirect handoff: sso_token / grudge_token in query or hash.
  useEffect(() => {
    let cancelled = false;
    // If we already have tokens in the URL, show signing state immediately.
    const q = window.location.search + window.location.hash;
    if (/sso_token|grudge_token|access_token|launch_token/.test(q)) {
      setSigningIn(true);
    }
    consumeRedirectHandoff()
      .then((session) => {
        if (!cancelled && session) completeSignIn(session);
        else if (!cancelled) setSigningIn(false);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSigningIn(false);
          setAuthError(
            err instanceof Error ? err.message : "Sign-in failed. Try again.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGrudgeSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      // Full-page redirect to id.grudge-studio.com/login (fleet best practice).
      // Promise rejects with popup_blocked while the tab navigates away.
      const session = await signInWithGrudge();
      completeSignIn(session);
    } catch (err) {
      if (err instanceof GrudgeAuthError && err.code === "popup_blocked") {
        // Redirect in progress — keep "Signing in…" visible.
        return;
      }
      if (err instanceof GrudgeAuthError && err.code === "cancelled") {
        setAuthError(null);
      } else {
        setAuthError(
          err instanceof Error ? err.message : "Sign-in failed. Try again.",
        );
      }
      setSigningIn(false);
    }
  };

  const playOffline = () => {
    const username = `Guest_${Math.floor(Math.random() * 9000 + 1000)}`;
    login(username, true, shared ?? undefined);
    // Share link → play. Otherwise lobby: survival seeds, islands, and Setup
    // (same Replit-style map picker; multiplayer still needs Grudge ID).
    navigate(shared ? "/play" : "/lobby");
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#0a1410] p-4">
      <RealmBackground />

      <div className="relative w-full max-w-md rounded-xl border-2 border-card-border bg-card/80 p-8 shadow-2xl backdrop-blur-md">
        <div className="mb-6 text-center">
          <div className="mb-2 text-5xl">🧊</div>
          <h1 className="font-mono text-3xl font-black uppercase tracking-tight text-foreground">
            Grudox Realms
          </h1>
          <p className="mt-1 font-mono text-xs uppercase tracking-[0.3em] text-accent">
            Racalvin The Pirate King
          </p>
        </div>

        {shareState === "loading" && (
          <div className="mb-4 rounded-md border border-card-border bg-background/60 px-3 py-2 text-center font-mono text-xs text-muted-foreground">
            Loading shared world…
          </div>
        )}
        {shareState === "error" && (
          <div className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-center font-mono text-xs text-destructive">
            That share link is invalid or expired.
          </div>
        )}
        {shared && (
          <div className="mb-4 rounded-md border border-accent/50 bg-accent/10 px-3 py-2 text-center font-mono text-xs text-accent">
            🔗 You've been invited to <b>{shared.name}</b> — sign in to explore it.
          </div>
        )}
        {authError && (
          <div className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-center font-mono text-xs text-destructive">
            {authError}
          </div>
        )}

        <div className="space-y-3">
          <Button
            className="w-full"
            size="lg"
            onClick={handleGrudgeSignIn}
            disabled={signingIn}
          >
            {signingIn ? "Signing in…" : "🛡 Sign in with Grudge ID"}
          </Button>
          <Button
            variant="secondary"
            className="w-full"
            onClick={playOffline}
            disabled={signingIn}
          >
            Play offline
          </Button>
          <button
            onClick={() => navigate("/defs")}
            className="w-full rounded-md py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground transition hover:text-accent"
          >
            📖 Browse the Codex
          </button>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Sign in with your Grudge ID to keep your world and identity across
          devices. Playing offline saves only to this browser.
        </p>

        <div className="mt-6 flex flex-col items-center gap-1.5 border-t border-card-border pt-5">
          <img
            src={grudgeLogo}
            alt="Grudge Studio"
            className="h-14 w-14 object-contain drop-shadow-[0_2px_8px_rgba(212,175,55,0.35)]"
          />
          <span className="font-mono text-[10px] uppercase tracking-[0.35em] text-muted-foreground">
            A <span className="font-bold text-amber-400">Grudge Studio</span> Game
          </span>
        </div>
      </div>
    </div>
  );
}
