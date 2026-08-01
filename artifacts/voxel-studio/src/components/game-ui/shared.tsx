import {
  Heart,
  Sparkles,
  Beef,
  Droplet,
  Zap,
  Star,
  Flame,
  Trophy,
  Target,
  Coins,
  Boxes,
  Crosshair,
  Clock,
  Gem,
  Swords,
  Skull,
  Crown,
  type LucideIcon,
} from "lucide-react";
import { ItemIcon } from "@/game-ui/icons";
import { RARITY_COLOR, type ItemDef, type Rarity } from "@/game-ui/types";

// Map a HUD widget / mode-resource key to a themed lucide icon so each game
// type reads at a glance (health vs mana vs hunger vs combo) instead of every
// bar/counter looking identical. Keys are normalized to letters only so ids,
// resource keys and binds ("resource:mana") all resolve.
const HUD_ICONS: Record<string, LucideIcon> = {
  health: Heart,
  hp: Heart,
  mana: Sparkles,
  hunger: Beef,
  food: Beef,
  thirst: Droplet,
  water: Droplet,
  stamina: Zap,
  energy: Zap,
  xp: Star,
  experience: Star,
  combo: Flame,
  score: Trophy,
  targets: Target,
  target: Target,
  gold: Coins,
  coins: Coins,
  blocks: Boxes,
  blockcount: Boxes,
  materials: Boxes,
  ammo: Crosshair,
  minerals: Gem,
  army: Swords,
  boss: Skull,
  hero: Crown,
  time: Clock,
  timer: Clock,
};

export function hudIcon(key: string | null | undefined): LucideIcon | null {
  if (!key) return null;
  const k = key.toLowerCase().replace(/[^a-z]/g, "");
  return HUD_ICONS[k] ?? null;
}

// How strongly the rarity glow reads. Sprites are pre-colored, so rarity is
// expressed through the frame: a colored border, a tinted background and a glow
// that intensifies with rarity.
const RARITY_GLOW: Record<Rarity, number> = {
  common: 0,
  uncommon: 4,
  rare: 7,
  epic: 10,
  legendary: 14,
};

export function rarityFrameStyle(rarity: Rarity): React.CSSProperties {
  const c = RARITY_COLOR[rarity];
  const glow = RARITY_GLOW[rarity];
  return {
    background: `radial-gradient(circle at 50% 40%, ${c}33, ${c}14 70%, ${c}0a)`,
    border: `1px solid ${c}${rarity === "common" ? "55" : "aa"}`,
    boxShadow: glow > 0 ? `0 0 ${glow}px ${c}80, inset 0 0 ${Math.round(glow / 2)}px ${c}55` : undefined,
  };
}

// A pixel-art item sprite framed by its rarity. Used in inventory cells, the
// hotbar and the equipment paper-doll so rarity reads consistently everywhere.
export function ItemGlyph({ def, size = 22 }: { def: ItemDef; size?: number }) {
  return (
    <div
      className="flex h-full w-full items-center justify-center rounded"
      style={rarityFrameStyle(def.rarity)}
    >
      <ItemIcon icon={def.icon} size={size} />
    </div>
  );
}

export function StatLine({ stats }: { stats: Record<string, number> }) {
  const entries = Object.entries(stats);
  if (entries.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
      {entries.map(([k, v]) => (
        <span key={k} className="text-[11px] text-muted-foreground">
          <span className="capitalize">{k}</span>{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {v > 0 ? `+${v}` : v}
          </span>
        </span>
      ))}
    </div>
  );
}

export function rarityColor(def: ItemDef): string {
  return RARITY_COLOR[def.rarity];
}
