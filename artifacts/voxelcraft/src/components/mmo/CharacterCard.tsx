import { useMemo } from "react";
import { useGame } from "@/hooks/useGame";
import { totalDefense } from "@/lib/items";
import {
  guestExplorerCharacter,
  GUEST_EXPLORER_ID,
  resolvePlayerAvatar,
} from "@/lib/playerAvatarResolve";
import { skillKitForStyle } from "@/lib/weaponSkills";
import { MMO } from "@/lib/mmoUi";
import { MmoPanel, MmoTheme } from "./MmoChrome";
import "./mmo-ui.css";

/**
 * Character card — fleet/Explorer summary, defense, equipment, skill kit.
 * Best practice: always resolve a playable avatar plan (never empty hero).
 */
export function CharacterCard() {
  const { player, account, equipment, cosmetics, fleetCharacters } = useGame();
  const def = totalDefense(equipment);
  const hero = useMemo(() => {
    const id = account?.characterId;
    if (id && id !== GUEST_EXPLORER_ID) {
      return (
        fleetCharacters.find((c) => c.id === id) ??
        fleetCharacters[0] ??
        guestExplorerCharacter(account?.username || player.name)
      );
    }
    return (
      fleetCharacters[0] ??
      guestExplorerCharacter(account?.username || player.name)
    );
  }, [account?.characterId, account?.username, fleetCharacters, player.name]);

  const plan = useMemo(() => resolvePlayerAvatar(hero), [hero]);
  const kit = useMemo(
    () => skillKitForStyle(plan.weaponStyle),
    [plan.weaponStyle],
  );
  // Race portraits from avatarbaseraces pack (Explorer assist), not Warlords GLB thumbs
  const portrait = plan.portraitUrl || MMO.avatarExample;
  const classLabel = plan.classId || plan.raceId || "Explorer";

  return (
    <MmoTheme>
      <div className="mmo-char-card space-y-3">
        <div className="mmo-char-card__glow">
          <img
            src={portrait}
            alt=""
            className="mmo-char-card__portrait"
            onError={(e) => {
              e.currentTarget.src = MMO.avatarExample || MMO.charExample;
            }}
          />
        </div>
        <div className="text-center">
          <div className="font-mono text-sm font-black uppercase tracking-widest text-amber-100">
            {hero.name || player.name}
          </div>
          <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-200/70">
            {classLabel} · Lv {player.level} · {plan.pipeline}
          </div>
          <div className="mt-0.5 font-mono text-[9px] text-amber-100/45">
            mesh {plan.catalogKey} · {plan.weaponStyle}
          </div>
        </div>
        <img
          src={MMO.charSep}
          alt=""
          className="mx-auto h-2 w-full max-w-[12rem] object-contain opacity-80"
        />
        <dl className="grid grid-cols-2 gap-2 font-mono text-[11px]">
          <Stat
            label="HP"
            value={`${Math.round(player.health)}/${player.maxHealth}`}
          />
          <Stat
            label="Hunger"
            value={`${Math.round(player.hunger)}/${player.maxHunger}`}
          />
          <Stat label="XP" value={`${player.xp}/${player.xpToNext}`} />
          <Stat label="Defense" value={String(def)} />
        </dl>

        <div className="font-mono text-[9px] font-black uppercase tracking-widest text-amber-200/50">
          Equipment
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {(["helmet", "chest", "legs", "boots"] as const).map((slot) => {
            const piece = equipment[slot];
            return (
              <div
                key={slot}
                title={piece?.name ?? slot}
                className="flex aspect-square flex-col items-center justify-center rounded border border-amber-900/40 bg-black/40 p-1"
                style={{
                  backgroundImage: `url(${MMO.invSlot})`,
                  backgroundSize: "100% 100%",
                }}
              >
                <span className="text-lg leading-none">
                  {piece?.emoji ?? "·"}
                </span>
                <span className="mt-0.5 truncate text-[8px] uppercase text-amber-100/50">
                  {slot.slice(0, 4)}
                </span>
              </div>
            );
          })}
        </div>

        <div className="font-mono text-[9px] font-black uppercase tracking-widest text-amber-200/50">
          Weapon skills · 1–5 · F · R
        </div>
        <div className="grid grid-cols-4 gap-1">
          {kit.slice(0, 7).map((s) => (
            <div
              key={s.id}
              title={`${s.name}: ${s.blurb}`}
              className="flex flex-col items-center rounded border border-amber-900/35 bg-black/35 px-0.5 py-1"
            >
              <span className="text-sm leading-none">{s.emoji}</span>
              <span className="mt-0.5 truncate text-[7px] font-bold uppercase text-amber-100/70">
                {typeof s.slot === "number" ? s.slot : s.slot === "class" ? "F" : "R"}
              </span>
            </div>
          ))}
        </div>

        {(cosmetics.hat || cosmetics.back) && (
          <div className="flex justify-center gap-2 font-mono text-[10px] text-amber-100/70">
            {cosmetics.hat && (
              <span>
                {cosmetics.hat.emoji} {cosmetics.hat.name}
              </span>
            )}
            {cosmetics.back && (
              <span>
                {cosmetics.back.emoji} {cosmetics.back.name}
              </span>
            )}
          </div>
        )}
      </div>
    </MmoTheme>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-amber-900/30 bg-black/35 px-2 py-1.5">
      <dt className="text-[9px] uppercase tracking-wider text-amber-200/50">
        {label}
      </dt>
      <dd className="font-black text-amber-50">{value}</dd>
    </div>
  );
}

/** Compact card for side-panel without full glow. */
export function CharacterCardCompact() {
  return (
    <MmoPanel className="p-2">
      <CharacterCard />
    </MmoPanel>
  );
}
