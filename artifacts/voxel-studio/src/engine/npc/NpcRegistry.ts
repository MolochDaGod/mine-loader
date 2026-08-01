import { hexToInt } from "../palette";
import type { FactionId } from "../director/Factions";
import type { AttackProfile } from "../combat/AttackProfile";

// ---------------------------------------------------------------------------
// NPC registry — data-driven talkable characters.
// ---------------------------------------------------------------------------
// Like blocks/generators/creatures, NPCs are described by data, not by editing
// the engine. An NpcDef carries everything the NpcSystem needs to render and
// simulate the body plus the persona the AI conversation endpoint role-plays
// from (name, role, personality, world-knowledge, greeting). New characters are
// added by registering another def. Keep ids stable.
//
// This is the open-ended "talk to a living NPC" layer; scripted quest/dialogue
// trees (RPG mode) are separate. NPCs may, at most, surface a single bounded
// "intent" flag (see NPC_INTENTS) as a safe hand-off to that future system —
// they never execute world changes themselves.
// ---------------------------------------------------------------------------

/** The closed vocabulary of safe structured intents an NPC reply may carry.
 *  "none" means the reply was pure conversation. The others are hand-off flags
 *  only — nothing in this task acts on them beyond showing a small badge. */
export const NPC_INTENTS = [
  "none",
  "give_quest",
  "trade_hint",
  "share_lore",
  "farewell",
] as const;

export type NpcIntent = (typeof NPC_INTENTS)[number];

export function isNpcIntent(v: unknown): v is NpcIntent {
  return typeof v === "string" && (NPC_INTENTS as readonly string[]).includes(v);
}

export interface NpcDef {
  id: string;
  /** Display name shown on the world name-tag and in the chat header. */
  name: string;
  /** Short role/title, e.g. "Village Elder". */
  role: string;
  /** A couple of sentences of personality + speaking style for the AI. */
  personality: string;
  /** Lore / world-context snippet the NPC knows and may reference. */
  knowledge: string;
  /** The opening line shown when a conversation begins (no AI call needed). */
  greeting: string;
  /** Body color (packed RGB int). Used to tint the fallback capsule. */
  color: number;
  /** Robe / accent color (packed RGB int). Used to tint the fallback head. */
  accent: number;
  /** Optional GLB character model URL. When set (and an AnimationSystem is
   *  available) the NPC renders as this animated humanoid instead of the plain
   *  capsule fallback. */
  model?: string;
  /**
   * Extra yaw (radians) so the model's forward axis aligns with its +Z heading.
   * The engine orients an NPC with `rotation.y = atan2(vel.x, vel.z)` (local +Z
   * leads), so a rig that already faces +Z needs 0. The Cube World *character*
   * humanoids used by the townsfolk face +Z, so they omit this and take the
   * NpcSystem default of 0 — unlike the Cube World *creature* rigs, which face
   * -Z and need Math.PI. Set this only for a model that faces another way.
   */
  yawOffset?: number;
  /** Which structured intents this NPC is allowed to emit. */
  allowedIntents: NpcIntent[];
  /** Allegiance for the orchestrator. Defaults to the village faction; recruited
   *  allies/companions (T004) flip to PLAYER, hostile NPCs to MONSTER. Data-only
   *  for now — NPCs become director combatants in a later phase. */
  faction?: FactionId;
  /** When true the NPC engages raiders (closes in + strikes) instead of fleeing.
   *  A default melee profile is used unless `attack` is supplied. */
  guard?: boolean;
  /** How this NPC strikes when it fights (guards/allies). Omit for pure
   *  non-combatant townsfolk, who flee any raid. */
  attack?: AttackProfile;
}

/** The serializable persona slice sent to the conversation endpoint + UI. */
export interface NpcPersona {
  id: string;
  name: string;
  role: string;
  personality: string;
  knowledge: string;
  greeting: string;
  allowedIntents: NpcIntent[];
}

export function personaOf(def: NpcDef): NpcPersona {
  return {
    id: def.id,
    name: def.name,
    role: def.role,
    personality: def.personality,
    knowledge: def.knowledge,
    greeting: def.greeting,
    allowedIntents: def.allowedIntents,
  };
}

