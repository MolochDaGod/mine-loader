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
  {
    id: "innkeeper",
    name: "Innkeep Mara",
    role: "Innkeeper",
    emoji: "🍺",
    color: "#C9A227",
    colorRgb: "201,162,39",
    bg: "linear-gradient(135deg, #2a1a08, #3a2a10)",
    greeting:
      "Rooms upstairs, stew on the fire. Coin on the bar and you're family for the night.",
    quests: ["Pay for a room", "Bring 8 wheat for stew", "Clear bandits from the road"],
  },
  {
    id: "apothecary",
    name: "Lira Greens",
    role: "Apothecary",
    emoji: "🌿",
    color: "#4A9B6E",
    colorRgb: "74,155,110",
    bg: "linear-gradient(135deg, #0a2a18, #0a3a20)",
    greeting:
      "Salves, draughts, and a bitter that keeps the marsh-cough away. What ails you?",
    quests: ["Gather 5 herbs", "Bring a flask of clean water", "Find cave lichen"],
  },
  {
    id: "smith",
    name: "Grosh Arms",
    role: "Inn Smith",
    emoji: "🔨",
    color: "#B84A2A",
    colorRgb: "184,74,42",
    bg: "linear-gradient(135deg, #2a1208, #3a1a0a)",
    greeting:
      "Edge or rivet, I'll set it. Don't waste my heat with broken promises.",
    quests: ["Bring 4 iron ingots", "Fetch coal for the forge", "Test a mended blade"],
  },
  {
    id: "inn_trader",
    name: "Cal Packs",
    role: "Pack Trader",
    emoji: "📦",
    color: "#D98E4A",
    colorRgb: "217,142,74",
    bg: "linear-gradient(135deg, #2a1a0a, #3a2410)",
    greeting:
      "Rations, rope, and a dry cloak if the weather's turning. Let's deal.",
    quests: ["Trade 6 hides", "Bring salt fish", "Fill a supply order for the inn"],
  },
  {
    id: "stationmaster",
    name: "Travel Master Sye",
    role: "Travel Master",
    emoji: "🧭",
    color: "#4A9B6E",
    colorRgb: "74,155,110",
    bg: "linear-gradient(135deg, #0a2218, #123018)",
    greeting:
      "Roads, boats, and the next island if you've the legs for it. Where are you bound?",
    quests: ["Ask about the next island", "Report a blocked road", "Carry a letter to the dock"],
  },
  {
    id: "farmer",
    name: "Ned Furrow",
    role: "Farmer",
    emoji: "🌾",
    color: "#7A9B3A",
    colorRgb: "122,155,58",
    bg: "linear-gradient(135deg, #1a2a08, #2a3a10)",
    greeting:
      "Fields don't tend themselves. Need grain, eggs, or a hand with the fence?",
    quests: ["Bring 8 wheat", "Mend the south fence", "Scare crows off the maize"],
  },
  {
    id: "barkeep",
    name: "Tomas Tap",
    role: "Barkeep",
    emoji: "🍻",
    color: "#C9A227",
    colorRgb: "201,162,39",
    bg: "linear-gradient(135deg, #2a1a08, #3a2a10)",
    greeting:
      "Ale's honest, stew's hot, and I don't take fights at the bar. What'll it be?",
    quests: ["Pay the tab", "Fetch a keg from the cellar", "Quiet the rowdy table"],
  },
  {
    id: "butcher",
    name: "Harn Cleaver",
    role: "Butcher",
    emoji: "🥩",
    color: "#B84A4A",
    colorRgb: "184,74,74",
    bg: "linear-gradient(135deg, #2a1010, #3a1818)",
    greeting:
      "Cuts, hides, and bone for the stockpot. Don't waste a good animal.",
    quests: ["Bring 4 hides", "Deliver a roast to the inn", "Hunt a boar for the stall"],
  },
  {
    id: "jeweller",
    name: "Sera Glint",
    role: "Jeweller",
    emoji: "💎",
    color: "#7EB8D4",
    colorRgb: "126,184,212",
    bg: "linear-gradient(135deg, #0a1a2a, #102838)",
    greeting:
      "Gem, setting, or a simple clasp — I work small and I work clean.",
    quests: ["Bring a raw crystal", "Find a silver ingot", "Appraise a relic ring"],
  },
  {
    id: "shell_warden",
    name: "Shell Warden",
    role: "Island Warden",
    emoji: "🛡️",
    color: "#6B7B8A",
    colorRgb: "107,123,138",
    bg: "linear-gradient(135deg, #121820, #1a2430)",
    greeting: "This shell is claimed. State your business or move on.",
    quests: ["Prove you belong here", "Clear the trespassers", "Report to the dock"],
  },
]

export function getNpc(id: string): NpcDef | undefined {
  return NPC_DEFS.find((n) => n.id === id);
}
