export interface NpcDef {
  id: string;
  name: string;
  role: string;
  emoji: string;
  color: string;
  colorRgb: string;
  bg: string;
  greeting: string;
  quests: string[];
}

export const NPC_DEFS: NpcDef[] = [
  {
    id: "blacksmith",
    name: "Gordan the Blacksmith",
    role: "Master Blacksmith",
    emoji: "⚒️",
    color: "#FF6B35",
    colorRgb: "255,107,53",
    bg: "linear-gradient(135deg, #3a1a0a, #5a2a0a)",
    greeting:
      "Hmph. Another adventurer. Step up to the forge and press E — I'll open the craft bench.",
    quests: ["Find 5 Iron Ingots", "Bring me a Diamond", "Defeat the Cave Spider Boss"],
  },
  {
    id: "witch",
    name: "Elara the Witch",
    role: "Potion Brewer",
    emoji: "🧙‍♀️",
    color: "#9B59B6",
    colorRgb: "155,89,182",
    bg: "linear-gradient(135deg, #1a0a3a, #2a0a5a)",
    greeting: "Hehehe... I sensed your arrival, my dear.",
    quests: ["Collect 3 Nether Wart", "Find a Blaze Rod", "Brew a Potion of Strength"],
  },
  {
    id: "explorer",
    name: "Marco the Explorer",
    role: "World Cartographer",
    emoji: "🗺️",
    color: "#27AE60",
    colorRgb: "39,174,96",
    bg: "linear-gradient(135deg, #0a2a1a, #0a3a1a)",
    greeting: "Oh! A new adventurer! I've just returned from the most AMAZING jungle temple!",
    quests: ["Explore 3 Biomes", "Find a Village", "Locate a Stronghold"],
  },
  {
    id: "librarian",
    name: "Sage the Librarian",
    role: "Ancient Knowledge Keeper",
    emoji: "📚",
    color: "#3498DB",
    colorRgb: "52,152,219",
    bg: "linear-gradient(135deg, #0a1a3a, #0a2a4a)",
    greeting: "Ah, a seeker of knowledge. The library welcomes you.",
    quests: ["Collect 15 Bookshelves", "Reach Level 30 Enchanting", "Defeat the Ender Dragon"],
  },
  {
    id: "trader",
    name: "Zara the Wandering Trader",
    role: "Exotic Goods Merchant",
    emoji: "🦙",
    color: "#F39C12",
    colorRgb: "243,156,18",
    bg: "linear-gradient(135deg, #2a1a0a, #3a2a0a)",
    greeting: "Greetings, traveler! Zara's Exotic Emporium is open!",
    quests: ["Trade 10 Emeralds", "Find Tropical Fish", "Collect Rare Flowers"],
  },
];

export function getNpc(id: string): NpcDef | undefined {
  return NPC_DEFS.find((n) => n.id === id);
}
