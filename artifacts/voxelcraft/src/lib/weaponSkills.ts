/**
 * Weapon skill runtime for Play — slots 1–5 + F class + R ultimate.
 *
 * Best practices:
 * 1. Skills are pure descriptors (id, cost, cd, anim, vfx role)
 * 2. Engine only executes; UI only displays
 * 3. Explorer default kit always filled (guests never empty bar)
 * 4. Style packs map sword/bow/magic/gun → clip lists (aliases in animRetarget)
 * 5. Clips must be position-stripped for grounded kits (modelLibrary + animGrounding)
 * 6. grudge6 / Mixamo / TVS resolve the same logical clip names
 */

export type WeaponStyle = "sword" | "bow" | "magic" | "gun" | "unarmed";

export type SkillKind =
  | "standard"
  | "combo"
  | "move"
  | "unique"
  | "class"
  | "ultimate";

export interface WeaponSkillDef {
  id: string;
  name: string;
  kind: SkillKind;
  /** Hotbar 1–5 or class/ult */
  slot: 1 | 2 | 3 | 4 | 5 | "class" | "ultimate";
  stamina: number;
  mana: number;
  cooldown: number;
  /** Damage multiplier vs weaponDamage() */
  dmgMul: number;
  /** Extra reach meters */
  reachBonus: number;
  /** Motion dash / lunge strength 0..1 */
  lunge: number;
  /** Preferred one-shot clips */
  clips: string[];
  emoji: string;
  blurb: string;
}

const SWORD_KIT: WeaponSkillDef[] = [
  {
    id: "std_slash",
    name: "Slash",
    kind: "standard",
    slot: 1,
    stamina: 8,
    mana: 0,
    cooldown: 0.35,
    dmgMul: 1,
    reachBonus: 0,
    lunge: 0.35,
    clips: ["SwordAttack", "Punch"],
    emoji: "⚔️",
    blurb: "Standard melee",
  },
  {
    id: "combo_cleave",
    name: "Cleave",
    kind: "combo",
    slot: 2,
    stamina: 14,
    mana: 0,
    cooldown: 2.2,
    dmgMul: 1.35,
    reachBonus: 0.4,
    // Mild lunge — heavy 2H already has forward body motion in the clip
    lunge: 0.35,
    clips: ["GreatSword", "SwordAttack", "HeavyAttack"],
    emoji: "🗡️",
    blurb: "Wide control slash",
  },
  {
    id: "move_lunge",
    name: "Lunge",
    kind: "move",
    slot: 3,
    stamina: 16,
    mana: 0,
    cooldown: 3.5,
    dmgMul: 1.15,
    reachBonus: 0.8,
    lunge: 1,
    clips: ["SwordRun", "SwordAttack", "Dodge"],
    emoji: "💨",
    blurb: "Gap-close lunge",
  },
  {
    id: "unique_guard_break",
    name: "Guard Break",
    kind: "unique",
    slot: 4,
    stamina: 18,
    mana: 0,
    cooldown: 6,
    dmgMul: 1.5,
    reachBonus: 0.2,
    lunge: 0.25,
    clips: ["GreatSword", "Kick", "Headbutt"],
    emoji: "💥",
    blurb: "Heavy stagger hit",
  },
  {
    id: "unique_whirl",
    name: "Whirl",
    kind: "unique",
    slot: 5,
    stamina: 20,
    mana: 0,
    cooldown: 8,
    dmgMul: 1.25,
    reachBonus: 0.6,
    lunge: 0.15,
    clips: ["SwordAttack", "GreatSword", "MeleeAttack"],
    emoji: "🌀",
    blurb: "Spin strike",
  },
  {
    id: "class_bulwark",
    name: "Bulwark",
    kind: "class",
    slot: "class",
    stamina: 12,
    mana: 0,
    cooldown: 10,
    dmgMul: 0.4,
    reachBonus: 0,
    lunge: 0,
    clips: ["SwordBlock", "Idle"],
    emoji: "🛡️",
    blurb: "Class guard pulse",
  },
  {
    id: "ult_execute",
    name: "Execute",
    kind: "ultimate",
    slot: "ultimate",
    stamina: 25,
    mana: 0,
    cooldown: 18,
    dmgMul: 2.2,
    reachBonus: 0.5,
    lunge: 0.9,
    clips: ["GreatSword", "SwordAttack"],
    emoji: "☠️",
    blurb: "Ultimate finishing blow",
  },
];

