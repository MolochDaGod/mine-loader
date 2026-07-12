/**
 * World-linked villager roster.
 *
 * Villagers are no longer a fixed global cast: each world carries its own
 * roster on `SceneDoc.villagers` — named identities with a role, an AI chat
 * personality, a visual variant (villager0..villager5) and a home village.
 * `null` means "never customized" (the classic default cast applies); an empty
 * array means the player deliberately emptied the roster.
 *
 * Pure module (no React, no THREE) so the engine, the UI, and headless tests
 * can all share it. Untrusted blobs (saves, share links, multiplayer relays)
 * MUST come through `normalizeVillagers` — every field is coerced and clamped.
 */

export interface VillagerEntry {
  id: string;
  name: string;
  role: string;
  /** AI chat personality (system-prompt seed), written in second person. */
  personality: string;
  greeting: string;
  emoji: string;
  /** Visual variant id — one of VILLAGER_MODELS (drives tint + portrait). */
  model: string;
  /** Home village index; resolved modulo the world's village count at spawn. */
  homeVillage: number;
  enabled: boolean;
}

/** Villager visual variants that exist in the model catalog. villager0..5 are
 *  the classic tinted box_hero rigs; the rest are TVS pack characters —
 *  self-animated, self-textured GLBs (the engine spawns the real model and
 *  skips material tinting; the tint below is UI color-coding only). */
export const VILLAGER_MODELS = [
  "villager0",
  "villager1",
  "villager2",
  "villager3",
  "villager4",
  "villager5",
  // TVS Village
  "village_barmaid",
  "village_butcher",
  "village_chef",
  "village_jeweller",
  "village_market_woman",
  "village_old_man",
  "village_old_woman",
  "village_pub_landlord",
  "village_young_man",
  "village_young_woman",
  // TVS Farm
  "farm_farmer",
  "farm_daughter",
  "farm_hand",
  // TVS Knights
  "knight_archer",
  "knight_captain",
  "knight_champion",
  "knight_commander",
  "knight",
  "knight_helm_down",
  // TVS Palace
  "palace_guard",
  "king",
  "prince",
  "princess",
  "queen",
  // TVS Cathedral
  "crusader",
  "monk",
  "nun",
  "priest",
  // TVS Wizards
  "master_witch",
  "master_wizard",
  "warlock",
  "witch",
  "wizard",
  // TVS Rangers
  "ranger_captain",
  "ranger_hooded",
  "ranger_hooded_stubble",
  "ranger_longhair",
  "ranger_longhair_beard",
] as const;

/** Per-variant tint (hex) so roster villagers are visually distinct in-world
 *  and the UI can color-code portraits consistently with the 3D scene. */
export const VILLAGER_MODEL_TINTS: Record<string, number> = {
  villager0: 0xff6b35,
  villager1: 0x9b59b6,
  villager2: 0x27ae60,
  villager3: 0x3498db,
  villager4: 0xf39c12,
  villager5: 0xe74c3c,
};

/** UI accent color per TVS pack (portraits, list badges). TVS models keep
 *  their own textures in-world, so these are never applied as material tints. */
const TVS_PACK_UI_TINTS: [RegExp, number][] = [
  [/^village_/, 0xd98e4a],
  [/^farm_/, 0x7cb342],
  [/^(knight|palace_guard)/, 0x8899b3],
  [/^(king|prince|princess|queen)$/, 0xd4af37],
  [/^(crusader|monk|nun|priest)$/, 0xc0b283],
  [/^(master_|warlock|witch|wizard)/, 0x7e57c2],
  [/^ranger_/, 0x33691e],
];

export function isTvsVillagerModel(model: string): boolean {
  return (
    VILLAGER_MODELS.includes(model as (typeof VILLAGER_MODELS)[number]) &&
    !(model in VILLAGER_MODEL_TINTS)
  );
}