const DEFS: NpcDef[] = [
  {
    id: "guide",
    name: "Aria",
    role: "Wayfinder",
    personality:
      "Warm, upbeat and endlessly curious. Speaks plainly and encouragingly, loves helping newcomers find their footing and never talks down to anyone.",
    knowledge:
      "VoxelForge is a world built from 1x1x1 cubes that anyone can shape. Creatures roam the land: peaceful critters and birds, and dangerous stalkers and swarms. Aria guides visitors and points them toward interesting places.",
    greeting:
      "Oh, a new face! Welcome to VoxelForge, traveler. Ask me anything about this world.",
    color: hexToInt("#4fa3e0"),
    accent: hexToInt("#eaf4ff"),
    model: "assets/character/cube-world/Character_Female_1.gltf",
    allowedIntents: ["none", "share_lore", "farewell"],
  },
  {
    id: "merchant",
    name: "Bram",
    role: "Wandering Merchant",
    personality:
      "Shrewd, jovial and a little theatrical. Always angling toward a deal, drops hints about rare goods, but is friendly and never pushy.",
    knowledge:
      "Bram travels between settlements trading tools, ores and curiosities. He hears rumors of valuable veins and hidden caches across the voxel lands.",
    greeting:
      "Step right up, friend! Bram's the name, fine wares my game. What catches your eye today?",
    color: hexToInt("#c98a3c"),
    accent: hexToInt("#ffe2a8"),
    model: "assets/character/cube-world/Character_Male_1.gltf",
    allowedIntents: ["none", "trade_hint", "share_lore", "farewell"],
  },
  // --- Frontier market stall vendors (south lane; see StarterRealm) --------
  {
    id: "trapper",
    name: "Maeve",
    role: "Frontier Trapper",
    personality:
      "Weathered, plain-spoken and quietly proud of her craft. Talks in short practical sentences, sizes people up fast, and warms quickly to anyone who respects the wilds.",
    knowledge:
      "Maeve runs the game stall on the market row's south end. She tracks the deer herds and wolf packs beyond the walls, trades venison and cured leather, and knows which hollows the feral beasts haunt after dark.",
    greeting:
      "Fresh venison, good leather — took 'em myself. Looking to buy, or just warming your hands?",
    color: hexToInt("#7a6248"),
    accent: hexToInt("#d9c4a3"),
    model: "assets/character/cube-world/Character_Female_2.gltf",
    allowedIntents: ["none", "trade_hint", "share_lore", "farewell"],
  },
  {
    id: "apiarist",
    name: "Tobin",
    role: "Apiarist",
    personality:
      "Gentle, unhurried and faintly dreamy. Hums to himself, speaks fondly of his bees as if they were family, and never raises his voice.",
    knowledge:
      "Tobin keeps hives in the meadows east of town and sells wild honey and field medical kits at his market stall. He reads the weather by how the bees fly and hears meadow gossip no one else notices.",
    greeting:
      "Mind the bees, friend — they like you already. Honey's fresh from the comb. Care for a jar?",
    color: hexToInt("#c9a13c"),
    accent: hexToInt("#fff0c2"),
    model: "assets/character/cube-world/Character_Male_2.gltf",
    allowedIntents: ["none", "trade_hint", "share_lore", "farewell"],
  },
  {
    id: "elder",
    name: "Mira",
    role: "Village Elder",
    personality:
      "Calm, wise and measured. Speaks in thoughtful, slightly formal sentences and often frames answers as gentle guidance or old lore.",
    knowledge:
      "Mira has watched VoxelForge for generations. She remembers the old builders, the rise of the stalkers, and the quiet places where the land still hums with possibility.",
    greeting:
      "Be welcome, child of the forge. Sit a moment — what wisdom do you seek?",
    color: hexToInt("#8a6fc4"),
    accent: hexToInt("#efe6ff"),
    model: "assets/character/cube-world/Character_Female_2.gltf",
    allowedIntents: ["none", "give_quest", "share_lore", "farewell"],
  },
  {
    id: "guard",
    name: "Doran",
    role: "Watch Captain",
    personality:
      "Gruff, dutiful and direct. Short sentences, dry humor, fiercely protective of travelers and quick to warn of danger.",
    knowledge:
      "Doran commands the watch against the stalkers and swarms that prowl the wilds. He knows the safe paths, the dangerous hours, and where defenses are thin.",
    greeting:
      "Hold there. Doran, Watch Captain. State your business — and keep your wits about you out here.",
    color: hexToInt("#5f8f6a"),
    accent: hexToInt("#d8efdd"),
    model: "assets/character/cube-world/Character_Male_2.gltf",
    allowedIntents: ["none", "give_quest", "farewell"],
    // The Watch Captain defends the village: he engages raiders with a sturdy
    // melee strike instead of fleeing like the other townsfolk.
    guard: true,
    attack: { kind: "melee", range: 2.0, damage: 28, cooldown: 0.9 },
  },
  // --- New-town roles (inn, training yard, rail line, potion shop) ---------
  {
    id: "innkeeper",
    name: "Odette",
    role: "Innkeeper",
    personality:
      "Motherly, bustling and sharp-eared. Talks fast, feeds everyone, and knows every rumor that passes through the inn's common room.",
    knowledge:
      "Odette runs the village inn on the plaza's west lane. Travelers, rail workers and merchants all trade gossip over her stew: she hears about raids brewing in the wilds, strange lights near the mountains, and which shops need a hand.",
    greeting:
      "Come in, come in — you look half-starved! Sit by the fire and tell Odette what you need.",
    color: hexToInt("#b0554f"),
    accent: hexToInt("#ffd9c9"),
    model: "assets/character/cube-world/Character_Female_1.gltf",
    allowedIntents: ["none", "give_quest", "share_lore", "farewell"],
  },
  {
    id: "trainer",
    name: "Kessa",
    role: "Combat Trainer",
    personality:
      "Blunt, energetic drill-master with a proud streak. Barks short encouragements, respects effort over talent, and loves a good spar.",
    knowledge:
      "Kessa runs the training yard south of the plaza — dummies, archery butts and a sparring ring. She teaches newcomers to switch between combat and harvest stance (Q), to aim true, and to read a stalker's lunge. She'll fight to defend the town.",
    greeting:
      "Shoulders back, recruit! The yard's open — want to learn how to fight, or just here to gawk?",
    color: hexToInt("#c4483e"),
    accent: hexToInt("#ffe0b8"),
    model: "assets/character/cube-world/Character_Female_2.gltf",
    allowedIntents: ["none", "give_quest", "share_lore", "farewell"],
    guard: true,
    attack: { kind: "melee", range: 2.0, damage: 32, cooldown: 0.8 },
  },
  {
    id: "stationmaster",
    name: "Piet",
    role: "Stationmaster",
    personality:
      "Punctual, fussy and secretly sentimental about his locomotive. Checks a pocket watch constantly and speaks in timetable-precise sentences.",
    knowledge:
      "Piet keeps the town rail loop running: four stops — Town Central, Smithy Gate, Harbor Halt and Westwood Halt — served by one steam locomotive that circles the town. Stand on a platform and press E when it stops to ride; press E again to hop off.",
    greeting:
      "Right on schedule! Welcome to Town Central. The loop serves four stops — care to ride?",
    color: hexToInt("#3f5f8f"),
    accent: hexToInt("#d6e4ff"),
    model: "assets/character/cube-world/Character_Male_2.gltf",
    allowedIntents: ["none", "share_lore", "farewell"],
  },
  {
    id: "apothecary",
    name: "Silas",
    role: "Apothecary",
    personality:
      "Soft-spoken, precise and faintly mysterious. Speaks in careful measured phrases, fascinated by ingredients and what the land yields.",
    knowledge:
      "Silas brews remedies in the potion shop on the west road, its counter crowded with beakers and flasks. He pays well for harvested materials — wood, stone, herbs — and knows which blocks yield what when mined in harvest stance.",
    greeting:
      "Ah... a forager, perhaps? Mind the glassware. What have the hills yielded for you today?",
    color: hexToInt("#4e7d5b"),
    accent: hexToInt("#d9f0dd"),
    model: "assets/character/cube-world/Character_Male_1.gltf",
    allowedIntents: ["none", "trade_hint", "share_lore", "farewell"],
  },
  {
    id: "smith",
    name: "Garrick",
    role: "Blacksmith",
    personality:
      "Gruff, few-worded and proud of his craft. Softens only when someone shows genuine respect for good steel.",
    knowledge:
      "Garrick works the smithy east of the plaza — the forge and anvil inside the workshop, the heavy machinery and the armory racks in the forecourt behind it. He sells arms and armor, buys iron and ore, and can name every weapon on his display racks.",
    greeting:
      "Hmph. Mind the forge — it's hot. If you're here for steel, you've come to the right anvil.",
    color: hexToInt("#8a5a33"),
    accent: hexToInt("#ffd9a8"),
    model: "assets/character/cube-world/Character_Male_1.gltf",
    allowedIntents: ["none", "trade_hint", "share_lore", "farewell"],
  },
  {
    id: "wizard",
    name: "Alaric",
    role: "Court Wizard",
    personality:
      "Curious, theatrical and a little absent-minded. Speaks in vivid arcane metaphors, delights in riddles, and treats every visitor as a potential apprentice.",
    knowledge:
      "Alaric keeps council in the Castle Ward north of the railway — the keep, the gatehouse, the cathedral graveyard and the wizards' stone circle are his domain. He studies the old tower on the north-west hills, the sword in the stone beside it, and the ley-currents that hum beneath Hearthmere.",
    greeting:
      "Ah! A visitor with promising aura. Mind the sigils on the flagstones — now, what mystery brings you to the ward?",
    color: hexToInt("#4f5fc4"),
    accent: hexToInt("#dfe4ff"),
    // TVS master-wizard rig faces +Z (right-side bones on -X), so it takes
    // the NpcSystem yawOffset default of 0 like the Cube World townsfolk.
    model: "assets/character/tvs/wizards/master_wizard.glb",
    allowedIntents: ["none", "give_quest", "share_lore", "farewell"],
  },
];

export class NpcRegistry {
  private map = new Map<string, NpcDef>();

  register(def: NpcDef): void {
    this.map.set(def.id.toLowerCase(), def);
  }

  get(id: string): NpcDef | undefined {
    return this.map.get(id.toLowerCase());
  }

  has(id: string): boolean {
    return this.map.has(id.toLowerCase());
  }

  list(): NpcDef[] {
    return [...this.map.values()];
  }
}

/** Registry pre-populated with the built-in NPC personas. */
export function createDefaultNpcs(): NpcRegistry {
  const reg = new NpcRegistry();
  for (const d of DEFS) reg.register(d);
  return reg;
}
