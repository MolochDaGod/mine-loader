/**
 * 4-slot fleet character page — last selected drives every map/boss/room enter.
 * Links to the fleet avatar editor for voxel/shared account assets.
 */
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useGame } from "@/hooks/useGame";
import { Button } from "@/components/ui/button";
import {
  fourSlotRoster,
  type FleetCharacter,
} from "@/lib/fleetCharacters";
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
        <div
          className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-white/15 text-4xl shadow-inner"
          style={{
            background: `radial-gradient(circle at 35% 30%, #${plan.tintHex.toString(16).padStart(6, "0")}88, #111)`,
          }}
        >
          {empty ? "＋" : plan.weaponStyle === "magic" ? "🔮" : plan.weaponStyle === "bow" ? "🏹" : "⚔️"}
        </div>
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

  useEffect(() => {
    if (account && !account.guest) void refreshFleetCharacters();
  }, [account, refreshFleetCharacters]);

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
      await refreshFleetCharacters();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0c1018] via-[#121820] to-[#0a0c10] px-4 py-8 text-foreground">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-mono text-xl font-black uppercase tracking-widest text-amber-200">
              Characters
            </h1>
            <p className="mt-1 max-w-xl font-mono text-xs text-muted-foreground">
              Last selected hero is used for every map, boss island, editor room,
              and multiplayer join. Guests play as{" "}
              <span className="text-foreground">Explorer</span> (full mesh +
              combat animations).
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
            <Button
              variant="outline"
              size="sm"
              disabled={busy || !account || account.guest}
              onClick={() => void refresh()}
            >
              {busy ? "…" : "Refresh roster"}
            </Button>
          </div>
        </div>

        {/* Guest explorer always available */}
        <div className="mb-4">
          <SlotCard
            ch={guestExplorerCharacter(account?.username || "Explorer")}
            active={activeId === GUEST_EXPLORER_ID || !fleetCharacters.length}
            index={0}
            onSelect={() => selectFleetCharacter(GUEST_EXPLORER_ID)}
          />
        </div>

        <div className="mb-2 font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          Fleet 4-slot roster
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {slots.map((ch, i) => (
            <SlotCard
              key={ch?.id ?? `empty-${i}`}
              ch={ch}
              active={!!ch && ch.id === activeId}
              index={i}
              onSelect={() => select(ch)}
            />
          ))}
        </div>

        <div className="mt-6 grid gap-3 rounded-xl border border-card-border bg-card/50 p-4 sm:grid-cols-2">
          <div>
            <div className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Avatar editor
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              Build voxel / modular avatars on the shared account editor. Assets
              sync via Grudge ID character config for Realms play.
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
              Character Studio
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              Foundry 4-slot Warlords heroes (race, class, loadout) live on
              character.grudge-studio.com and feed this roster.
            </p>
            <a
              href="https://character.grudge-studio.com?era=warlords"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex rounded-md border border-card-border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-muted-foreground transition hover:text-accent"
            >
              Open Foundry ↗
            </a>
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