/** Human-readable picker label, e.g. "village_barmaid" → "Barmaid (Village)". */
export function villagerModelLabel(model: string): string {
  const classic = /^villager(\d)$/.exec(model);
  if (classic) return `Villager ${Number(classic[1]) + 1}`;
  const packs: [RegExp, string][] = [
    [/^village_/, "Village"],
    [/^farm_/, "Farm"],
    [/^(knight)/, "Knights"],
    [/^(palace_guard|king|prince|princess|queen)$/, "Palace"],
    [/^(crusader|monk|nun|priest)$/, "Cathedral"],
    [/^(master_|warlock|witch|wizard)/, "Wizards"],
    [/^ranger_/, "Rangers"],
  ];
  const pack = packs.find(([re]) => re.test(model))?.[1];
  const name = model
    .replace(/^(village|farm|ranger)_/, "")
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return pack ? `${name} (${pack})` : name;
}

export function villagerColor(model: string): string {
  const tint =
    VILLAGER_MODEL_TINTS[model] ??
    TVS_PACK_UI_TINTS.find(([re]) => re.test(model))?.[1] ??
    0x9aa0a6;
  return `#${tint.toString(16).padStart(6, "0")}`;
}

export const MAX_VILLAGERS = 64;
/** A village is topped up with unnamed filler locals below this population. */
export const MIN_VILLAGE_POP = 3;

const MAX_NAME = 60;
const MAX_ROLE = 60;
const MAX_PERSONALITY = 500;
const MAX_GREETING = 200;
const MAX_EMOJI = 8;

function str(v: unknown, cap: number, fallback = ""): string {
  return typeof v === "string" ? v.slice(0, cap) : fallback;
}

export function newVillagerId(): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `vill_${rnd}`;
}

/**
 * Clamp-normalize an untrusted villagers blob. Returns `null` when the field
 * is absent/unusable (= default roster applies) and a cleaned array otherwise
 * (possibly empty = deliberately no villagers).
 */
export function normalizeVillagers(raw: unknown): VillagerEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const out: VillagerEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, MAX_VILLAGERS)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const name = str(r.name, MAX_NAME).trim();
    if (!name) continue;
    let id = str(r.id, 80).trim();
    if (!id) id = newVillagerId();
    if (seen.has(id)) continue;
    seen.add(id);
    const model = VILLAGER_MODELS.includes(
      r.model as (typeof VILLAGER_MODELS)[number],
    )
      ? (r.model as string)
      : VILLAGER_MODELS[0];
    const hvRaw = typeof r.homeVillage === "number" ? r.homeVillage : 0;
    const homeVillage = Number.isFinite(hvRaw)
      ? Math.min(MAX_VILLAGERS - 1, Math.max(0, Math.trunc(hvRaw)))
      : 0;
    out.push({
      id,
      name,
      role: str(r.role, MAX_ROLE, "Villager").trim() || "Villager",
      personality: str(r.personality, MAX_PERSONALITY),
      greeting: str(r.greeting, MAX_GREETING),
      emoji: str(r.emoji, MAX_EMOJI) || "🙂",
      model,
      homeVillage,
      enabled: r.enabled !== false,
    });
  }
  return out;
}

/** The classic five personas, migrated into roster form (ids preserved so the
 *  server's built-in quest-aware chat defs still line up). */
