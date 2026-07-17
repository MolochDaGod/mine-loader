import { useGame } from "@/hooks/useGame";
import { totalDefense } from "@/lib/items";
import { MMO } from "@/lib/mmoUi";
import { MmoPanel, MmoTheme } from "./MmoChrome";
import "./mmo-ui.css";

/**
 * Character card — MMO UI 4 character-select / character-window chrome.
 * Shows fleet/offline hero summary, level, defense, equipment slots.
 */
export function CharacterCard() {
  const { player, account, equipment, cosmetics, fleetCharacters } = useGame();
  const def = totalDefense(equipment);
  const hero =
    fleetCharacters.find((c) => c.id === account?.characterId) ??
    fleetCharacters[0];
  const portrait = MMO.avatarExample;
  const classLabel =
    hero?.classId || hero?.raceId || account?.username || "Adventurer";

  return (
    <MmoTheme>
      <div className="mmo-char-card space-y-3">
        <div className="mmo-char-card__glow">
          <img
            src={portrait}
            alt=""
            className="mmo-char-card__portrait"
            onError={(e) => {
              e.currentTarget.src = MMO.charExample;
            }}
          />
        </div>
        <div className="text-center">
          <div className="font-mono text-sm font-black uppercase tracking-widest text-amber-100">
            {hero?.name || player.name}
          </div>
          <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-200/70">
            {classLabel} · Lv {player.level}
          </div>
        </div>
        <img src={MMO.charSep} alt="" className="mx-auto h-2 w-full max-w-[12rem] object-contain opacity-80" />
        <dl className="grid grid-cols-2 gap-2 font-mono text-[11px]">
          <Stat label="HP" value={`${Math.round(player.health)}/${player.maxHealth}`} />
          <Stat label="Hunger" value={`${Math.round(player.hunger)}/${player.maxHunger}`} />
          <Stat label="XP" value={`${player.xp}/${player.xpToNext}`} />
          <Stat label="Defense" value={String(def)} />
        </dl>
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
        {(cosmetics.hat || cosmetics.back) && (
          <div className="flex justify-center gap-2 font-mono text-[10px] text-amber-100/70">
            {cosmetics.hat && <span>{cosmetics.hat.emoji} {cosmetics.hat.name}</span>}
            {cosmetics.back && <span>{cosmetics.back.emoji} {cosmetics.back.name}</span>}
          </div>
        )}
      </div>
    </MmoTheme>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-amber-900/30 bg-black/35 px-2 py-1.5">
      <dt className="text-[9px] uppercase tracking-wider text-amber-200/50">{label}</dt>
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
