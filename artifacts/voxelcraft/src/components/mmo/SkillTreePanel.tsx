import { useMemo, useState } from "react";
import { useGame } from "@/hooks/useGame";
import { RPG5 } from "@/lib/rpgGameUi";
import { MMO } from "@/lib/mmoUi";

/**
 * Class / weapon skill panel — craftpix-896711 part_5.psd
 * (Spell Container rows + Talent node frames).
 *
 * Production main-panel surface for class skills (not harvest tools).
 */

type WeaponFamily =
  | "sword"
  | "axe"
  | "bow"
  | "staff"
  | "spear"
  | "dagger"
  | "mace";

type SkillRow = {
  id: string;
  family: WeaponFamily;
  name: string;
  rank: number;
  maxRank: number;
  reqLevel: number;
  blurb: string;
  ribbon: "green" | "orange" | "red" | "gray";
  icon: string;
};

const CLASS_SKILLS: SkillRow[] = [
  {
    id: "sword_slash",
    family: "sword",
    name: "Vengeful Slash",
    rank: 1,
    maxRank: 5,
    reqLevel: 1,
    blurb: "Primary sword strike — chains into cleave.",
    ribbon: "green",
    icon: MMO.iconSword,
  },
  {
    id: "sword_cleave",
    family: "sword",
    name: "Heroic Cleave",
    rank: 0,
    maxRank: 5,
    reqLevel: 4,
    blurb: "Wide arc after two slashes.",
    ribbon: "orange",
    icon: MMO.iconSword,
  },
  {
    id: "sword_reprisal",
    family: "sword",
    name: "Crimson Reprisal",
    rank: 0,
    maxRank: 3,
    reqLevel: 10,
    blurb: "Counter after a successful parry.",
    ribbon: "red",
    icon: MMO.iconDeath,
  },
  {
    id: "axe_chop",
    family: "axe",
    name: "Rending Chop",
    rank: 1,
    maxRank: 5,
    reqLevel: 1,
    blurb: "Heavy axe hit — bonus vs wood/armor.",
    ribbon: "green",
    icon: MMO.iconSword,
  },
  {
    id: "axe_spin",
    family: "axe",
    name: "Carnage Spin",
    rank: 0,
    maxRank: 4,
    reqLevel: 8,
    blurb: "360° whirlwind while sprinting.",
    ribbon: "orange",
    icon: MMO.iconDeath,
  },
  {
    id: "bow_shot",
    family: "bow",
    name: "Quick Shot",
    rank: 1,
    maxRank: 5,
    reqLevel: 1,
    blurb: "Fast arrow — low stamina.",
    ribbon: "green",
    icon: MMO.iconArrows,
  },
  {
    id: "bow_multi",
    family: "bow",
    name: "Multishot",
    rank: 0,
    maxRank: 4,
    reqLevel: 6,
    blurb: "Fire a fan of arrows.",
    ribbon: "orange",
    icon: MMO.iconArrows,
  },
  {
    id: "staff_bolt",
    family: "staff",
    name: "Fire Bolt",
    rank: 1,
    maxRank: 5,
    reqLevel: 1,
    blurb: "Core mage projectile.",
    ribbon: "green",
    icon: MMO.iconFire,
  },
  {
    id: "staff_wave",
    family: "staff",
    name: "Flame Wave",
    rank: 0,
    maxRank: 4,
    reqLevel: 7,
    blurb: "Cone of fire — unlocks spell bar synergy.",
    ribbon: "orange",
    icon: MMO.iconFire,
  },
  {
    id: "spear_thrust",
    family: "spear",
    name: "Thrust",
    rank: 1,
    maxRank: 5,
    reqLevel: 1,
    blurb: "Long-reach poke.",
    ribbon: "green",
    icon: MMO.iconArrows,
  },
  {
    id: "dagger_stab",
    family: "dagger",
    name: "Shadow Stab",
    rank: 1,
    maxRank: 5,
    reqLevel: 1,
    blurb: "Fast backstab window.",
    ribbon: "green",
    icon: MMO.iconDeath,
  },
  {
    id: "mace_smite",
    family: "mace",
    name: "Smite",
    rank: 1,
    maxRank: 5,
    reqLevel: 1,
    blurb: "Crushing blow — bonus stun chance.",
    ribbon: "green",
    icon: MMO.iconShield,
  },
];

