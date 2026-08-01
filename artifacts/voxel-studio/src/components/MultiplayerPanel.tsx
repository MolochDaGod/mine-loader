import { useState } from "react";
import { normalizeSessionId } from "@workspace/net-protocol";
import type { Multiplayer } from "@/net/useMultiplayer";
import { loadProfile, saveProfile, sanitizePlayerName } from "@/lib/playerProfile";
import { usePuter } from "@/ai/PuterContext";
import { getPuter } from "@/ai/puter";

// ---------------------------------------------------------------------------
// MultiplayerPanel — session lifecycle UI for the left sidebar.
// ---------------------------------------------------------------------------
// Offline by default (single-player is untouched). Hosting and joining are the
// same action: connecting to a room code creates it if absent. A fresh room is
// seeded with your current world; an existing room hands you its shared world.
// ---------------------------------------------------------------------------

function randomCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 5; i++)
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export function readRoomFromUrl(): string {
  try {
    return normalizeSessionId(new URLSearchParams(window.location.search).get("room") ?? "");
  } catch {
    return "";
  }
}

function inviteLink(session: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${window.location.origin}${base}?room=${encodeURIComponent(session)}`;
}

export function MultiplayerPanel({ mp }: { mp: Multiplayer }) {
  const urlRoom = readRoomFromUrl();
  // Device-local player profile: the name survives reloads and follows the
  // player into every session (no password — pick a name once and play).
  const [name, setName] = useState(() => loadProfile().name);
  const [room, setRoom] = useState(urlRoom || randomCode());
  const [copied, setCopied] = useState(false);
  const puter = usePuter();
  const [signingIn, setSigningIn] = useState(false);

  const connected = mp.status === "connected";
  const connecting = mp.status === "connecting";

  const setAndSaveName = (raw: string) => {
    setName(raw);
    saveProfile({ name: raw });
  };

  // Grudge ID (Puter) sign-in: optional — pulls the account's username into
  // the profile so the same identity shows up on every device.
  const signInGrudgeId = async () => {
    setSigningIn(true);
    try {
      if (!puter.enabled) puter.setEnabled(true); // injects the SDK on demand
      // The SDK loads async after opt-in; poll the window global briefly until
      // it's usable (context state would be stale inside this closure).
      const deadline = Date.now() + 6000;
      while (!getPuter() && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 250));
      }
      if (!getPuter()) return; // SDK blocked/unreachable — keep typed name
      const ok = await puter.signIn();
      if (ok) {
        // Read the SDK directly — the context's `user` state updates async and
        // would be stale inside this closure.
        try {
          const u = await getPuter()?.auth.getUser();
          const username = sanitizePlayerName(u?.username ?? "");
          if (username) setAndSaveName(username);
        } catch {
          /* keep the typed name */
        }
      }
    } finally {
      setSigningIn(false);
    }
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink(mp.session));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — ignore */
    }
  };

  if (connected) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-border bg-background px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span className="text-xs font-medium">Connected</span>
            <span className="ml-auto font-mono text-xs text-muted-foreground">
              {mp.session}
            </span>
          </div>
        </div>

        <button
          onClick={copyInvite}
          className="w-full rounded-md bg-secondary px-3 py-2 text-xs font-medium hover:bg-muted"
        >
          {copied ? "Invite link copied!" : "Copy invite link"}
        </button>

        <div className="space-y-1">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Players ({mp.players.length})
          </p>
          <ul className="space-y-1">
            {mp.players.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-2 rounded-md bg-secondary px-2 py-1.5 text-xs"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
                <span className="truncate">{p.name}</span>
                {p.id === mp.self?.id && (
                  <span className="ml-auto text-[10px] text-muted-foreground">you</span>
                )}
              </li>
            ))}
          </ul>
        </div>

        <button
          onClick={mp.disconnect}
          className="w-full rounded-md bg-destructive px-3 py-2 text-xs font-semibold text-destructive-foreground hover:opacity-90"
        >
          Leave session
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div>
        <label className="mb-1 block text-[10px] uppercase tracking-wide text-muted-foreground">
          Display name
        </label>
        <input
          value={name}
          onChange={(e) => setAndSaveName(e.target.value)}
          placeholder="Player"
          maxLength={24}
          data-testid="input-player-name"
          className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
        />
        <button
          onClick={signInGrudgeId}
          disabled={signingIn}
          data-testid="button-grudge-id"
          className="mt-1 w-full rounded-md bg-secondary px-2 py-1.5 text-[11px] font-medium hover:bg-muted disabled:opacity-40"
        >
          {signingIn ? "Signing in…" : "Use my Grudge ID (Puter sign-in)"}
        </button>
      </div>
      <div>
        <label className="mb-1 block text-[10px] uppercase tracking-wide text-muted-foreground">
          Session code
        </label>
        <div className="flex gap-1">
          <input
            value={room}
            onChange={(e) => setRoom(normalizeSessionId(e.target.value))}
            placeholder="room-code"
            className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1.5 font-mono text-sm"
          />
          <button
            onClick={() => setRoom(randomCode())}
            title="Generate a new code"
            className="rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted"
          >
            New
          </button>
        </div>
      </div>

      <button
        onClick={() => {
          const clean = sanitizePlayerName(name);
          saveProfile({ name: clean });
          mp.connect(room, clean);
        }}
        disabled={connecting || !room}
        className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
      >
        {connecting ? "Connecting…" : "Host / Join session"}
      </button>

      {mp.status === "full" && (
        <p className="text-[11px] text-destructive">Session is full — try another code.</p>
      )}
      {mp.status === "error" && (
        <p className="text-[11px] text-destructive">
          Could not connect. Is the API server running?
        </p>
      )}
      {mp.status === "closed" && (
        <p className="text-[11px] text-muted-foreground">Disconnected.</p>
      )}

      <p className="text-[11px] leading-snug text-muted-foreground">
        Share the code or invite link. A new room starts from your current world;
        joining an existing room loads its shared world. Solo play is unaffected.
      </p>
    </div>
  );
}

/** Compact, always-visible player roster shown over the viewport when connected. */
export function MultiplayerOverlay({ mp }: { mp: Multiplayer }) {
  if (mp.status !== "connected") return null;
  return (
    <div className="pointer-events-none absolute left-4 top-4 z-30 rounded-md border border-border bg-card/80 px-3 py-2 backdrop-blur">
      <div className="mb-1 flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        <span className="font-mono text-[11px] text-muted-foreground">{mp.session}</span>
      </div>
      <ul className="space-y-0.5">
        {mp.players.map((p) => (
          <li key={p.id} className="flex items-center gap-1.5 text-[11px]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: p.color }}
            />
            <span>{p.name}</span>
            {p.id === mp.self?.id && (
              <span className="text-[9px] text-muted-foreground">(you)</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
