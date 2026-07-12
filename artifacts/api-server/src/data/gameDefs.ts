// Game definitions catalog — the single source of truth for the Voxel Realms
// "Definitions / Codex" reference. Served read-only over the API and rendered by
// the in-game reference page. Values here mirror the real engine/item data
// (artifacts/voxelcraft) so the reference stays honest to the game.

export type DefProperty = { label: string; value: string };

export type DefEntry = {
  id: string;
  name: string;
  category: string;
  icon: string;
  summary: string;
  details: string;
  properties: DefProperty[];
  tags: string[];
};

export type DefCategoryMeta = {
  id: string;
  name: string;
  icon: string;
  description: string;
  count: number;
};

type RawCategory = {
  id: string;
  name: string;
  icon: string;
  description: string;
  entries: Omit<DefEntry, "category">[];
};

const CATEGORIES: RawCategory[] = [
  {
    id: "map-generation",
    name: "Map Generation",
    icon: "🗺️",
    description:
      "How the procedural voxel world is built — biomes, terrain shaping, caves, the underground realm, and structure placement.",
    entries: [
      {
        id: "biomes",
        name: "Biomes",
        icon: "🌍",
        summary: "Four surface biomes are chosen from a noise-driven biome map.",
        details:
          "A low-frequency noise map assigns each column to a biome that controls its surface block, scatter, and wildlife: Plains (grass, grazing animals), Forest (trees, wolves/raccoons), Mountain (high snow line, rocks), and Beach (sand fringes around water). Biome also seeds which 3D models populate the area.",
        properties: [
          { label: "Biomes", value: "Plains, Forest, Mountain, Beach" },
          { label: "Driven by", value: "Low-frequency value noise" },
          { label: "Affects", value: "Surface block, scatter props, wildlife" },
        ],
        tags: ["world", "biome", "noise"],
      },
      {
        id: "terrain-shaping",
        name: "Terrain Shaping",
        icon: "⛰️",
        summary: "Multi-octave noise sets surface height, with mountains and beaches.",
        details:
          "Surface height per column comes from layered (fractal) noise. A snow line near the top turns peaks white, a sand line near sea level produces beaches, and water fills any column whose surface sits below the water level. Columns are generated from the bedrock floor up to the surface height.",
        properties: [
          { label: "Water level", value: "Sea level fills sunken columns" },
          { label: "Snow line", value: "High elevations become snow" },
          { label: "Sand line", value: "Low coastal cells become sand/beach" },
          { label: "World floor", value: "y = -52 (solid bedrock)" },
        ],
        tags: ["terrain", "height", "noise"],
      },
      {
        id: "caves-tunnels",
        name: "Caves & Tunnels",
        icon: "🕳️",
        summary: "3D-noise carves hollow caves and winding tunnels through the rock.",
        details:
          "After solid columns are laid down, a 3D noise field carves cells away to form caves and tunnels. The negative-Y 'deep' stone band is carved more aggressively, producing the connected cave network that links the surface to the underground realm.",
        properties: [
          { label: "Technique", value: "3D value noise threshold carve" },
          { label: "Result", value: "Hollow caves + connecting tunnels" },
        ],
        tags: ["caves", "noise", "underground"],
      },
      {
        id: "underground-realm",
        name: "Underground Realm",
        icon: "🔦",
        summary: "A full sub-surface world of caverns, dungeons, and lava below y=0.",
        details:
          "Below the surface sits a dedicated underground band with a solid bedrock floor, a 'deep' stone fill, noise-carved caverns, brick-lined dungeon rooms, lava pools, access shafts, and a guaranteed entrance shaft near spawn. Carved cells at or below the lava level back-fill with lava.",
        properties: [
          { label: "Band top", value: "y = -14" },
          { label: "Band bottom", value: "y = -50" },
          { label: "Lava level", value: "y = -44 and below fill with lava" },
          { label: "Floor", value: "y = -52 bedrock (never carved)" },
          { label: "Access", value: "Shafts + one guaranteed near spawn" },
        ],
        tags: ["underground", "dungeon", "lava", "caverns"],
      },
      {
        id: "structure-placement",
        name: "Structure & Model Placement",
        icon: "🏘️",
        summary: "Villages, enemy zones, and biome scatter are placed from the zone map.",
        details:
          "genWorld returns a biome/zone map that drives procedural model placement: village zones spawn buildings, lanterns, chests, and villagers; enemy zones spawn patrolling zombies and dungeon prop clusters; biome scatter adds palms, rocks, and boats. Templates are loaded once, cached, and cloned per instance.",
        properties: [
          { label: "Villages", value: "Buildings, lanterns, chests, villagers" },
          { label: "Enemy zones", value: "Patrolling zombies + dungeon props" },
          { label: "Scatter", value: "Palm trees, rocks, boats" },
          { label: "Caps", value: "~420 props, ~130 characters per world" },
        ],
        tags: ["villages", "props", "spawning"],
      },
      {
        id: "editor-build-library",
        name: "Builds, Stations & Decor",
        icon: "🏗️",
        summary: "A growing library of premium GLB builds, stations, and decor you place from the editor.",
        details:
          "Beyond the procedural scatter, the editor's prop palette carries a curated set of meshopt-compressed GLB models that you drop in by hand. Hero structures are full landmark builds (Forest Villa, Wood Shop & Mill, Pyramid, Survival House, Taiga House, a multi-house cluster, a Water Taiga Village, a block-assets set, and an Australia-edition model set). Crafting stations include a Medieval Blast Furnace plus a second animated-texture furnace version, an Antique Loom, a Dwarven Steampunk Minecart, a Campfire, and a Torch. Decor adds a spear-rack display, a dungeon potion, and a cosmetic set (Pirate Hat, Cape, and two hat mini-packs) — the cosmetics are placeable decor today since there is no character wear-slot system yet. The Voxel Store medieval packs add ~100 more: whole buildings (inn, church, cathedral, windmill, farm house, wizard tower, palace walls & towers), village clutter (market stalls, carts, wells, lampposts, fences, barrels, crates), farm gear, and wizard/cathedral set-dressing. A Minecraft-style pack rounds it out with an animated treasure chest (its rigged lid actually opens when looted), a TNT crate, a rail segment, an ore-block sampler, and two decorative block collections.",
        properties: [
          { label: "Hero builds", value: "Forest Villa, Wood Shop, Pyramid, Survival/Taiga House, Houses, Water Taiga Village, Australia set" },
          { label: "Stations", value: "Blast Furnace (×2: medieval + animated), Loom, Minecart, Campfire, Torch" },
          { label: "Decor / cosmetics", value: "Spear rack, Dungeon Potion, Pirate Hat, Cape, Hat packs 4 & 5" },
          { label: "Voxel Store packs", value: "Village, Knights, Farm, Palace, Cathedral, Wizards, Rangers — buildings, clutter & set-dressing" },
          { label: "Minecraft pack", value: "Animated Chest, TNT crate, Rail, Ore sampler, 2 block collections" },
          { label: "Placement", value: "Editor prop palette (hand-placed, not auto-scattered)" },
        ],
        tags: ["structures", "stations", "props", "cosmetics", "editor", "voxel-store"],
      },
      {
        id: "tile-streaming",
        name: "Tile Streaming",
        icon: "🧩",
        summary: "The world streams in tiles around the camera within a view distance.",
        details:
          "Terrain is chunked into tiles and meshed on demand around the camera, with a fixed view distance so far tiles are not built. This keeps the voxel count and GPU load bounded as the player roams.",
        properties: [
          { label: "Tile size", value: "64 cells" },
          { label: "View distance", value: "200 units" },
        ],
        tags: ["streaming", "chunks", "performance"],
      },
      {
        id: "arena-maps",
        name: "Pre-made Arena Maps",
        icon: "🏟️",
        summary:
          "Hand-authored bounded worlds: a walled containment box with a lake, village, and animals you can drop straight into.",
        details:
          "Some worlds aren't infinite procedural terrain — they're finite 'arena' maps generated from a saved map spec. Each is a containment box: an unbreakable bedrock floor, solid stone, and a rare-ore lining below a flat grass surface, ringed by a solid perimeter wall that rises well above the ground so you can never fall off the edge. A sunken pool is carved in for water animals and swimming. Friendly villagers, farm animals, and a working blacksmith (forge + anvil) are placed on top by the map's authored scene. The first map is 'Starter Village' (Medium, 128). Bedrock + walls are unbreakable; the ore and stone lining stay mineable.",
        properties: [
          { label: "First map", value: "Starter Village (Medium · 128)" },
          { label: "Walls", value: "Solid perimeter, +15 above the surface" },
          { label: "Water zone", value: "30 × 20 pool, 30 deep" },
          { label: "Unbreakable", value: "Bedrock floor + perimeter walls" },
          { label: "Crafting", value: "Forge + anvil (blacksmith)" },
        ],
        tags: ["world", "arena", "map", "bounded", "village"],
      },
    ],
  },
  {
    id: "blocks",
    name: "Blocks",
    icon: "🧱",
    description:
      "The voxel block palette — terrain blocks, decorative blocks, and the special non-solid fluids.",
    entries: [
      {
        id: "grass",
        name: "Grass",
        icon: "🟩",
        summary: "The default surface block in plains and forest biomes.",
        details:
          "Grass has a green top, dirt bottom, and a grassy side face. It is the standard walkable surface across temperate biomes.",
        properties: [
          { label: "Solid", value: "Yes" },
          { label: "Faces", value: "Grass top, grass side, dirt bottom" },
        ],
        tags: ["terrain", "surface"],
      },
      {
        id: "dirt",
        name: "Dirt",
        icon: "🟫",
        summary: "Sub-surface soil beneath grass.",
        details: "Plain soil that sits under grass and is exposed where the surface is disturbed.",
        properties: [{ label: "Solid", value: "Yes" }],
        tags: ["terrain"],
      },
      {
        id: "stone",
        name: "Stone",
        icon: "🪨",
        summary: "The bulk solid that fills mountains and the shallow underground.",
        details: "Grey rock that forms mountain interiors and the upper underground; mineable and placeable.",
        properties: [{ label: "Solid", value: "Yes" }],
        tags: ["terrain", "underground"],
      },
      {
        id: "deep",
        name: "Deep Stone",
        icon: "⬛",
        summary: "The darker stone band that fills the negative-Y underground.",
        details: "A distinct deep-stone fill below y=0 that the 3D-noise caverns are carved through.",
        properties: [
          { label: "Solid", value: "Yes" },
          { label: "Range", value: "Negative Y, above the bedrock floor" },
        ],
        tags: ["underground"],
      },
      {
        id: "sand",
        name: "Sand",
        icon: "🟨",
        summary: "Coastal and beach surface block near water.",
        details: "Yellow grains that form beaches around the sand line and the shores of lakes/seas.",
        properties: [{ label: "Solid", value: "Yes" }],
        tags: ["terrain", "beach"],
      },
      {
        id: "snow",
        name: "Snow",
        icon: "⬜",
        summary: "Caps mountain peaks above the snow line.",
        details: "A white surface block with a snow top and dirt underside that appears at high elevation.",
        properties: [{ label: "Solid", value: "Yes" }],
        tags: ["terrain", "mountain"],
      },
      {
        id: "water",
        name: "Water",
        icon: "💧",
        summary: "Non-solid fluid that fills sunken columns up to sea level.",
        details:
          "Water is rendered translucent and is non-solid for collision: the player swims through it with buoyant physics rather than standing on it.",
        properties: [
          { label: "Solid", value: "No (swimmable)" },
          { label: "Physics", value: "Buoyancy + drag; Space rises, C dives" },
        ],
        tags: ["fluid", "swimming"],
      },
      {
        id: "lava",
        name: "Lava",
        icon: "🌋",
        summary: "Non-solid molten fluid in the deep underground that burns.",
        details:
          "Lava renders as an opaque emissive block but is non-solid like water — players can sink into it, float to its top, and swim, while taking continuous burn damage.",
        properties: [
          { label: "Solid", value: "No (swimmable)" },
          { label: "Found at", value: "Deep underground, y = -44 and below" },
          { label: "Hazard", value: "Burn damage over time" },
        ],
        tags: ["fluid", "hazard", "underground"],
      },
      {
        id: "log",
        name: "Wood Log",
        icon: "🪵",
        summary: "Tree trunk block; a core crafting material.",
        details: "Harvested from trees and used as a primary crafting ingredient.",
        properties: [{ label: "Solid", value: "Yes" }],
        tags: ["wood", "material"],
      },
      {
        id: "leaves",
        name: "Leaves",
        icon: "🍃",
        summary: "Tree canopy block.",
        details: "Leafy foliage that forms tree canopies; placeable as decoration.",
        properties: [{ label: "Solid", value: "Yes" }],
        tags: ["foliage"],
      },
      {
        id: "bricks",
        name: "Bricks (Red / Stone / Dark / Sandstone)",
        icon: "🧱",
        summary: "Decorative building blocks, including the dungeon brick lining.",
        details:
          "A family of brick blocks — red, grey stone, dark, and yellow sandstone — used for buildings and to line dungeon rooms underground.",
        properties: [
          { label: "Solid", value: "Yes" },
          { label: "Variants", value: "Red, Stone, Dark, Sandstone" },
        ],
        tags: ["decorative", "dungeon", "building"],
      },
      {
        id: "ice",
        name: "Ice",
        icon: "🧊",
        summary: "Translucent frozen block.",
        details: "A glassy blue block used decoratively.",
        properties: [{ label: "Solid", value: "Yes" }],
        tags: ["decorative"],
      },
      {
        id: "ores",
        name: "Ores (Diamond / Coal)",
        icon: "💎",
        summary: "Decorative ore-veined blocks.",
        details: "Diamond and coal ore blocks that read as embedded gems/coal in stone.",
        properties: [
          { label: "Solid", value: "Yes" },
          { label: "Variants", value: "Diamond Ore, Coal Ore" },
        ],
        tags: ["decorative", "ore"],
      },
      {
        id: "special-blocks",
        name: "Special Blocks (Crate / Question / Exclamation / Blank)",
        icon: "📦",
        summary: "Game-feel decorative blocks for the editor.",
        details:
          "A set of stylized blocks — crate, question mark, exclamation, and blank — available in the World Editor palette for puzzles and decoration.",
        properties: [{ label: "Solid", value: "Yes" }],
        tags: ["decorative", "editor"],
      },
    ],
  },
  {
    id: "items",
    name: "Items",
    icon: "🎒",
    description:
      "Everything that lives in the inventory — tools, weapons, ammo, materials, food, and placeable blocks.",
    entries: [
      {
        id: "tools",
        name: "Tools (Axe / Pickaxe / Shovel)",
        icon: "⛏️",
        summary: "Gathering tools in four material tiers each.",
        details:
          "Axes, pickaxes, and shovels each come in Wood, Stone, Gold, and Diamond tiers. They double as light melee weapons; the pickaxe and shovel deal modest damage.",
        properties: [
          { label: "Tiers", value: "Wood, Stone, Gold, Diamond" },
          { label: "Types", value: "Axe, Pickaxe, Shovel" },
          { label: "Pickaxe dmg", value: "10" },
          { label: "Shovel dmg", value: "8" },
          { label: "Axe dmg", value: "18" },
        ],
        tags: ["tool", "melee"],
      },
      {
        id: "swords",
        name: "Swords",
        icon: "🗡️",
        summary: "Dedicated melee weapon in four tiers.",
        details:
          "Swords are the primary melee weapon and hit harder than tools. Available in Wood, Stone, Gold, and Diamond.",
        properties: [
          { label: "Tiers", value: "Wood, Stone, Gold, Diamond" },
          { label: "Damage", value: "22" },
        ],
        tags: ["weapon", "melee"],
      },
      {
        id: "medieval-arsenal",
        name: "Medieval Arsenal",
        icon: "⚔️",
        summary: "34 Voxel Store medieval weapon models for foes and set-dressing.",
        details:
          "The Voxel Store packs contribute a 34-piece medieval arsenal — knight swords, greatswords, axes, maces, spears, bows, crossbows, shields and banners, ranger bows and daggers, wizard staffs and wands, and palace ceremonial pieces. In the Creator, any of them can be put in a custom foe's hand as its held weapon; they are also placeable from the editor palette. (Licensed pack content — used in-game only, not redistributed via the public asset API.)",
        properties: [
          { label: "Count", value: "34 models across 7 packs" },
          { label: "Foe hands", value: "Creator custom-foe Held Weapon picker" },
          { label: "Placement", value: "Editor palette" },
        ],
        tags: ["weapon", "voxel-store", "creator"],
      },
      {
        id: "crossbow",
        name: "Crossbow",
        icon: "🏹",
        summary: "Ranged weapon that fires bolts and drives the ADS crosshair.",
        details:
          "The crossbow is the ranged weapon. Aiming down sights (hold RMB) zooms the camera; firing consumes a bolt and stamina and is rate-limited. Spent bolts can be recovered from the ground.",
        properties: [
          { label: "Ranged damage", value: "16" },
          { label: "Fire cooldown", value: "0.45 s" },
          { label: "Stamina / shot", value: "14" },
          { label: "Ammo", value: "Bolts (stackable)" },
        ],
        tags: ["weapon", "ranged"],
      },
      {
        id: "bolts",
        name: "Bolts",
        icon: "➹",
        summary: "Stackable crossbow ammunition; craftable and recoverable.",
        details:
          "Bolts are the crossbow's ammo. They stack in a single quiver count, can be crafted from materials, picked up from chests, or recovered after firing.",
        properties: [
          { label: "Stackable", value: "Yes (single quiver count)" },
          { label: "Recipe", value: "1 Oak Log + 1 Stone → 6 bolts" },
          { label: "Pickup range", value: "1.7 units" },
        ],
        tags: ["ammo", "craftable"],
      },
      {
        id: "longbow",
        name: "Longbow",
        icon: "🏹",
        summary: "Arcing ranged weapon that fires arrows — a separate ammo pool from bolts.",
        details:
          "The longbow fires arrows on a gravity arc: slower than crossbow bolts but hitting harder at range. Aiming down sights (hold RMB) zooms the camera; each shot consumes one arrow. Missed arrows stick in the ground and can be recovered.",
        properties: [
          { label: "Ammo", value: "Arrows (own pool, separate from bolts)" },
          { label: "Trajectory", value: "Gravity arc — lead and loft your shots" },
          { label: "Recovery", value: "Spent arrows can be picked back up" },
        ],
        tags: ["weapon", "ranged", "craftable"],
      },
      {
        id: "arrows",
        name: "Arrows",
        icon: "➶",
        summary: "Stackable longbow ammunition; craftable and recoverable.",
        details:
          "Arrows are the longbow's ammo, tracked separately from crossbow bolts. Craft them from materials, loot them from chests, or recover them from the ground after a miss.",
        properties: [
          { label: "Stackable", value: "Yes (single quiver count)" },
          { label: "Pool", value: "Separate from bolts — each weapon draws its own" },
          { label: "Recovery", value: "Walk over a spent arrow to pick it up" },
        ],
        tags: ["ammo", "craftable"],
      },
      {
        id: "materials",
        name: "Materials (Oak Log / Stone)",
        icon: "🪵",
        summary: "Raw crafting ingredients.",
        details: "Base materials consumed by crafting recipes, gathered from the world or found in chests.",
        properties: [{ label: "Examples", value: "Oak Log, Stone" }],
        tags: ["material", "craftable"],
      },
      {
        id: "food",
        name: "Food (Bread / Apple)",
        icon: "🍞",
        summary: "Edible consumables that restore health when eaten.",
        details:
          "Hold a food item and use the attack input to eat it: the item raises to the player's face over a one-second sip, then restores health and consumes one from the stack. Eating is skipped at full health so food is never wasted. Found in chests and the starting inventory.",
        properties: [
          { label: "Apple", value: "+15 health" },
          { label: "Bread", value: "+25 health" },
          { label: "Use time", value: "1 second" },
        ],
        tags: ["food", "consumable"],
      },
      {
        id: "potions",
        name: "Potions (Health / Mana)",
        icon: "🧪",
        summary: "Drinkable flasks that restore a large chunk of health or mana.",
        details:
          "Potions drink like food (hold, then use the attack input for a one-second sip) but restore far more: the red Health Potion heals 60, the blue Mana Potion restores 60 mana for spellcasting. Drinking is skipped when the matching stat is already full. Found as dungeon chest loot.",
        properties: [
          { label: "Health Potion", value: "+60 health" },
          { label: "Mana Potion", value: "+60 mana" },
          { label: "Source", value: "Dungeon chest loot" },
        ],
        tags: ["potion", "consumable"],
      },
      {
        id: "throwables",
        name: "Throwables (Bomb)",
        icon: "💣",
        summary: "Arcing thrown explosives with area-of-effect damage.",
        details:
          "Hold a bomb and use the attack input to hurl it: it flies in a gravity arc, then detonates on impact (or after its fuse runs out) with an explosive blast that damages every foe in the radius. The bomb shows as a small TNT crate — both in your hand and tumbling through the air. Each throw consumes one bomb from the stack, with a short cooldown between throws. In co-op, thrown bombs are relayed so other players see the same TNT throw and the blast.",
        properties: [
          { label: "Bomb damage", value: "45 (blast center)" },
          { label: "Blast radius", value: "3.2 blocks" },
          { label: "Throw cooldown", value: "0.7 s" },
          { label: "Source", value: "Dungeon chest loot" },
        ],
        tags: ["throwable", "explosive", "combat"],
      },
      {
        id: "placeable-blocks",
        name: "Placeable Blocks & Torches",
        icon: "🟩",
        summary: "Stackable block items the player can place in the world.",
        details:
          "Block items (grass, dirt, stone, oak log, …) and torches stack in large counts and are placed into the world; torches also serve as light decoration.",
        properties: [
          { label: "Stack size", value: "Up to 64" },
          { label: "Examples", value: "Grass Block, Dirt, Stone, Torch, Water Bucket" },
        ],
        tags: ["placeable", "block"],
      },
      {
        id: "inventory-layout",
        name: "Inventory Layout",
        icon: "🎒",
        summary: "A 9-slot hotbar plus a 27-slot backpack.",
        details:
          "The inventory is a 9-slot hotbar (selectable in play) backed by a 27-slot backpack. The held hotbar slot determines the model in the player's hand and which weapon/tool drives combat.",
        properties: [
          { label: "Hotbar", value: "9 slots" },
          { label: "Backpack", value: "27 slots" },
          { label: "Persistence", value: "Saved per-user in the browser" },
        ],
        tags: ["inventory", "ui"],
      },
    ],
  },
  {
    id: "magic",
    name: "Magic & Spells",
    icon: "🪄",
    description:
      "The mage kit: hold a magic weapon (wizard staff) to unlock a five-spell bar powered by regenerating mana.",
    entries: [
      {
        id: "mana",
        name: "Mana",
        icon: "🔷",
        summary: "The spell resource — spent per cast, regenerates over time.",
        details:
          "Every spell costs mana. The pool regenerates steadily while in Play mode and refills on entering Play. The mana bar only shows while a magic weapon is held.",
        properties: [
          { label: "Pool", value: "100" },
          { label: "Regen", value: "7 / second" },
          { label: "Shown", value: "While holding a magic weapon" },
        ],
        tags: ["magic", "resource"],
      },
      {
        id: "spell-fireball",
        name: "Fireball",
        icon: "🔥",
        summary: "Hurl an exploding projectile — splash damage around the impact.",
        details:
          "Launches a fast fire projectile where you aim. On impact it explodes, damaging every foe in the blast radius with distance falloff. In PvP the blast also hits rival players.",
        properties: [
          { label: "Damage", value: "24 at the epicenter (falls off)" },
          { label: "Blast radius", value: "3.2 units" },
          { label: "Cost / cooldown", value: "25 mana / 3 s" },
          { label: "Default key", value: "Z" },
        ],
        tags: ["magic", "spell", "damage"],
      },
      {
        id: "spell-blizzard",
        name: "Blizzard",
        icon: "❄️",
        summary: "Freeze an area — foes inside are chilled (slowed) and take damage over time.",
        details:
          "Places a frozen zone where you aim (up to a max range). Foes inside are slowed and tick damage for the zone's duration — great for kiting packs or holding a chokepoint.",
        properties: [
          { label: "Radius / duration", value: "4.5 units / 6 s" },
          { label: "Damage", value: "4 / second inside" },
          { label: "Slow", value: "Foes move at 45% speed" },
          { label: "Cost / cooldown", value: "35 mana / 9 s" },
          { label: "Default key", value: "X" },
        ],
        tags: ["magic", "spell", "control"],
      },
      {
        id: "spell-heal",
        name: "Heal",
        icon: "💚",
        summary: "Restore your own health.",
        details:
          "Instantly restores health to the caster (never over max — casting at full health does nothing and costs nothing).",
        properties: [
          { label: "Restores", value: "8 health" },
          { label: "Cost / cooldown", value: "30 mana / 6 s" },
          { label: "Default key", value: "H" },
        ],
        tags: ["magic", "spell", "support"],
      },
      {
        id: "spell-barrier",
        name: "Barrier",
        icon: "🛡️",
        summary: "Raise a shield that absorbs incoming damage before your health.",
        details:
          "Wraps the caster in a barrier that soaks damage before armor and health. It shatters when its absorb runs out or its duration expires.",
        properties: [
          { label: "Absorb", value: "20 damage" },
          { label: "Duration", value: "10 s" },
          { label: "Cost / cooldown", value: "30 mana / 12 s" },
          { label: "Default key", value: "B" },
        ],
        tags: ["magic", "spell", "defense"],
      },
      {
        id: "spell-push",
        name: "Force Push",
        icon: "💨",
        summary: "Blast foes in front of you away with knockback.",
        details:
          "Shoves every foe in a forward arc away from the caster with heavy knockback and a little damage — a panic button when you're being swarmed.",
        properties: [
          { label: "Reach", value: "6 units, forward arc" },
          { label: "Damage", value: "4 + strong knockback" },
          { label: "Cost / cooldown", value: "18 mana / 4 s" },
          { label: "Default key", value: "G" },
        ],
        tags: ["magic", "spell", "control"],
      },
    ],
  },
  {
    id: "crafting",
    name: "Crafting & Containers",
    icon: "🛠️",
    description:
      "The 5×5 shaped crafting grid, recipe discovery, blueprint gear, and chest container windows.",
    entries: [
      {
        id: "grid-crafting",
        name: "5×5 Grid Crafting",
        icon: "🔨",
        summary: "Shape items on a 5×5 grid — placement-invariant Minecraft-style recipes.",
        details:
          "Crafting is a 5×5 shaped grid: lay ingredients in the recipe's pattern anywhere on the grid and the match is found by its normalized minimal bounding box, so position doesn't matter — only the shape. Recipes cover sticks, torches, bolts, and the wood/stone tool tiers up through blueprint-locked premium gear.",
        properties: [
          { label: "Grid", value: "5 × 5 (25 cells)" },
          { label: "Matching", value: "Placement-invariant shaped patterns" },
          { label: "Recipes", value: "~15 (tools, weapons, ammo, materials)" },
        ],
        tags: ["crafting", "grid", "recipes"],
      },
      {
        id: "recipe-discovery",
        name: "Recipe Discovery & Blueprints",
        icon: "📜",
        summary: "Experiment recipes are learned by crafting; premium gear needs a found blueprint.",
        details:
          "Most recipes are 'experiment' recipes — figure out the shape by trial and error, and the recipe is revealed in your book on the first successful craft. Premium gear (gold/diamond swords, the diamond pickaxe, the crossbow, the iron chestplate) is blueprint-locked: it cannot be crafted until you loot its blueprint item, which teaches the recipe instantly instead of taking an inventory slot.",
        properties: [
          { label: "Experiment", value: "Revealed on first successful craft" },
          { label: "Blueprints", value: "Loot items that teach a recipe on pickup" },
          { label: "Blueprint gear", value: "Gold/Diamond Sword, Diamond Pickaxe, Crossbow, Iron Chestplate" },
        ],
        tags: ["crafting", "discovery", "blueprint", "loot"],
      },
      {
        id: "chest-containers",
        name: "Chest Containers",
        icon: "📦",
        summary: "Opening a chest shows a loot window — take items one by one or all at once.",
        details:
          "Chests open a container window listing their loot as icon slots. Click a slot to take that stack or use Take All; blueprint items are highlighted and labeled 'Learn' — clicking one teaches its recipe directly. Dungeon chests (💰) are distinguished from standard chests (📦). In the world, the chest model plays its rigged lid-open animation the moment you loot it, so opened chests stay visibly open.",
        properties: [
          { label: "Interact", value: "E (within 2.6 units)" },
          { label: "Actions", value: "Take per-stack or Take All" },
          { label: "Blueprints", value: "Highlighted; click = learn recipe" },
        ],
        tags: ["container", "chest", "loot", "ui"],
      },
    ],
  },
  {
    id: "physics",
    name: "Physics Controllers",
    icon: "🧮",
    description:
      "The simulation that governs the player and world — collision, gravity, swimming, and the camera.",
    entries: [
      {
        id: "player-collision",
        name: "Player Collision",
        icon: "📐",
        summary: "Per-axis AABB collision against terrain and authored colliders.",
        details:
          "The player is an axis-aligned capsule resolved per-axis against both terrain blocks and editor-authored box colliders, so you slide along walls instead of sticking. Non-solid blocks (water, lava) are passed through.",
        properties: [
          { label: "Player radius", value: "0.3 units" },
          { label: "Player height", value: "1.7 units" },
          { label: "Eye height", value: "1.5 units" },
          { label: "Method", value: "Per-axis swept AABB" },
        ],
        tags: ["collision", "player"],
      },
      {
        id: "gravity-jump",
        name: "Gravity & Jumping",
        icon: "🪂",
        summary: "Grounded gravity with a Space-triggered jump.",
        details:
          "On foot the player accelerates downward under gravity until grounded; Space launches a jump. A hard kill plane below the world floor catches anything that falls out of bounds and triggers a respawn.",
        properties: [
          { label: "Jump", value: "Space (when grounded)" },
          { label: "Kill plane", value: "Below the world floor (y = -52)" },
        ],
        tags: ["gravity", "jump"],
      },
      {
        id: "swimming",
        name: "Swimming & Buoyancy",
        icon: "🏊",
        summary: "Buoyant fluid physics replace gravity in water and lava.",
        details:
          "When the player's feet drop into a fluid column, hard gravity is swapped for buoyant lift plus vertical drag and reduced horizontal speed. Space swims up, C dives down. The same path handles sea water and underground lava (which also burns).",
        properties: [
          { label: "Swim up", value: "Space" },
          { label: "Dive", value: "C" },
          { label: "Applies to", value: "Water and lava" },
        ],
        tags: ["swimming", "fluid"],
      },
      {
        id: "camera-collision",
        name: "Camera Collision",
        icon: "🎥",
        summary: "The third-person boom is pulled in to avoid clipping geometry.",
        details:
          "In third-person the camera boom samples solid cells in full 3D along its length and pulls the camera in when it would clip terrain or cave walls, with a hard minimum so it never collapses to zero.",
        properties: [
          { label: "Minimum distance", value: "1.4 units" },
          { label: "Sampling", value: "Full 3D along the boom" },
        ],
        tags: ["camera", "collision"],
      },
      {
        id: "boat-physics",
        name: "Boat Physics",
        icon: "🚣",
        summary: "Mountable boats with a water-only movement model.",
        details:
          "Boarding a boat (E) hands movement to a boat model: W/S throttle along the heading, A/D turn, and the boat is constrained to water cells so it cannot beach. A raised chase camera lets you see over the bow.",
        properties: [
          { label: "Board / exit", value: "E (nearest boat / walkable land)" },
          { label: "Constraint", value: "Water cells only" },
        ],
        tags: ["boat", "vehicle"],
      },
      {
        id: "projectiles",
        name: "Projectile Physics",
        icon: "🎯",
        summary: "Crossbow bolts fly as simulated projectiles toward the reticle.",
        details:
          "Firing spawns a projectile traveling toward the aim point. Each tick advances the shot and tests for enemy hits (a larger radius for the boss), terrain impacts, and lifetime expiry. Projectiles keep simulating whether on foot or in a boat.",
        properties: [
          { label: "Speed", value: "48 units/sec" },
          { label: "Hit test", value: "Foes + terrain + lifetime" },
        ],
        tags: ["projectile", "ranged"],
      },
    ],
  },
  {
    id: "movement",
    name: "Movement & Controls",
    icon: "🎮",
    description:
      "The first-person / third-person controller and the full control scheme in Play mode.",
    entries: [
      {
        id: "locomotion",
        name: "Locomotion",
        icon: "🏃",
        summary: "Pointer-lock WASD movement with mouse-look and jump.",
        details:
          "Play mode is a pointer-lock controller: WASD moves relative to facing, the mouse looks around, and Space jumps. Movement speed feeds the avatar's animation so footfalls match ground speed.",
        properties: [
          { label: "Move", value: "W A S D" },
          { label: "Look", value: "Mouse (pointer lock)" },
          { label: "Jump", value: "Space" },
        ],
        tags: ["controls", "movement"],
      },
      {
        id: "camera-views",
        name: "Camera Views",
        icon: "🔄",
        summary: "Toggle first / third person; third-person is over-the-shoulder.",
        details:
          "V toggles between first- and third-person. The third-person camera orbits behind the eye with a lateral over-the-shoulder offset added to both the camera and the look target so the aim ray stays straight.",
        properties: [
          { label: "Toggle view", value: "V" },
          { label: "Shoulder offset", value: "0.7 units" },
        ],
        tags: ["camera", "controls"],
      },
      {
        id: "shoulder-surf-camera",
        name: "Shoulder-Surf Camera",
        icon: "🎥",
        summary:
          "Over-the-shoulder third-person rig inspired by Shoulder Surfing Reloaded.",
        details:
          "The third-person camera orbits behind the player's eye and is pushed sideways by a lateral over-the-shoulder offset, keeping the avatar off-center while the aim ray stays dead straight (the same offset is added to both the camera position and the look target so it cancels in the forward direction). The follow boom is pulled in by camera-collision so it never clips terrain or cave walls, and aiming down sights lerps the FOV from the base to the zoomed value. The design follows the configurable third-person model popularized by the 'Shoulder Surfing Reloaded' mod (by Exopandora): a tunable shoulder offset (x/y/z), an FOV override while aiming, smooth camera transitions, and collision-aware boom distance.",
        properties: [
          { label: "Shoulder offset (x)", value: "0.7 units" },
          { label: "Follow distance (z)", value: "6.2 units" },
          { label: "Base FOV", value: "58°" },
          { label: "Aim FOV override", value: "38°" },
          { label: "Boom collision", value: "3D solid-cell sampling" },
          { label: "Inspiration", value: "Shoulder Surfing Reloaded 4.22.12" },
        ],
        tags: ["camera", "third-person", "controls", "aiming"],
      },
      {
        id: "combat-controls",
        name: "Combat Controls",
        icon: "⚔️",
        summary: "Attack, parry, dodge, lock-on, aim, and fire.",
        details:
          "Left click attacks (or fires while aiming), F parries, Q dodge-rolls with i-frames, R locks onto a target, and holding RMB aims the crossbow down sights. Aiming is honest to the crosshair — hits land where the reticle points in any view. All of these are defaults and can be remapped in the Controls panel.",
        properties: [
          { label: "Attack / fire", value: "Left click (default)" },
          { label: "Parry", value: "F (default)" },
          { label: "Dodge roll", value: "Q (default)" },
          { label: "Lock-on", value: "R (default)" },
          { label: "Aim (ADS)", value: "Hold right mouse (default)" },
          { label: "Remapping", value: "All rebindable (Controls panel)" },
        ],
        tags: ["combat", "controls"],
      },
      {
        id: "interact",
        name: "Interaction",
        icon: "🤝",
        summary: "E opens chests, boards/exits boats, and other context actions.",
        details:
          "E is the contextual interact key: it dismounts a boat, opens the nearest unopened chest, or boards the nearest boat — whichever is closest. A prompt hint tells you what E will do.",
        properties: [
          { label: "Interact", value: "E" },
          { label: "Chest range", value: "2.6 units" },
        ],
        tags: ["controls", "interaction"],
      },
      {
        id: "swim-controls",
        name: "Swim Controls",
        icon: "🌊",
        summary: "Space surfaces, C dives while in fluids.",
        details:
          "While swimming in water or lava, Space rises toward the surface and C dives down, with buoyant physics taking over horizontal and vertical motion.",
        properties: [
          { label: "Surface", value: "Space" },
          { label: "Dive", value: "C" },
        ],
        tags: ["controls", "swimming"],
      },
      {
        id: "custom-keybindings",
        name: "Custom Keybindings",
        icon: "⌨️",
        summary: "Every Play-mode control is remappable from the Controls panel.",
        details:
          "All 25 Play-mode actions — movement, jump/dive, sprint, attack/fire, aim, parry, dodge, lock-on, interact, camera toggle, parachute, and the nine hotbar slots — are rebindable to any keyboard key or mouse button (left/middle/right/back/forward). Bindings persist with your save; conflicts are flagged, and a reset restores the classic WASD scheme.",
        properties: [
          { label: "Rebindable actions", value: "25 (movement, combat, interaction, hotbar)" },
          { label: "Inputs", value: "Any key or mouse button (mouse0–mouse4)" },
          { label: "Persistence", value: "Saved per-user with the game save" },
          { label: "Defaults", value: "WASD + Space, LMB attack, RMB aim" },
        ],
        tags: ["controls", "keybindings", "settings"],
      },
    ],
  },
  {
    id: "game-modes",
    name: "Game Modes",
    icon: "🕹️",
    description: "The three engine modes — exploring, authoring, and testing your world.",
    entries: [
      {
        id: "view-mode",
        name: "View / Explore Mode",
        icon: "🌅",
        summary: "The default orbit-camera mode for roaming the living world.",
        details:
          "View mode shows the procedurally populated world with wandering villagers, patrolling enemies, and roaming wildlife under an orbit camera. You can regenerate/resize the world and change the time of day.",
        properties: [
          { label: "Camera", value: "Orbit" },
          { label: "Entities", value: "Wander / patrol AI active" },
        ],
        tags: ["mode", "explore"],
      },
      {
        id: "editor-mode",
        name: "World Editor",
        icon: "🛠️",
        summary: "Author content on top of the procedural world.",
        details:
          "The editor lets you place/remove blocks, drop props and NPCs, draw box colliders and motion paths, add triggers (message / spawn / quest / teleport), and set a spawn point. Authored scenes save per-user and export/import as JSON.",
        properties: [
          { label: "Tools", value: "Blocks, props, NPCs, colliders, paths, triggers, spawn" },
          { label: "Persistence", value: "Per-user save + JSON export/import" },
        ],
        tags: ["mode", "editor"],
      },
      {
        id: "play-mode",
        name: "Play / Test Mode",
        icon: "🎯",
        summary: "First-person test drive of your world with full combat.",
        details:
          "Play mode drops you into a first-person controller with gravity, collision, live triggers, swimming, boats, and souls-style melee + ranged combat against enemies and a two-stage boss. Trigger and mover state resets on each entry.",
        properties: [
          { label: "Controller", value: "First/third-person, full physics" },
          { label: "Combat", value: "Melee, ranged, parry, dodge, boss" },
        ],
        tags: ["mode", "play", "combat"],
      },
    ],
  },
  {
    id: "multiplayer",
    name: "Multiplayer",
    icon: "🌐",
    description:
      "Playing together — serverless P2P co-op, PvP with parties, and the persistent shared-world lobby.",
    entries: [
      {
        id: "p2p-coop",
        name: "P2P Co-op",
        icon: "🤝",
        summary: "Serverless browser-to-browser co-op over WebRTC with a host-authoritative world.",
        details:
          "Co-op connects browsers directly over WebRTC — no game server required. The room creator is the host and world authority: it streams the authored scene to joiners, broadcasts enemy snapshots (~15 times/sec), and applies hit reports from peers. Everyone relays their own movement and combat actions. Join with a 6-character room code.",
        properties: [
          { label: "Transport", value: "WebRTC P2P (serverless)" },
          { label: "Authority", value: "Host owns world + enemies" },
          { label: "Room code", value: "6 characters (letters + digits)" },
          { label: "Foe sync", value: "~15 snapshots / second" },
        ],
        tags: ["multiplayer", "coop", "p2p"],
      },
      {
        id: "pvp-parties",
        name: "PvP & Parties",
        icon: "⚔️",
        summary: "Open PvP between players, with party tags that make teammates immune to friendly fire.",
        details:
          "Players in a session can fight each other with the full combat kit — melee, projectiles, and explosions. Set a shared party tag to team up: players with the same non-empty party can never damage each other, while no party means open PvP. The attacker decides that a hit landed; the victim applies the damage locally so their own armor and dodge invulnerability count.",
        properties: [
          { label: "Teams", value: "Shared party tag = friendly (no damage)" },
          { label: "No party", value: "Open PvP" },
          { label: "Hits", value: "Attacker-authoritative; victim applies armor/i-frames" },
          { label: "Armor", value: "4% damage reduction per defense point (80% cap)" },
        ],
        tags: ["multiplayer", "pvp", "party", "combat"],
      },
      {
        id: "shared-worlds",
        name: "Lobby & Shared Worlds",
        icon: "🏰",
        summary: "A persistent public world plus private player-owned worlds, saved on the server.",
        details:
          "The lobby hosts one always-on public world and private worlds owned by players, all persisted server-side in a database — block edits and world state survive leaving and redeploys. Private worlds gate entry by membership, and invite links let friends join. The server-backed shared worlds coexist with P2P co-op rooms.",
        properties: [
          { label: "Public world", value: "Always on, open to everyone" },
          { label: "Private worlds", value: "Player-owned, membership-gated, invite links" },
          { label: "Persistence", value: "Server database (survives restarts)" },
        ],
        tags: ["multiplayer", "lobby", "worlds", "persistence"],
      },
    ],
  },
  {
    id: "creator",
    name: "Creator",
    icon: "🎨",
    description:
      "Author your own content — custom foes and bosses, missions, and movement physics presets that ride your world save.",
    entries: [
      {
        id: "custom-foes",
        name: "Custom Foes & Bosses",
        icon: "👾",
        summary: "Design enemies with your own stats, enrage stages, AOE slams, and loot drops.",
        details:
          "The Creator lets you author hostile definitions and link them to placed NPCs: tune HP (5–5000), speed (0.5–12), damage (0–200), reach, aggro range (2–120), and attack wind-up, and pick an attack style (auto/unarmed/sword). Boss foes drive the boss HUD bar, resist knockback, can enrage in up to 3 stages (at 50% and 25% HP), and slam a telegraphed AOE once enraged (radius up to 20). Each foe carries its own loot table dropped on death.",
        properties: [
          { label: "Stats", value: "HP 5–5000, Speed 0.5–12, Damage 0–200, Aggro 2–120" },
          { label: "Boss stages", value: "Up to 3 (enrage at 50% / 25% HP)" },
          { label: "AOE slam", value: "Radius up to 20 (bosses, once enraged)" },
          { label: "Loot", value: "Up to 8 stacks per foe" },
          { label: "Limit", value: "32 definitions per world" },
        ],
        tags: ["creator", "boss", "enemies", "editor"],
      },
      {
        id: "custom-missions",
        name: "Custom Missions",
        icon: "🗺️",
        summary: "Author kill, collect, and reach objectives tracked in the quest log.",
        details:
          "Missions are player-authored quests with one of three objectives: kill (any foe, any boss, or a specific custom foe, with a count), collect (an item id and count), or reach (a marked spot within a radius). Accepted missions appear in the quest log with live progress fed by engine events — kills, loot pickups, and arrival at the target.",
        properties: [
          { label: "Objectives", value: "Kill (any/boss/specific), Collect, Reach" },
          { label: "Tracking", value: "Quest log with live progress" },
          { label: "Limit", value: "32 missions per world" },
        ],
        tags: ["creator", "missions", "quests", "editor"],
      },
      {
        id: "movement-presets",
        name: "Movement Presets",
        icon: "🏃",
        summary: "Tune walk/sprint speed, jump power, gravity, and parachute physics per world.",
        details:
          "Movement presets rewrite the Play-mode physics for a world: walk speed (1–20), sprint speed (1–30), jump power (2–25), gravity (4–80), and the parachute's fall and drift rates. Because presets ride the world save, they flow through exports, share links, and co-op to every player in the world.",
        properties: [
          { label: "Tunables", value: "Walk 1–20, Sprint 1–30, Jump 2–25, Gravity 4–80, Parachute" },
          { label: "Scope", value: "Per world — carried by the save/share/co-op" },
          { label: "Limit", value: "32 presets per world" },
        ],
        tags: ["creator", "movement", "physics", "editor"],
      },
    ],
  },
  {
    id: "game-rules",
    name: "Game Rules",
    icon: "📜",
    description: "Player stats, combat economy, hazards, progression, and saving.",
    entries: [
      {
        id: "player-stats",
        name: "Player Stats",
        icon: "❤️",
        summary: "Health hearts, hunger, XP, level, and coordinates on the HUD.",
        details:
          "The HUD tracks health (hearts), hunger, an XP bar and level, plus live coordinates. Death in Play mode triggers a respawn screen and restores health on re-entry.",
        properties: [
          { label: "Stats", value: "Health, Hunger, XP, Level" },
          { label: "On death", value: "Respawn (full heal on Play entry)" },
        ],
        tags: ["stats", "hud"],
      },
      {
        id: "stamina",
        name: "Stamina Economy",
        icon: "⚡",
        summary: "A stamina pool gates attacks, dodges, and ranged fire.",
        details:
          "Attacks, dodges, and ranged shots each spend stamina from a shared pool that regenerates over time, so you can't spam offense or rolls. The combat HUD shows the current stamina.",
        properties: [
          { label: "Max stamina", value: "100" },
          { label: "Regen", value: "26 / second" },
          { label: "Attack cost", value: "20" },
          { label: "Dodge cost", value: "28" },
          { label: "Ranged cost", value: "14" },
        ],
        tags: ["stamina", "combat"],
      },
      {
        id: "melee-combat",
        name: "Melee Combat",
        icon: "🤺",
        summary: "Swing arc, reach, parry window, and dodge i-frames.",
        details:
          "Melee attacks have a timed swing where the blow lands mid-swing within a forward cone. Parrying (F) within a short window negates a hit; dodge-rolling (Q) grants brief invulnerability. Enemies have a stagger bar that opens them up when filled.",
        properties: [
          { label: "Reach", value: "3.0 units" },
          { label: "Swing length", value: "0.42 s (lands at 0.18 s)" },
          { label: "Parry window", value: "0.34 s" },
          { label: "Dodge i-frames", value: "0.32 s" },
        ],
        tags: ["combat", "melee"],
      },
      {
        id: "enemies-boss",
        name: "Enemies & Boss",
        icon: "👹",
        summary: "Awareness-driven foes and a telegraphed two-stage boss.",
        details:
          "Foes aggro only with range AND line of sight, remember a last-seen spot, and steer around obstacles. The procedural boss has two stages — it enrages below half health — and telegraphs a ground-slam AOE that you must dodge. Creator-authored bosses can push this to three stages (second enrage at 25% HP).",
        properties: [
          { label: "Aggro", value: "Range + line of sight" },
          { label: "Boss stages", value: "2 procedural (custom bosses up to 3)" },
          { label: "Boss AOE", value: "Telegraphed ground slam" },
        ],
        tags: ["combat", "ai", "boss"],
      },
      {
        id: "hazards",
        name: "Hazards",
        icon: "☠️",
        summary: "Lava burns, falls kill, and drowning pressure from the deep.",
        details:
          "Standing/swimming in lava deals continuous burn damage. Falling below the world floor hits the kill plane and respawns you. These hazards make the underground realm a real risk.",
        properties: [
          { label: "Lava", value: "Damage over time" },
          { label: "Void", value: "Kill plane below y = -52" },
        ],
        tags: ["hazard", "damage"],
      },
      {
        id: "quests",
        name: "Quests & NPC Chat",
        icon: "💬",
        summary: "Five AI villagers offer quests tracked in a quest log.",
        details:
          "Five AI-driven villagers each have a distinct personality and a set of quests. Chatting can surface a quest; accepted quests appear in the quest log. NPC replies come from an AI backend kept short and in-character.",
        properties: [
          { label: "Villagers", value: "Blacksmith, Witch, Explorer, Librarian, Trader" },
          { label: "Tracking", value: "Quest log" },
        ],
        tags: ["quests", "npc", "ai"],
      },
      {
        id: "saving",
        name: "Saving & Accounts",
        icon: "💾",
        summary: "Sign in with Grudge ID (or play offline as a guest) with per-user autosave.",
        details:
          "Sign in with your Grudge ID account, or play offline as a local guest. Solo progress — world, inventory, quests, discovered recipes, keybindings, and the authored scene — saves to a per-user browser key with a 20-second autosave, keyed to your Grudge identity so it survives name changes. Shared lobby worlds are the exception: their state persists on the server.",
        properties: [
          { label: "Login", value: "Grudge ID (or offline guest)" },
          { label: "Autosave", value: "Every 20 s, browser localStorage" },
          { label: "Shared worlds", value: "Server-side persistence" },
        ],
        tags: ["save", "account"],
      },
    ],
  },
  {
    id: "textures",
    name: "Textures",
    icon: "🎨",
    description: "How blocks and models are textured — the pixel-art atlas and model materials.",
    entries: [
      {
        id: "block-atlas",
        name: "Block Atlas",
        icon: "🖼️",
        summary: "All block faces are sliced from one pixel-art atlas.",
        details:
          "Block faces are sliced from a single pixel-art atlas (a 5×5 grid of 16px tiles) loaded once per engine and rebuilt into nearest-filtered textures for crisp pixels. Tiles are identified visually by grid position; atlas-only keys fall back to the closest procedural texture if the atlas fails to load.",
        properties: [
          { label: "Atlas", value: "80×80 px, 5×5 grid of 16px tiles" },
          { label: "Filter", value: "Nearest (pixel-art)" },
          { label: "Fallback", value: "Procedural textures" },
        ],
        tags: ["texture", "atlas", "blocks"],
      },
      {
        id: "procedural-textures",
        name: "Procedural Textures",
        icon: "🌫️",
        summary: "Fallback canvas textures generated for terrain blocks.",
        details:
          "When the atlas is unavailable, terrain blocks use procedurally generated canvas textures so the world never renders untextured. These are disposed and rebuilt on each world regeneration to avoid GPU leaks.",
        properties: [
          { label: "Texture size", value: "64 px" },
          { label: "Lifecycle", value: "Rebuilt + disposed per regenerate" },
        ],
        tags: ["texture", "procedural"],
      },
      {
        id: "model-materials",
        name: "Model Materials",
        icon: "🧍",
        summary: "Imported models keep their own atlas/material; tints are cloned.",
        details:
          "3D models (characters, props, animals) carry their own baked textures. Role tints (villager/zombie/boss) clone the source material before recoloring so shared template materials are never mutated, and tinted clones are cached and disposed on teardown.",
        properties: [
          { label: "Sources", value: "FBX / OBJ / GLB models" },
          { label: "Tinting", value: "Cloned per role+material, cached" },
        ],
        tags: ["texture", "models", "materials"],
      },
    ],
  },
  {
    id: "animation",
    name: "Animation",
    icon: "🎞️",
    description: "How humanoids, animals, and the player avatar are animated.",
    entries: [
      {
        id: "humanoid-rig",
        name: "Humanoid Rig",
        icon: "🕺",
        summary: "Every humanoid shares one rigged GLB with 23 baked clips.",
        details:
          "Villagers, zombies, bosses, foes, allies, and the player avatar all use a single rigged 'box hero' GLB baked with 23 named clips: Idle, Walk, WalkBack, Run, StrafeLeft, StrafeRight, Jump, Dodge, Punch, Kick, Hit, Death, SwordIdle, SwordRun, SwordAttack, SwordBlock, GreatSword, MagicCast, MagicArea, RifleIdle, RifleRun, BowAim, and BowDraw. A role only selects a tint and attack style — all share the one skeleton, and the animator falls back through ordered clip lists (e.g. SwordRun → Run) when a preferred clip is absent.",
        properties: [
          { label: "Rig", value: "Single skinned GLB (box hero)" },
          { label: "Clips", value: "23 (locomotion, combat, magic, ranged)" },
          { label: "Fallbacks", value: "Ordered clip lists per state" },
        ],
        tags: ["animation", "rig", "humanoid"],
      },
      {
        id: "animator-state-machine",
        name: "Character Animator",
        icon: "🔀",
        summary: "A crossfade state machine over a Three.js AnimationMixer.",
        details:
          "Each animated character owns a small state machine: one looping base clip (Idle/Walk/Run/Swim) plus clamped one-shot overlays (attacks/Hit/Death) that crossfade back to the base when finished — unless 'hold' keeps the final pose (death). Base playback is scaled to ground speed to kill foot-slide.",
        properties: [
          { label: "Base clips", value: "Idle, Walk, Run, Swim" },
          { label: "One-shots", value: "Attacks, Hit, Death (clamped)" },
          { label: "Speed", value: "Base time-scaled to ground speed" },
        ],
        tags: ["animation", "state-machine"],
      },
      {
        id: "animals",
        name: "Animal Animation",
        icon: "🐾",
        summary: "Self-contained skinned animal GLBs with embedded clips.",
        details:
          "Animals are independent skinned-mesh GLBs that ship their own clips and texture, each driven by its own mixer. Most quadrupeds (Cat, Dog, Pig, Sheep, Horse, Wolf, Raccoon) carry a full set — Idle, Walk, Run, Jump, Death, Headbutt, Idle_Eating; birds (Chicken, Chick) swap Walk for Run/Idle_Peck; exotics (Axolotl, Crocodile, Cheetah, Rhino, Buffalo, Glow Squid, Owl) each ship their own model-specific clips. Critters run an idle↔walk wander loop; the render loop ticks all mixers and skips off-screen critters.",
        properties: [
          { label: "Animals", value: "17 skinned GLBs (domestic, wild, exotic)" },
          { label: "Common clips", value: "Idle, Walk/Run, Death, Headbutt, Eating" },
          { label: "Driver", value: "Per-clone AnimationMixer" },
        ],
        tags: ["animation", "animals"],
      },
      {
        id: "view-play-handoff",
        name: "View ↔ Play Handoff",
        icon: "🎬",
        summary: "Animators reset between modes so poses never leak.",
        details:
          "Entering and exiting Play mode hard-resets each foe's animator to Idle so a clamped death pose from one session never carries into the next or back into the wandering world.",
        properties: [{ label: "Reset", value: "Force Idle on enter/exit Play" }],
        tags: ["animation", "modes"],
      },
    ],
  },
  {
    id: "effects",
    name: "Effects",
    icon: "✨",
    description: "Atmosphere and feedback — sky, time of day, combat juice, and HUD effects.",
    entries: [
      {
        id: "day-night",
        name: "Day / Night Cycle",
        icon: "🌗",
        summary: "An adjustable sky and time-of-day with drifting clouds.",
        details:
          "The engine renders a dynamic sky tied to a time-of-day value the player can change, with drifting clouds and matching lighting. This sets the mood from bright noon to dusk.",
        properties: [
          { label: "Control", value: "Adjustable time of day" },
          { label: "Extras", value: "Drifting clouds, sky gradient" },
        ],
        tags: ["sky", "lighting", "atmosphere"],
      },
      {
        id: "ads-zoom",
        name: "Aim-Down-Sights Zoom",
        icon: "🔭",
        summary: "Holding aim lerps the FOV in with a zoom vignette.",
        details:
          "Aiming the crossbow smoothly narrows the camera FOV and at half look-sensitivity for precise shots, with a vignette and a precise-dot crosshair to sell the zoom.",
        properties: [
          { label: "Base FOV", value: "58°" },
          { label: "Aim FOV", value: "38°" },
          { label: "Sensitivity", value: "Halved while aiming" },
        ],
        tags: ["camera", "ranged", "vfx"],
      },
      {
        id: "boss-telegraph",
        name: "Boss AOE Telegraph",
        icon: "💥",
        summary: "A reused ring mesh telegraphs the boss ground slam.",
        details:
          "Before the boss slams the ground, a ring mesh expands to telegraph the area of effect, giving you a window to dodge out before the hit lands.",
        properties: [{ label: "Cue", value: "Expanding ground ring" }],
        tags: ["boss", "vfx", "combat"],
      },
      {
        id: "combat-feedback",
        name: "Combat Feedback HUD",
        icon: "🩸",
        summary: "Hurt flash, stamina, parry/dodge readiness, and a death screen.",
        details:
          "The combat HUD surfaces a hurt flash on taking damage, the stamina bar, parry/dodge cooldown readiness, the boss health bar, and a death/respawn screen — all fed by a throttled combat-state stream from the engine.",
        properties: [
          { label: "Shows", value: "Hurt flash, stamina, readiness, boss HP, death" },
          { label: "Update", value: "Throttled (~80 ms) combat stream" },
        ],
        tags: ["hud", "combat", "feedback"],
      },
      {
        id: "crosshairs",
        name: "Crosshairs",
        icon: "🎯",
        summary: "A configurable crosshair that adapts to what you're holding.",
        details:
          "Play mode has a crosshair catalog (10 colors, 6 styles). The shape adapts to context — a precise reticle when aiming, a dot for non-weapon items, the chosen style for weapons — while the color follows the player's preference.",
        properties: [
          { label: "Colors", value: "10" },
          { label: "Styles", value: "6" },
          { label: "Context", value: "Aim → precise, item → dot, weapon → chosen" },
        ],
        tags: ["hud", "crosshair", "ui"],
      },
    ],
  },
  {
    id: "entities",
    name: "Entities",
    icon: "🧟",
    description: "The living things in the world — villagers, enemies, wildlife, and the player avatar.",
    entries: [
      {
        id: "villagers",
        name: "Villagers",
        icon: "🧑‍🌾",
        summary: "Friendly humanoids that idle in villages and offer chat/quests.",
        details:
          "Villagers populate village zones, stay on their Idle base in view mode, and back the five AI chat personalities that hand out quests. Beyond the six classic tinted variants, the roster now offers 38 fully-textured medieval character looks from the Voxel Store packs — Village townsfolk (barmaid, butcher, chef, jeweller, pub landlord and more), Farm folk, Knights (archer, captain, champion, commander), Palace royalty (king, queen, prince, princess, guard), Cathedral clergy (priest, monk, nun, crusader), Wizards & witches, and hooded Rangers. Pack characters are self-animated GLBs with their own idle/walk/sit and role clips (bartering, praying, spellcasting, command).",
        properties: [
          { label: "Behavior", value: "Idle in villages" },
          { label: "Role", value: "AI chat + quests" },
          { label: "Looks", value: "6 classic tints + 38 Voxel Store characters (7 medieval packs)" },
        ],
        tags: ["npc", "friendly", "voxel-store"],
      },
      {
        id: "enemies",
        name: "Enemies",
        icon: "🧟",
        summary: "Patrolling zombies and authored foes that hunt the player in Play mode.",
        details:
          "Enemy zones spawn patrolling zombies (above and below ground) that wander in view mode and switch to awareness-driven combat AI in Play mode. Editor NPCs can also be made hostile.",
        properties: [
          { label: "View mode", value: "Patrol wander" },
          { label: "Play mode", value: "Aggro / chase / attack AI" },
        ],
        tags: ["npc", "hostile", "combat"],
      },
      {
        id: "boss",
        name: "Boss",
        icon: "👺",
        summary: "A procedural two-stage boss with a ground-slam AOE.",
        details:
          "A procedural boss spawns for Play mode, enrages below half health, and telegraphs a ground-slam area attack. Authored NPCs can also be designated as a boss in the editor.",
        properties: [
          { label: "Stages", value: "2 (enrage < 50% HP)" },
          { label: "Signature", value: "Telegraphed ground slam" },
        ],
        tags: ["boss", "hostile", "combat"],
      },
      {
        id: "wildlife",
        name: "Wildlife",
        icon: "🐑",
        summary: "Animated animals placed by biome that walk and idle.",
        details:
          "Wildlife roams by biome: villages have pets/livestock, plains graze (now joined by sprinting cheetahs and roaming rhinos), forests hold wolves/raccoons and perched owls, and beaches host basking crocodiles. The Voxel Store Farm pack adds a barnyard set — bull, cow, goat, pig, sheep, duck, goose, corgi, and mouse — each a self-animated GLB in the same wander system. All are skinned GLBs that walk and idle on their own clips and can also be placed from the editor.",
        properties: [
          { label: "Domestic", value: "Cat, Dog, Pig, Sheep, Horse, Chicken, Chick" },
          { label: "Farm pack", value: "Bull, Cow, Goat, Pig, Sheep, Duck, Goose, Corgi, Mouse" },
          { label: "Wild", value: "Wolf, Raccoon, Cheetah, Rhino, Crocodile, Owl" },
          { label: "Behavior", value: "Idle ↔ walk wander within a home radius" },
        ],
        tags: ["animal", "wildlife", "voxel-store"],
      },
      {
        id: "creatures",
        name: "Creatures & Monsters",
        icon: "🐉",
        summary: "A roster of self-animated creature models you can place from the editor.",
        details:
          "A library of standalone animated creature GLBs — each ships its own skeleton and clips and plays its own idle automatically. Drop them anywhere from the editor's NPC palette. The Skeleton Warrior carries a full nine-clip combat set (idle, combat run, heavy attack, block, parry, stunned, death); the End Enforcer is a twelve-phase boss-scale figure; the Iron Golem, Demonic Tusker, Mini Dragon, Ender Dragon, and Dragonkin round out the menagerie with their own animations. They are decorative/authorable and are kept separate from the procedural foe/boss combat system, which uses the shared hero rig.",
        properties: [
          { label: "Roster", value: "Skeleton Warrior, End Enforcer, Iron Golem, Demonic Tusker, Mini Dragon, Ender Dragon, Dragonkin" },
          { label: "Animation", value: "Each self-animates from its own embedded clips" },
          { label: "Placement", value: "Editor NPC palette (authorable)" },
        ],
        tags: ["creature", "monster", "dragon", "editor"],
      },
      {
        id: "player-avatar",
        name: "Player Avatar",
        icon: "🧍",
        summary: "A tinted hero rig shown in third-person that mirrors your actions.",
        details:
          "In third-person Play mode the player is a tinted hero avatar that follows movement, faces its heading (or the aim in lock-on/ADS), and mirrors the combat state with the right locomotion and attack/hit/death poses.",
        properties: [
          { label: "Shown in", value: "Third-person Play mode" },
          { label: "Drives", value: "Locomotion + combat poses" },
        ],
        tags: ["player", "avatar"],
      },
    ],
  },
];

export const definitionCategories: DefCategoryMeta[] = CATEGORIES.map((c) => ({
  id: c.id,
  name: c.name,
  icon: c.icon,
  description: c.description,
  count: c.entries.length,
}));

export const allDefinitions: DefEntry[] = CATEGORIES.flatMap((c) =>
  c.entries.map((e) => ({ ...e, category: c.id })),
);

export function getDefinitionsByCategory(categoryId: string): DefEntry[] | null {
  const cat = CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return null;
  return cat.entries.map((e) => ({ ...e, category: cat.id }));
}
