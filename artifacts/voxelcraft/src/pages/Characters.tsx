/**
 * Voxel / Realms **4-slot era scene** — last selected drives every map/boss/room.
 *
 * Shared fleet: warlords + voxel (+ nexus) via Builder Postgres.
 * Independent games (Flare, etc.) do **not** appear here — own character API.
 *
 * @see docs/CHARACTER_ERAS.md
 */
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useGame } from "@/hooks/useGame";
import { Button } from "@/components/ui/button";
import {
  fourSlotRoster,
  fetchFleetCharactersDetailed,
  rosterEmptyHint,
  type FleetCharacter,
  type FleetRosterResult,
} from "@/lib/fleetCharacters";
import {
  APP_CHARACTER_SYSTEM,
  CHARACTER_ERA_POLICIES,
  fourSlotSceneOutline,
  getEraPolicy,
} from "@/lib/characterEras";
import {
  AVATAR_EDITOR_URL,
  GUEST_EXPLORER_ID,
  guestExplorerCharacter,
  resolvePlayerAvatar,
} from "@/lib/playerAvatarResolve";

function SlotCard({
  ch,
  active,
  index,
  onSelect,
}: {
  ch: FleetCharacter | null;
  active: boolean;
  index: number;
  onSelect: () => void;
}) {
  const plan = useMemo(
    () => resolvePlayerAvatar(ch ?? guestExplorerCharacter()),
    [ch],
  );
  const empty = !ch;
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative flex flex-col overflow-hidden rounded-xl border-2 text-left transition ${
        active
          ? "border-amber-400/90 bg-gradient-to-b from-amber-950/80 to-black/70 shadow-[0_0_24px_rgba(220,160,40,0.35)]"
          : "border-card-border bg-card/70 hover:border-accent/50 hover:bg-card"
      }`}
    >
      <div className="absolute right-2 top-2 z-10 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-black text-white/70">
        {index + 1}
      </div>
      {active && (
        <div className="absolute left-2 top-2 z-10 rounded bg-amber-500 px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-black">
          Selected
        </div>
      )}
      <div className="relative flex h-36 items-center justify-center bg-gradient-to-b from-slate-800/80 to-slate-950">
        {empty ? (
          <div
            className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-white/15 text-4xl shadow-inner"
            style={{
              background: `radial-gradient(circle at 35% 30%, #${plan.tintHex.toString(16).padStart(6, "0")}88, #111)`,
            }}
          >
            ＋
          </div>
        ) : (
          <img
            src={plan.portraitUrl}
            alt=""
            className="h-28 w-28 rounded-xl border-2 border-white/15 object-cover shadow-inner"
            style={{
              boxShadow: `0 0 24px #${plan.tintHex.toString(16).padStart(6, "0")}55`,
            }}
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <div className="font-mono text-sm font-black uppercase tracking-wide text-foreground">
          {empty ? "Empty slot" : ch!.name}
        </div>
        <div className="font-mono text-[10px] text-muted-foreground">
          {empty
            ? "Create in Avatar Editor or Foundry"
            : `${plan.raceId} · ${plan.classId}${typeof ch!.level === "number" ? ` · L${ch!.level}` : ""}`}
        </div>
        <div className="mt-auto font-mono text-[9px] uppercase tracking-wider text-white/40">
          mesh {plan.catalogKey} · {plan.pipeline}
          {ch?.gameEra ? ` · era ${ch.gameEra}` : ""}
        </div>
      </div>
    </button>
  );
}