const FAMILIES: { id: WeaponFamily | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "sword", label: "Sword" },
  { id: "axe", label: "Axe" },
  { id: "bow", label: "Bow" },
  { id: "staff", label: "Staff" },
  { id: "spear", label: "Spear" },
  { id: "dagger", label: "Dagger" },
  { id: "mace", label: "Mace" },
];

function ribbonUrl(r: SkillRow["ribbon"]): string {
  switch (r) {
    case "green":
      return RPG5.ribbonGreen;
    case "orange":
      return RPG5.ribbonOrange;
    case "red":
      return RPG5.ribbonRed;
    default:
      return RPG5.ribbonGray;
  }
}

export function SkillTreePanel() {
  const { player } = useGame();
  const [family, setFamily] = useState<WeaponFamily | "all">("all");
  const [picked, setPicked] = useState<string | null>(null);

  const rows = useMemo(() => {
    return CLASS_SKILLS.filter((s) =>
      family === "all" ? true : s.family === family,
    );
  }, [family]);

  const selected =
    CLASS_SKILLS.find((s) => s.id === picked) ?? rows[0] ?? CLASS_SKILLS[0];

  const points = Math.max(0, player.level - 1);

  return (
    <div className="flex flex-col gap-3 text-amber-50">
      {/* Header bar from part_5 spell container */}
      <div
        className="relative flex items-center justify-between px-3 py-2"
        style={{
          backgroundImage: `url(${RPG5.spellActionBar})`,
          backgroundSize: "100% 100%",
          minHeight: "2.75rem",
        }}
      >
        <div className="flex items-center gap-2">
          <div
            className="relative flex h-9 w-9 items-center justify-center"
            style={{
              backgroundImage: `url(${RPG5.headerIconBorder})`,
              backgroundSize: "contain",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "center",
            }}
          >
            <img src={MMO.iconSword} alt="" className="h-5 w-5 object-contain" />
          </div>
          <div>
            <div className="font-mono text-[11px] font-black uppercase tracking-widest">
              Class Skills
            </div>
            <div className="font-mono text-[9px] text-amber-100/60">
              Weapon trees · part_5 spell book
            </div>
          </div>
        </div>
        <div
          className="flex items-center gap-1 px-2 py-1 font-mono text-[10px] font-black"
          style={{
            backgroundImage: `url(${RPG5.talentPoints})`,
            backgroundSize: "100% 100%",
            minWidth: "4.5rem",
            justifyContent: "center",
          }}
          title="Unspent skill points (level-based)"
        >
          {points} pts
        </div>
      </div>

      {/* Family tabs */}
      <div className="flex flex-wrap gap-1">
        {FAMILIES.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              setFamily(f.id);
              setPicked(null);
            }}
            className={`rounded px-2 py-1 font-mono text-[9px] font-black uppercase tracking-wide ${
              family === f.id
                ? "bg-amber-600/90 text-black"
                : "bg-black/40 text-amber-100/70 hover:bg-black/60"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Talent nodes strip */}
      <div
        className="flex flex-wrap justify-center gap-2 py-2"
        style={{
          backgroundImage: `url(${RPG5.talentBar})`,
          backgroundSize: "100% 100%",
          minHeight: "4.5rem",
        }}
      >
        {rows.slice(0, 8).map((s, i) => {
          const unlocked = player.level >= s.reqLevel;
          const active = selected?.id === s.id;
          return (
            <button
              key={s.id}
              type="button"
              title={s.name}
              onClick={() => setPicked(s.id)}
              className="relative flex h-12 w-12 items-center justify-center"
              style={{
                backgroundImage: `url(${RPG5.talentFrame})`,
                backgroundSize: "contain",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
                filter: unlocked ? undefined : "grayscale(0.9) brightness(0.55)",
                opacity: active ? 1 : 0.9,
              }}
            >
              {active && unlocked && (
                <span
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage: `url(${RPG5.talentOverlay})`,
                    backgroundSize: "contain",
                    backgroundRepeat: "no-repeat",
                    backgroundPosition: "center",
                  }}
                />
              )}
              <img
                src={s.icon}
                alt=""
                className="relative z-[1] h-6 w-6 object-contain"
              />
              {i < rows.length - 1 && i < 7 && (
                <img
                  src={RPG5.talentArrow((i % 10) + 1)}
                  alt=""
                  className="pointer-events-none absolute -right-3 top-1/2 h-3 w-3 -translate-y-1/2 opacity-70"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Spell list rows */}
      <div
        className="max-h-[22rem] space-y-1.5 overflow-y-auto pr-1"
        style={{
          backgroundImage: `url(${RPG5.scrollBar})`,
          backgroundPosition: "right center",
          backgroundRepeat: "no-repeat",
          backgroundSize: "10px 100%",
        }}
      >
        {rows.map((s) => {
          const unlocked = player.level >= s.reqLevel;
          const active = selected?.id === s.id;
          const ribbon = unlocked ? ribbonUrl(s.ribbon) : RPG5.ribbonGray;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setPicked(s.id)}
              className="relative flex w-full items-center gap-2 px-2 py-1.5 text-left"
              style={{
                backgroundImage: `url(${RPG5.spellRowBg})`,
                backgroundSize: "100% 100%",
                minHeight: "3.25rem",
                outline: active ? "1px solid rgba(255,200,80,0.55)" : undefined,
                opacity: unlocked ? 1 : 0.55,
              }}
            >
              <div
                className="relative flex h-10 w-10 shrink-0 items-center justify-center"
                style={{
                  backgroundImage: `url(${RPG5.spellIconBg})`,
                  backgroundSize: "contain",
                  backgroundRepeat: "no-repeat",
                  backgroundPosition: "center",
                }}
              >
                <img src={s.icon} alt="" className="h-6 w-6 object-contain" />
                <span
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage: `url(${RPG5.spellIconOverlay})`,
                    backgroundSize: "contain",
                    backgroundRepeat: "no-repeat",
                  }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-[12px] font-black uppercase tracking-wide">
                  {s.name}
                </div>
                <div className="truncate font-mono text-[9px] text-amber-100/55">
                  {s.family} · Lv {s.reqLevel}
                  {!unlocked ? " · Locked" : ""}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-center gap-0.5">
                <img
                  src={ribbon}
                  alt=""
                  className="h-5 w-10 object-contain"
                />
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: s.maxRank }).map((_, i) => (
                    <img
                      key={i}
                      src={RPG5.rank(i + 1)}
                      alt=""
                      className="h-3 w-3 object-contain"
                      style={{
                        opacity: i < s.rank ? 1 : 0.25,
                        filter: i < s.rank ? undefined : "grayscale(1)",
                      }}
                    />
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Detail tooltip */}
      {selected && (
        <div
          className="p-3 font-mono text-xs leading-relaxed"
          style={{
            backgroundImage: `url(${RPG5.tooltip})`,
            backgroundSize: "100% 100%",
            minHeight: "4.5rem",
          }}
        >
          <div className="font-black uppercase tracking-wide text-amber-100">
            {selected.name}
          </div>
          <p className="mt-1 text-amber-50/85">{selected.blurb}</p>
          <p className="mt-1 text-[10px] text-amber-200/50">
            Rank {selected.rank}/{selected.maxRank} · Requires level{" "}
            {selected.reqLevel}
            {player.level >= selected.reqLevel
              ? " · Ready"
              : ` · Need level ${selected.reqLevel}`}
          </p>
        </div>
      )}
    </div>
  );
}
