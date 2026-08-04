import { useEffect, useRef, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { joinLobbyWorld } from "@workspace/api-client-react";
import { useGame } from "@/hooks/useGame";
import {
  consumeRedirectHandoff,
  stashAuthReturn,
  signInWithGrudge,
  GrudgeAuthError,
  type GrudgeSession,
} from "@/lib/grudgeAuth";
import { Button } from "@/components/ui/button";
import grudgeLogo from "@/assets/grudge-logo.png";

type Phase = "idle" | "signing-in" | "joining" | "error";

export default function Join() {
  const [, params] = useRoute("/join/:code");
  const code = params?.code ? decodeURIComponent(params.code) : "";
  const { account, loginWithGrudge, setCurrentWorld } = useGame();
  const [, navigate] = useLocation();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const joinedRef = useRef(false);

  const doJoin = async (token: string) => {
    if (joinedRef.current) return;
    joinedRef.current = true;
    setPhase("joining");
    setError(null);
    try {
      const world = await joinLobbyWorld(
        { code },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setCurrentWorld({
        id: world.id,
        name: world.name,
        isPublic: world.isPublic,
      });
      navigate("/play");
    } catch {
      joinedRef.current = false;
      setPhase("error");
      setError("That invite link is invalid or has expired.");
    }
  };

  const completeSignIn = (session: GrudgeSession) => {
    loginWithGrudge(session);
    if (session.sessionToken) {
      // Optional Realms player upsert — never block join on 401
      void fetch("/api/me", {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.sessionToken}`,
        },
        credentials: "include",
      }).catch(() => {});
      void doJoin(session.sessionToken);
    }
  };

  // If we're already signed in, join immediately.
  useEffect(() => {
    if (!code) {
      setPhase("error");
      setError("Missing invite code.");
      return;
    }
    if (account?.sessionToken) void doJoin(account.sessionToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, account?.sessionToken]);

  // Handle a popup-blocked redirect handoff coming back to this page.
  useEffect(() => {
    let cancelled = false;
    consumeRedirectHandoff()
      .then((session) => {
        if (!cancelled && session) completeSignIn(session);
      })
      .catch(() => {
        if (!cancelled) {
          setPhase("error");
          setError("Sign-in failed. Try again.");
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = async () => {
    setPhase("signing-in");
    setError(null);
    try {
      // Return to this invite after full-page Grudge ID login.
      if (code) stashAuthReturn(`/join/${encodeURIComponent(code)}`);
      const session = await signInWithGrudge();
      completeSignIn(session);
    } catch (err) {
      if (err instanceof GrudgeAuthError && err.code === "popup_blocked") return;
      if (err instanceof GrudgeAuthError && err.code === "cancelled") {
        setPhase("idle");
        return;
      }
      setPhase("error");
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#1a2a4a] via-[#2a3a2a] to-[#1a1a1a] p-4">
      <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:32px_32px]" />
      <div className="relative w-full max-w-md rounded-xl border-2 border-card-border bg-card/90 p-8 text-center shadow-2xl backdrop-blur">
        <div className="mb-2 text-5xl">🔗</div>
        <h1 className="font-mono text-2xl font-black uppercase tracking-tight text-foreground">
          World Invite
        </h1>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          You've been invited to a private world.
        </p>

        {error && (
          <div className="mt-4 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 font-mono text-xs text-destructive">
            {error}
          </div>
        )}

        <div className="mt-6 space-y-3">
          {(phase === "joining" || phase === "signing-in") && (
            <p className="font-mono text-sm text-accent">
              {phase === "joining" ? "Joining world…" : "Signing in…"}
            </p>
          )}

          {!account?.sessionToken && phase !== "joining" && (
            <Button
              className="w-full"
              size="lg"
              onClick={handleSignIn}
              disabled={phase === "signing-in"}
            >
              🛡 Sign in with Grudge ID to join
            </Button>
          )}

          {phase === "error" && account?.sessionToken && (
            <Button className="w-full" onClick={() => navigate("/lobby")}>
              Back to lobby
            </Button>
          )}

          <button
            onClick={() => navigate("/")}
            className="w-full font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent"
          >
            Cancel
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center gap-1.5 border-t border-card-border pt-5">
          <img
            src={grudgeLogo}
            alt="Grudge Studio"
            className="h-10 w-10 object-contain drop-shadow-[0_2px_8px_rgba(212,175,55,0.35)]"
          />
          <span className="font-mono text-[10px] uppercase tracking-[0.35em] text-muted-foreground">
            A <span className="font-bold text-amber-400">Grudge Studio</span> Game
          </span>
        </div>
      </div>
    </div>
  );
}