export default function Characters() {
  const [, navigate] = useLocation();
  const {
    account,
    fleetCharacters,
    selectFleetCharacter,
    refreshFleetCharacters,
  } = useGame();
  const [busy, setBusy] = useState(false);
  const [rosterMeta, setRosterMeta] = useState<FleetRosterResult | null>(null);

  const eraPolicy = getEraPolicy(APP_CHARACTER_SYSTEM);
  const scene = fourSlotSceneOutline(APP_CHARACTER_SYSTEM);
  const signedIn = !!(account && !account.guest);

  useEffect(() => {
    if (!signedIn) return;
    void (async () => {
      const detailed = await fetchFleetCharactersDetailed();
      setRosterMeta(detailed);
      await refreshFleetCharacters();
    })();
  }, [signedIn, refreshFleetCharacters]);

  const slots = useMemo(
    () => fourSlotRoster(fleetCharacters),
    [fleetCharacters],
  );
  const activeId =
    account?.characterId ||
    fleetCharacters[0]?.id ||
    GUEST_EXPLORER_ID;

  const select = (ch: FleetCharacter | null) => {
    if (ch) selectFleetCharacter(ch.id);
    else selectFleetCharacter(GUEST_EXPLORER_ID);
  };

  const refresh = async () => {
    setBusy(true);
    try {
      const detailed = await fetchFleetCharactersDetailed();
      setRosterMeta(detailed);
      await refreshFleetCharacters();
    } finally {
      setBusy(false);
    }
  };

  const emptyHint = rosterEmptyHint(rosterMeta, signedIn);
  const createUrl =
    eraPolicy.createUrl ||
    CHARACTER_ERA_POLICIES.warlords.createUrl ||
    "https://character.grudge-studio.com?era=warlords";

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0c1018] via-[#121820] to-[#0a0c10] px-4 py-8 text-foreground">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-mono text-xl font-black uppercase tracking-widest text-amber-200">
              Characters · {eraPolicy.label}
            </h1>
            <p className="mt-1 max-w-xl font-mono text-xs text-muted-foreground">
              <strong className="text-foreground/90">4-slot era scene</strong>{" "}
              ({scene.sceneKey}). Shares Foundry{" "}
              <span className="text-foreground">warlords</span> heroes with
              optional voxel/nexus tags. Independent games (e.g. Flare) use their
              own character systems — not this roster.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/lobby")}
            >
              ← Lobby
            </Button>
            {!signedIn ? (
              <Button
                size="sm"
                onClick={() => navigate("/")}
                className="font-mono font-bold uppercase"
              >
                Sign in
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void refresh()}
              >
                {busy ? "…" : "Refresh roster"}
              </Button>
            )}
          </div>
        </div>

        {/* Status banner — explains 401 / empty without breaking play */}
        <div
          className={`mb-4 rounded-lg border px-3 py-2 font-mono text-[11px] leading-relaxed ${
            rosterMeta?.status === "unauthorized"
              ? "border-amber-500/40 bg-amber-950/40 text-amber-100"
              : "border-card-border bg-card/40 text-muted-foreground"
          }`}
        >
          {emptyHint}
          {rosterMeta?.erasLoaded?.length ? (
            <span className="mt-1 block text-white/50">
              Loaded eras: {rosterMeta.erasLoaded.join(", ")}
              {rosterMeta.fromCache ? " (cache)" : ""}
            </span>
          ) : null}
        </div>

        {/* Guest explorer always available */}
        <div className="mb-2 font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          Always available
        </div>
        <div className="mb-4">
          <SlotCard
            ch={guestExplorerCharacter(account?.username || "Explorer")}
            active={activeId === GUEST_EXPLORER_ID || !fleetCharacters.length}
            index={0}
            onSelect={() => selectFleetCharacter(GUEST_EXPLORER_ID)}
          />
        </div>

        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Fleet 4-slot · {eraPolicy.label}
          </div>
          <a
            href={createUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-[10px] font-bold uppercase tracking-wide text-amber-300/90 hover:text-amber-200"
          >
            Create hero ↗
          </a>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {slots.map((ch, i) => (
            <SlotCard
              key={ch?.id ?? `empty-${i}`}
              ch={ch}
              active={!!ch && ch.id === activeId}
              index={i}
              onSelect={() => {
                if (ch) select(ch);
                else window.open(createUrl, "_blank", "noopener,noreferrer");
              }}
            />
          ))}
        </div>

        <div className="mt-6 grid gap-3 rounded-xl border border-card-border bg-card/50 p-4 sm:grid-cols-2">
          <div>
            <div className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Avatar editor
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              Voxel / modular avatars on the shared account editor. Config rides
              the fleet character for Realms play.
            </p>
            <a
              href={AVATAR_EDITOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex rounded-md border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-amber-200 transition hover:bg-amber-500/25"
            >
              Open Avatar Editor ↗
            </a>
          </div>
          <div>
            <div className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Character Studio (Foundry)
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              Create into <strong>warlords</strong> or <strong>voxel</strong> era
              (4 slots each). Heroes sync via Builder Postgres — same JWT as this
              app.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a
                href="https://character.grudge-studio.com?era=warlords"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex rounded-md border border-card-border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-muted-foreground transition hover:text-accent"
              >
                Warlords ↗
              </a>
              <a
                href="https://character.grudge-studio.com?era=voxel"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex rounded-md border border-card-border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-muted-foreground transition hover:text-accent"
              >
                Voxel era ↗
              </a>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-center">
          <Button
            size="lg"
            onClick={() => navigate("/lobby")}
            className="font-mono font-black uppercase tracking-widest"
          >
            Use selected · continue to lobby
          </Button>
        </div>
      </div>
    </div>
  );
}