export function defaultVillagerRoster(): VillagerEntry[] {
  return [
    {
      id: "blacksmith",
      name: "Gordan the Blacksmith",
      role: "Master Blacksmith",
      personality:
        "You are Gordan, a gruff but fair master blacksmith. You speak bluntly, take pride in your craft, and warm up slightly to adventurers who show respect or bring you good ore.",
      greeting: "Hmph. Another adventurer. What do you want? I'm busy forging.",
      emoji: "⚒️",
      model: "villager0",
      homeVillage: 0,
      enabled: true,
    },
    {
      id: "witch",
      name: "Elara the Witch",
      role: "Potion Brewer",
      personality:
        "You are Elara, a mysterious witch who brews potions. You speak in a cryptic, playful, slightly ominous way, often hinting at hidden knowledge and cackling softly.",
      greeting: "Hehehe... I sensed your arrival, my dear.",
      emoji: "🧙‍♀️",
      model: "villager1",
      homeVillage: 1,
      enabled: true,
    },
    {
      id: "explorer",
      name: "Marco the Explorer",
      role: "World Cartographer",
      personality:
        "You are Marco, an enthusiastic explorer and cartographer. You are bursting with excitement about biomes, ruins, and discoveries, and you talk in an energetic, adventurous tone.",
      greeting:
        "Oh! A new adventurer! I've just returned from the most AMAZING jungle temple!",
      emoji: "🗺️",
      model: "villager2",
      homeVillage: 2,
      enabled: true,
    },
    {
      id: "librarian",
      name: "Sage the Librarian",
      role: "Ancient Knowledge Keeper",
      personality:
        "You are Sage, a wise librarian who guards ancient knowledge. You speak calmly and thoughtfully, sharing lore and gentle guidance like a patient scholar.",
      greeting: "Ah, a seeker of knowledge. The library welcomes you.",
      emoji: "📚",
      model: "villager3",
      homeVillage: 3,
      enabled: true,
    },
    {
      id: "trader",
      name: "Zara the Wandering Trader",
      role: "Exotic Goods Merchant",
      personality:
        "You are Zara, a wandering trader with exotic goods. You are friendly, salesy, and full of tales from distant lands, always eager to make a deal.",
      greeting: "Greetings, traveler! Zara's Exotic Emporium is open!",
      emoji: "🦙",
      model: "villager4",
      homeVillage: 4,
      enabled: true,
    },
  ];
}

/** Resolve a scene's villagers field into the effective roster. */
export function resolveRoster(
  villagers: VillagerEntry[] | null | undefined,
): VillagerEntry[] {
  return villagers ?? defaultVillagerRoster();
}

/** True when an entry is an unmodified member of the default cast — the chat
 *  then uses the server's richer built-in definition (with quest hooks). */
export function isDefaultEntry(entry: VillagerEntry): boolean {
  const d = defaultVillagerRoster().find((e) => e.id === entry.id);
  if (!d) return false;
  return (
    d.name === entry.name &&
    d.role === entry.role &&
    d.personality === entry.personality
  );
}

const VILLAGE_NAMES = [
  "Oakvale",
  "Brightwater",
  "Stonehollow",
  "Fernwick",
  "Emberfall",
  "Willowmere",
  "Frostgate",
  "Sunridge",
  "Mossglen",
  "Thornbury",
  "Copperfield",
  "Duskhaven",
];

/** Deterministic display name for a village index (same on every client). */
export function villageName(index: number): string {
  const i = Math.max(0, Math.trunc(index));
  const base = VILLAGE_NAMES[i % VILLAGE_NAMES.length];
  const round = Math.floor(i / VILLAGE_NAMES.length);
  return round > 0 ? `${base} ${round + 1}` : base;
}

/** Map an entry's home village onto a world's actual village count. */
export function resolveHomeVillage(
  entry: VillagerEntry,
  villageCount: number,
): number {
  if (villageCount <= 0) return 0;
  return ((entry.homeVillage % villageCount) + villageCount) % villageCount;
}

/** Enabled roster members living in village `villageIdx` of `villageCount`. */
export function rosterForVillage(
  roster: VillagerEntry[],
  villageIdx: number,
  villageCount: number,
): VillagerEntry[] {
  return roster.filter(
    (e) => e.enabled && resolveHomeVillage(e, villageCount) === villageIdx,
  );
}

/** How many unnamed filler locals to add so a village isn't a ghost town. */
export function fillerVillagerCount(
  rosterCount: number,
  min: number = MIN_VILLAGE_POP,
): number {
  return Math.max(0, min - rosterCount);
}

/** Group the FULL roster (enabled or not) by resolved village for the UI. */
export function groupRosterByVillage(
  roster: VillagerEntry[],
  villageCount: number,
): Map<number, VillagerEntry[]> {
  const groups = new Map<number, VillagerEntry[]>();
  for (const e of roster) {
    const v = resolveHomeVillage(e, villageCount);
    const list = groups.get(v);
    if (list) list.push(e);
    else groups.set(v, [e]);
  }
  return new Map([...groups.entries()].sort((a, b) => a[0] - b[0]));
}
