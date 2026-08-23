/**
 * Neutral Taberna inn occupancy — 4 vendors + travel master.
 * Races are elf / orc / human only (grudge6 kits). Nav stands are offsets
 * from the inn origin (door −Z). Same roster for voxel seeds and Warlords.
 *
 * Chat personas feed NPC_DEFS / /npc/chat — not a second dialogue engine.
 */

export type InnStaffRace = "human" | "elf" | "orc";

export type InnStaffRole =
  | "innkeeper"
  | "apothecary"
  | "smith"
  | "trader"
  | "stationmaster";

export interface InnStaffSlot {
  race: InnStaffRace;
  role: InnStaffRole;
  /** Chat / talk id — unique vs classic villager ids (trader ≠ Zara). */
  npcId: string;
  name: string;
  /** Metres from inn origin (interior pad), local door −Z */
  dx: number;
  dz: number;
  /** Travel master — patrols door / approach, not a new teleport graph. */
  travel?: boolean;
  greeting: string;
  personality: string;
  emoji: string;
  roleLabel: string;
  quests: string[];
  /** Warlords dialogueSetId stamp (existing town sets). */
  dialogueSetId: string;
}

/** Interior stands on a 7×6 footprint, door on −Z. */
export const TABERNA_INN_STAFF: readonly InnStaffSlot[] = [
  {
    race: "human",
    role: "innkeeper",
    npcId: "innkeeper",
    name: "Innkeep Mara",
    dx: 0,
    dz: 0.9,
    roleLabel: "Innkeeper",
    emoji: "🍺",
    dialogueSetId: "haven_vendor_general",
    greeting:
      "Rooms upstairs, stew on the fire. Coin on the bar and you're family for the night.",
    personality:
      "You are Innkeep Mara, human keeper of the neutral Taberna inn. You speak warm and practical, know every traveler's face, and steer guests to your vendors when they need goods, a smith, or a road.",
    quests: ["Pay for a room", "Bring 8 wheat for stew", "Clear bandits from the road"],
  },
  {
    race: "elf",
    role: "apothecary",
    npcId: "apothecary",
    name: "Lira Greens",
    dx: -1.8,
    dz: 0.5,
    roleLabel: "Apothecary",
    emoji: "🌿",
    dialogueSetId: "merchant_potions",
    greeting:
      "Salves, draughts, and a bitter that keeps the marsh-cough away. What ails you?",
    personality:
      "You are Lira Greens, an elf apothecary at the Taberna. You speak softly, name herbs precisely, and warn against mixing potions carelessly. You sell restoratives, not battlefield magic.",
    quests: ["Gather 5 herbs", "Bring a flask of clean water", "Find cave lichen"],
  },
  {
    race: "orc",
    role: "smith",
    npcId: "smith",
    name: "Grosh Arms",
    dx: 1.8,
    dz: 0.5,
    roleLabel: "Inn Smith",
    emoji: "🔨",
    dialogueSetId: "merchant_weapons",
    greeting:
      "Edge or rivet, I'll set it. Don't waste my heat with broken promises.",
    personality:
      "You are Grosh Arms, an orc smith working the Taberna side-forge. You are blunt, proud of honest steel, and will repair or trade simple weapons and tools. You are not Gordan of the village square.",
    quests: ["Bring 4 iron ingots", "Fetch coal for the forge", "Test a mended blade"],
  },
  {
    race: "human",
    role: "trader",
    npcId: "inn_trader",
    name: "Cal Packs",
    dx: -1.1,
    dz: -0.7,
    roleLabel: "Pack Trader",
    emoji: "📦",
    dialogueSetId: "haven_vendor_provisions",
    greeting:
      "Rations, rope, and a dry cloak if the weather's turning. Let's deal.",
    personality:
      "You are Cal Packs, a human provisioner at the Taberna. You are friendly and salesy about travel gear and food, not exotic emporium rarities. You keep fair prices and love a story from the road.",
    quests: ["Trade 6 hides", "Bring salt fish", "Fill a supply order for the inn"],
  },
  {
    race: "elf",
    role: "stationmaster",
    npcId: "stationmaster",
    name: "Travel Master Sye",
    dx: 0.15,
    dz: -2.35,
    travel: true,
    roleLabel: "Travel Master",
    emoji: "🧭",
    dialogueSetId: "traveler_network",
    greeting:
      "Roads, boats, and the next island if you've the legs for it. Where are you bound?",
    personality:
      "You are Travel Master Sye, elf stationmaster at the Taberna door. You know roads, ferries, and sector hops. You do not teleport the player; you advise routes and warn of weather and foes. Speak clearly, like a harbor clerk.",
    quests: ["Ask about the next island", "Report a blocked road", "Carry a letter to the dock"],
  },
];

const INN_STAFF_IDS = new Set(TABERNA_INN_STAFF.map((s) => s.npcId));

export function voxelModelForInnRace(race: InnStaffRace): string {
  return `grudge6_${race}`;
}

/** True for Taberna staff talk ids (not Zara/Gordan). */
export function isInnStaffNpcId(id: string): boolean {
  return INN_STAFF_IDS.has(id);
}

export function getInnStaff(idOrRole: string): InnStaffSlot | undefined {
  return TABERNA_INN_STAFF.find(
    (s) => s.npcId === idOrRole || s.role === idOrRole,
  );
}

/** Rotate a local inn pad into world XZ for a building yaw (radians). */
export function rotateInnPad(
  dx: number,
  dz: number,
  yaw: number,
): { dx: number; dz: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { dx: dx * c - dz * s, dz: dx * s + dz * c };
}

export function innStaffWorldOffset(
  slot: Pick<InnStaffSlot, "dx" | "dz">,
  yaw: number,
): { dx: number; dz: number } {
  return rotateInnPad(slot.dx, slot.dz, yaw);
}

/** Face the counter (into the room) unless travel master (faces incoming guests). */
export function innStaffYaw(slot: InnStaffSlot, innYaw: number): number {
  return innYaw + (slot.travel ? 0 : Math.PI);
}

/**
 * Extra nav pads: staff stands + door + short approach.
 * Feeds travel-master roam; runtime still uses idle/patrol, not a second navmesh.
 */
export function innStaffNavPads(yaw = 0): { dx: number; dz: number }[] {
  const door = rotateInnPad(0, -3.0, yaw);
  const approach = rotateInnPad(0, -4.5, yaw);
  return [
    ...TABERNA_INN_STAFF.map((s) => innStaffWorldOffset(s, yaw)),
    door,
    approach,
  ];
}