const BOW_KIT: WeaponSkillDef[] = [
  {
    id: "std_shot",
    name: "Shot",
    kind: "standard",
    slot: 1,
    stamina: 4,
    mana: 0,
    cooldown: 0.4,
    dmgMul: 1,
    reachBonus: 0,
    lunge: 0,
    clips: ["BowDraw", "RifleRun"],
    emoji: "🏹",
    blurb: "Standard shot",
  },
  {
    id: "combo_multishot",
    name: "Multishot",
    kind: "combo",
    slot: 2,
    stamina: 12,
    mana: 0,
    cooldown: 3,
    dmgMul: 0.7,
    reachBonus: 0,
    lunge: 0,
    clips: ["BowDraw", "BowAim"],
    emoji: "🎯",
    blurb: "Spread control",
  },
  {
    id: "move_retreat",
    name: "Backstep",
    kind: "move",
    slot: 3,
    stamina: 14,
    mana: 0,
    cooldown: 4,
    dmgMul: 0.5,
    reachBonus: 0,
    lunge: -0.8,
    clips: ["Dodge", "RifleRun"],
    emoji: "↩",
    blurb: "Kite back",
  },
  {
    id: "unique_pierce",
    name: "Pierce",
    kind: "unique",
    slot: 4,
    stamina: 16,
    mana: 0,
    cooldown: 7,
    dmgMul: 1.6,
    reachBonus: 0,
    lunge: 0,
    clips: ["BowDraw"],
    emoji: "📍",
    blurb: "Armor pierce",
  },
  {
    id: "unique_rain",
    name: "Rain",
    kind: "unique",
    slot: 5,
    stamina: 22,
    mana: 0,
    cooldown: 12,
    dmgMul: 1.1,
    reachBonus: 0,
    lunge: 0,
    clips: ["BowDraw", "MagicArea"],
    emoji: "🌧️",
    blurb: "Area rain",
  },
  {
    id: "class_focus",
    name: "Focus",
    kind: "class",
    slot: "class",
    stamina: 8,
    mana: 0,
    cooldown: 9,
    dmgMul: 1.3,
    reachBonus: 0,
    lunge: 0,
    clips: ["BowAim"],
    emoji: "👁️",
    blurb: "Class aim boost",
  },
  {
    id: "ult_snipe",
    name: "Snipe",
    kind: "ultimate",
    slot: "ultimate",
    stamina: 20,
    mana: 0,
    cooldown: 16,
    dmgMul: 2.4,
    reachBonus: 0,
    lunge: 0,
    clips: ["BowDraw", "RifleRun"],
    emoji: "💥",
    blurb: "Ultimate snipe",
  },
];

const MAGIC_KIT: WeaponSkillDef[] = [
  {
    id: "std_bolt",
    name: "Bolt",
    kind: "standard",
    slot: 1,
    stamina: 0,
    mana: 12,
    cooldown: 0.45,
    dmgMul: 1,
    reachBonus: 0,
    lunge: 0,
    clips: ["MagicCast"],
    emoji: "✨",
    blurb: "Mana bolt",
  },
  {
    id: "combo_frost",
    name: "Frost",
    kind: "combo",
    slot: 2,
    stamina: 0,
    mana: 22,
    cooldown: 4,
    dmgMul: 0.9,
    reachBonus: 0,
    lunge: 0,
    clips: ["MagicCast", "MagicArea"],
    emoji: "❄️",
    blurb: "Slow CC",
  },
  {
    id: "move_blink",
    name: "Blink",
    kind: "move",
    slot: 3,
    stamina: 10,
    mana: 18,
    cooldown: 5,
    dmgMul: 0.3,
    reachBonus: 0,
    lunge: 1,
    clips: ["Dodge", "MagicCast"],
    emoji: "⚡",
    blurb: "Short teleport",
  },
  {
    id: "unique_barrier",
    name: "Barrier",
    kind: "unique",
    slot: 4,
    stamina: 0,
    mana: 28,
    cooldown: 10,
    dmgMul: 0,
    reachBonus: 0,
    lunge: 0,
    clips: ["MagicCast"],
    emoji: "🔮",
    blurb: "Shield absorb",
  },
  {
    id: "unique_nova",
    name: "Nova",
    kind: "unique",
    slot: 5,
    stamina: 0,
    mana: 36,
    cooldown: 12,
    dmgMul: 1.4,
    reachBonus: 1.2,
    lunge: 0,
    clips: ["MagicArea"],
    emoji: "🌟",
    blurb: "Point-blank nova",
  },
  {
    id: "class_mend",
    name: "Mend",
    kind: "class",
    slot: "class",
    stamina: 0,
    mana: 20,
    cooldown: 8,
    dmgMul: 0,
    reachBonus: 0,
    lunge: 0,
    clips: ["MagicCast"],
    emoji: "💚",
    blurb: "Class heal",
  },
  {
    id: "ult_meteor",
    name: "Meteor",
    kind: "ultimate",
    slot: "ultimate",
    stamina: 0,
    mana: 50,
    cooldown: 20,
    dmgMul: 2.5,
    reachBonus: 0,
    lunge: 0,
    clips: ["MagicArea", "MagicCast"],
    emoji: "☄️",
    blurb: "Ultimate blast",
  },
];

const UNARMED_KIT: WeaponSkillDef[] = SWORD_KIT.map((s) => ({
  ...s,
  clips: s.clips.map((c) =>
    c.includes("Sword") || c.includes("Great") ? "Punch" : c,
  ),
  emoji: s.slot === 1 ? "👊" : s.emoji,
}));

const GUN_KIT: WeaponSkillDef[] = BOW_KIT.map((s) => ({
  ...s,
  clips: s.clips.map((c) =>
    c.startsWith("Bow") ? c.replace("Bow", "Rifle") : c,
  ),
  emoji: s.slot === 1 ? "🔫" : s.emoji,
  name: s.slot === 1 ? "Fire" : s.name,
}));

export function skillKitForStyle(style: WeaponStyle): WeaponSkillDef[] {
  switch (style) {
    case "bow":
      return BOW_KIT;
    case "magic":
      return MAGIC_KIT;
    case "gun":
      return GUN_KIT;
    case "unarmed":
      return UNARMED_KIT;
    default:
      return SWORD_KIT;
  }
}

export function skillBySlot(
  style: WeaponStyle,
  slot: WeaponSkillDef["slot"],
): WeaponSkillDef | null {
  return skillKitForStyle(style).find((s) => s.slot === slot) ?? null;
}

/** Hotbar number 1–5 → skill */
export function skillForHotbar(
  style: WeaponStyle,
  hotbarIndex0: number,
): WeaponSkillDef | null {
  if (hotbarIndex0 < 0 || hotbarIndex0 > 4) return null;
  return skillBySlot(style, (hotbarIndex0 + 1) as 1 | 2 | 3 | 4 | 5);
}
