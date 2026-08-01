import {
  type EquipSlot,
  type GameUiState,
  type Genre,
  type ItemDef,
  type InvSlot,
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  RARITY_VALUE,
  STATE_VERSION,
} from "./types";
import { CROSSHAIR_COLORS, CROSSHAIR_COUNT } from "./crosshairs";
import type { ThemeId } from "./themes";

// Crosshair controls shared by every genre (the reticle shows in any play mode).
const CROSSHAIR_SETTINGS: GameUiState["settings"] = [
  {
    id: "crosshair",
    label: "Show Crosshair",
    type: "toggle",
    value: 1,
    min: 0,
    max: 1,
    options: [],
  },
  {
    id: "crosshair_style",
    label: "Crosshair Style",
    type: "slider",
    value: 0,
    min: 0,
    max: CROSSHAIR_COUNT - 1,
    options: [],
  },
  {
    id: "crosshair_color",
    label: "Crosshair Color",
    type: "select",
    value: 0,
    min: 0,
    max: CROSSHAIR_COLORS.length - 1,
    options: CROSSHAIR_COLORS.map((c) => c.label),
  },
  {
    id: "crosshair_size",
    label: "Crosshair Size",
    type: "slider",
    value: 24,
    min: 12,
    max: 48,
    options: [],
  },
  {
    id: "crosshair_opacity",
    label: "Crosshair Opacity",
    type: "slider",
    value: 100,
    min: 30,
    max: 100,
    options: [],
  },
];

function emptyInventory(): InvSlot[] {
  return Array.from({ length: INVENTORY_SIZE }, () => ({
    itemId: null,
    qty: 0,
  }));
}

function emptyHotbar(): (string | null)[] {
  return Array.from({ length: HOTBAR_SIZE }, () => null);
}

function item(partial: Partial<ItemDef> & Pick<ItemDef, "id" | "name">): ItemDef {
  const def: ItemDef = {
    icon: "box",
    color: "#9aa3ad",
    slot: null,
    stackable: true,
    maxStack: 64,
    rarity: "common",
    description: "",
    stats: {},
    value: 0,
    ...partial,
  };
  // Items that didn't declare a value adopt the rarity baseline so vendors can
  // price them without per-item bookkeeping.
  if (!def.value) def.value = RARITY_VALUE[def.rarity];
  return def;
}

// Distribute a list of starter items into the inventory grid.
function fill(items: { id: string; qty: number }[]): InvSlot[] {
  const inv = emptyInventory();
  items.forEach((it, i) => {
    if (i < inv.length) inv[i] = { itemId: it.id, qty: it.qty };
  });
  return inv;
}

interface PresetSpec {
  title: string;
  accent: string;
  equipSlots: EquipSlot[];
  items: ItemDef[];
  inventory: { id: string; qty: number }[];
  hotbar: (string | null)[];
  equipment: Partial<Record<EquipSlot, string | null>>;
  hud: GameUiState["hud"];
  menus: GameUiState["menus"];
  settings: GameUiState["settings"];
  resources: GameUiState["resources"];
}

function pauseMenu(): GameUiState["menus"][number] {
  return {
    id: "pause",
    kind: "pause",
    name: "Paused",
    buttons: [
      { id: "resume", label: "Resume" },
      { id: "settings", label: "Settings" },
      { id: "quit", label: "Quit to Edit" },
    ],
  };
}

const COMMON_SETTINGS: GameUiState["settings"] = [
  {
    id: "sensitivity",
    label: "Look Sensitivity",
    type: "slider",
    value: 5,
    min: 1,
    max: 10,
    options: [],
  },
  {
    id: "invert_y",
    label: "Invert Vertical Look",
    type: "toggle",
    value: 0,
    min: 0,
    max: 1,
    options: [],
  },
  {
    id: "difficulty",
    label: "Difficulty",
    type: "select",
    value: 1,
    min: 0,
    max: 2,
    options: ["Casual", "Normal", "Hard"],
  },
  // Over-the-shoulder (third-person) camera feel. Shoulder side can also be
  // flipped on the fly with B; distance/offset tune the "shoulder surf" framing.
  {
    id: "tp_shoulder_side",
    label: "Camera Shoulder",
    type: "select",
    value: 0,
    min: 0,
    max: 1,
    options: ["Right", "Left"],
  },
  {
    id: "tp_distance",
    label: "3rd-Person Distance",
    type: "slider",
    value: 3,
    min: 2,
    max: 6,
    options: [],
  },
  {
    id: "tp_shoulder",
    label: "Shoulder Offset",
    type: "slider",
    value: 7,
    min: 0,
    max: 14,
    options: [],
  },
  // Shoulder-swap duration in hundredths of a second (0 = instant snap, 40 = 0.4s).
  {
    id: "tp_swap_speed",
    label: "Shoulder Swap Time",
    type: "slider",
    value: 20,
    min: 0,
    max: 40,
    options: [],
  },
  ...CROSSHAIR_SETTINGS,
];

// FPS play adds shooter-specific controls on top of the common look settings.
const FPS_SETTINGS: GameUiState["settings"] = [
  ...COMMON_SETTINGS,
  {
    id: "ads_sensitivity",
    label: "ADS Sensitivity",
    type: "slider",
    value: 6,
    min: 1,
    max: 10,
    options: [],
  },
  {
    id: "fov",
    label: "Field of View",
    type: "slider",
    value: 72,
    min: 60,
    max: 100,
    options: [],
  },
  {
    id: "ads_mode",
    label: "Aim Down Sights",
    type: "select",
    value: 0,
    min: 0,
    max: 1,
    options: ["Hold", "Toggle"],
  },
  {
    id: "auto_reload",
    label: "Auto Reload",
    type: "toggle",
    value: 1,
    min: 0,
    max: 1,
    options: [],
  },
];

const PRESETS: Record<Genre, PresetSpec> = {
  sandbox: {
    title: "VoxelForge Sandbox",
    accent: "#5fa24b",
    equipSlots: ["mainhand", "offhand", "accessory"],
    items: [
      item({ id: "grass_block", name: "Grass Block", icon: "leaf", color: "#5fa24b" }),
      item({ id: "stone_block", name: "Stone Block", icon: "ore", color: "#737d8c" }),
      item({ id: "wood_block", name: "Wood Block", icon: "wood", color: "#7a5230" }),
      item({ id: "torch", name: "Torch", icon: "flame", color: "#ff8c1a" }),
      item({
        id: "wood_pickaxe",
        name: "Wooden Pickaxe",
        icon: "pickaxe",
        color: "#7a5230",
        slot: "mainhand",
        stackable: false,
        maxStack: 1,
        rarity: "common",
        description: "Mines blocks a little faster.",
        stats: { mining: 2 },
      }),
    ],
    inventory: [
      { id: "grass_block", qty: 64 },
      { id: "stone_block", qty: 64 },
      { id: "wood_block", qty: 32 },
      { id: "torch", qty: 16 },
    ],
    hotbar: ["grass_block", "stone_block", "wood_block", "torch", "wood_pickaxe", null, null, null, null],
    equipment: { mainhand: "wood_pickaxe" },
    hud: [
      { id: "health", type: "bar", label: "Health", bind: "health", color: "#e5484d", position: "bottom-left", value: 100, max: 100 },
      { id: "blocks", type: "counter", label: "Blocks", bind: "blockCount", color: "#5fa24b", position: "top-left", value: 0, max: 0 },
      { id: "score", type: "counter", label: "Score", bind: "score", color: "#4a9eff", position: "top-right", value: 0, max: 0 },
      { id: "targets", type: "counter", label: "Targets", bind: "targets", color: "#caa24b", position: "top-right", value: 0, max: 0 },
      { id: "ammo", type: "counter", label: "Ammo", bind: "ammo", color: "#f2b03d", position: "bottom-right", value: 30, max: 30 },
      { id: "hotbar", type: "hotbar", label: "Hotbar", bind: null, color: "#5fa24b", position: "bottom-center", value: 0, max: 0 },
    ],
    menus: [pauseMenu()],
    settings: COMMON_SETTINGS,
    resources: [],
  },
  fps: {
    title: "Voxel Strike",
    accent: "#ff5a3c",
    equipSlots: ["mainhand", "offhand", "head", "chest"],
    items: [
      item({
        id: "rifle",
        name: "Assault Rifle",
        icon: "target",
        color: "#9aa3ad",
        slot: "mainhand",
        stackable: false,
        maxStack: 1,
        rarity: "rare",
        description: "Reliable automatic weapon.",
        stats: { damage: 25, ammo: 30 },
      }),
      item({
        id: "pistol",
        name: "Sidearm",
        icon: "bolt",
        color: "#c9ad6a",
        slot: "offhand",
        stackable: false,
        maxStack: 1,
        rarity: "uncommon",
        description: "Backup pistol.",
        stats: { damage: 12 },
      }),
      item({ id: "ammo_box", name: "Ammo Box", icon: "bomb", color: "#e0552b", description: "Refills ammunition." }),
      item({ id: "medkit", name: "Medkit", icon: "heart", color: "#e5484d", description: "Restores 60 health.", stats: { heal: 60 }, triggers: [{ event: "onUse", effect: "heal", color: 0x4ade80 }] }),
      item({
        id: "helmet",
        name: "Combat Helmet",
        icon: "helmet",
        color: "#4a5160",
        slot: "head",
        stackable: false,
        maxStack: 1,
        rarity: "uncommon",
        stats: { armor: 10 },
      }),
    ],
    inventory: [
      { id: "ammo_box", qty: 5 },
      { id: "medkit", qty: 3 },
    ],
    hotbar: ["rifle", "pistol", "medkit", "ammo_box", null, null, null, null, null],
    equipment: { mainhand: "rifle", offhand: "pistol", head: "helmet" },
    hud: [
      { id: "health", type: "bar", label: "Health", bind: "health", color: "#e5484d", position: "bottom-left", value: 100, max: 100 },
      { id: "score", type: "counter", label: "Score", bind: "score", color: "#4a9eff", position: "top-right", value: 0, max: 0 },
      { id: "targets", type: "counter", label: "Targets", bind: "targets", color: "#ff5a3c", position: "top-left", value: 0, max: 0 },
    ],
    menus: [pauseMenu()],
    settings: FPS_SETTINGS,
    resources: [],
  },
  rpg: {
    title: "Voxel Quest",
    accent: "#b06bf0",
    equipSlots: ["head", "chest", "back", "legs", "feet", "mainhand", "offhand", "hands", "accessory"],
    items: [
      item({
        id: "iron_sword",
        name: "Iron Sword",
        icon: "sword",
        color: "#9aa3ad",
        slot: "mainhand",
        stackable: false,
        maxStack: 1,
        rarity: "uncommon",
        description: "A dependable blade.",
        stats: { attack: 12 },
      }),
      item({
        id: "oak_shield",
        name: "Oak Shield",
        icon: "shield",
        color: "#7a5230",
        slot: "offhand",
        stackable: false,
        maxStack: 1,
        rarity: "common",
        stats: { defense: 8 },
      }),
      item({
        id: "leather_cap",
        name: "Leather Cap",
        icon: "helmet",
        color: "#8a5a34",
        slot: "head",
        stackable: false,
        maxStack: 1,
        stats: { defense: 4 },
      }),
      item({
        id: "voxel_helmet",
        name: "Grudge Helm",
        icon: "helmet",
        color: "#e0a92e",
        slot: "head",
        stackable: false,
        maxStack: 1,
        rarity: "epic",
        description: "The horned gold helm of the Grudge. Worn by the recruit.",
        stats: { defense: 18, health: 15 },
      }),
      item({
        id: "voxel_wings",
        name: "Wings of the Grudge",
        icon: "feather",
        color: "#8fb7e8",
        slot: "back",
        stackable: false,
        maxStack: 1,
        rarity: "legendary",
        description: "Feathered wings that flare from the back and never stop beating.",
        stats: { defense: 2 },
      }),
      item({
        id: "iron_plate",
        name: "Iron Plate",
        icon: "armor",
        color: "#9aa3ad",
        slot: "chest",
        stackable: false,
        maxStack: 1,
        rarity: "rare",
        stats: { defense: 16, health: 20 },
      }),
      item({
        id: "ruby_ring",
        name: "Ruby Ring",
        icon: "ring",
        color: "#e5484d",
        slot: "accessory",
        stackable: false,
        maxStack: 1,
        rarity: "epic",
        stats: { attack: 6, mana: 25 },
      }),
      item({ id: "health_potion", name: "Health Potion", icon: "potion", color: "#e5484d", description: "Restores 50 health.", value: 18, stats: { heal: 50 }, triggers: [{ event: "onUse", effect: "heal", color: 0x4ade80 }] }),
      item({ id: "gold_coin", name: "Gold", icon: "coin", color: "#f2c14e", value: 1 }),
      // Crafting materials for the tutorial quests: Silverleaf brews potions at
      // the apothecary's lesson, iron shards (raider drops) forge a blade.
      item({ id: "herb", name: "Silverleaf", icon: "leaf", color: "#8fd18a", description: "A fragrant herb. Three brew a health potion.", value: 4 }),
      item({ id: "iron_shard", name: "Iron Shard", icon: "ore", color: "#9aa3ad", description: "Scrap iron from the raiders. Four forge a sword.", value: 6 }),
      // Frontier wildlife harvest + field medicine (see engine/rpg/loot.ts):
      // deer drop venison + leather, bees drop honey, medkits drop rarely.
      item({ id: "raw_meat", name: "Venison", icon: "meat", color: "#c96f5a", description: "Fresh game meat. Restores 20 health.", value: 8, stats: { heal: 20 }, triggers: [{ event: "onUse", effect: "heal", color: 0x4ade80 }] }),
      item({ id: "leather", name: "Leather", icon: "leather", color: "#8a5a34", description: "Supple hide from wild game. Prized by tanners.", value: 10 }),
      item({ id: "honey", name: "Honey", icon: "flask", color: "#f0b429", description: "A golden jar of wild honey. Restores 15 health.", value: 12, stats: { heal: 15 }, triggers: [{ event: "onUse", effect: "heal", color: 0x4ade80 }] }),
      item({ id: "medkit", name: "Medical Kit", icon: "heart", color: "#e5484d", description: "A field medical kit. Restores 100 health.", value: 40, stats: { heal: 100 }, triggers: [{ event: "onUse", effect: "heal", color: 0x4ade80 }] }),
      // GLB hats — equipping them attaches the real 3D model to the avatar's
      // head bone (see HEADGEAR_BY_ITEM in pages/Studio.tsx).
      item({ id: "royal_crown", name: "Royal Crown", icon: "crown", color: "#f2c14e", slot: "head", stackable: false, maxStack: 1, rarity: "epic", description: "A golden crown fit for frontier royalty.", stats: { defense: 2 }, value: 60 }),
      item({ id: "top_hat", name: "Top Hat", icon: "helmet", color: "#3b3b46", slot: "head", stackable: false, maxStack: 1, rarity: "rare", description: "A dapper black top hat. Pure class.", stats: { defense: 1 }, value: 25 }),
    ],
    inventory: [
      { id: "health_potion", qty: 5 },
      { id: "gold_coin", qty: 120 },
      { id: "royal_crown", qty: 1 },
      { id: "top_hat", qty: 1 },
      { id: "leather_cap", qty: 1 },
      { id: "voxel_wings", qty: 1 },
      { id: "herb", qty: 3 },
    ],
    hotbar: ["iron_sword", "oak_shield", "health_potion", null, null, null, null, null, null],
    equipment: {
      mainhand: "iron_sword",
      offhand: "oak_shield",
      head: "voxel_helmet",
      chest: "iron_plate",
      accessory: "ruby_ring",
    },
    hud: [
      { id: "health", type: "bar", label: "Health", bind: "health", color: "#e5484d", position: "top-left", value: 100, max: 100 },
      { id: "mana", type: "bar", label: "Mana", bind: "resource:mana", color: "#5b8def", position: "top-left", value: 50, max: 50 },
      { id: "xp", type: "bar", label: "XP", bind: "resource:xp", color: "#b06bf0", position: "bottom-center", value: 0, max: 100 },
      { id: "gold", type: "counter", label: "Gold", bind: null, color: "#f2c14e", position: "top-right", value: 120, max: 0 },
    ],
    menus: [
      pauseMenu(),
      {
        id: "main",
        kind: "main",
        name: "Voxel Quest",
        buttons: [
          { id: "new", label: "New Adventure" },
          { id: "continue", label: "Continue" },
          { id: "settings", label: "Settings" },
        ],
      },
    ],
    settings: COMMON_SETTINGS,
    resources: [
      { key: "mana", label: "Mana", value: 50, max: 50, color: "#5b8def" },
      { key: "xp", label: "Experience", value: 0, max: 100, color: "#b06bf0" },
    ],
  },
  survival: {
    title: "Voxel Wilds",
    accent: "#caa24b",
    equipSlots: ["head", "chest", "mainhand", "offhand"],
    items: [
      item({ id: "berries", name: "Wild Berries", icon: "apple", color: "#b5326b", description: "Restores 20 hunger.", stats: { hunger: 20 }, triggers: [{ event: "onUse", effect: "burst", color: 0xb5326b }] }),
      item({ id: "cooked_meat", name: "Cooked Meat", icon: "drumstick", color: "#a8421f", description: "Restores 45 hunger.", stats: { hunger: 45 }, triggers: [{ event: "onUse", effect: "burst", color: 0xa8421f }] }),
      item({ id: "water_flask", name: "Water Flask", icon: "flask", color: "#2d7fc4", description: "Restores 40 thirst.", stats: { thirst: 40 }, triggers: [{ event: "onUse", effect: "burst", color: 0x2d7fc4 }] }),
      item({ id: "wood", name: "Wood", icon: "wood", color: "#7a5230" }),
      item({ id: "stone", name: "Stone", icon: "ore", color: "#737d8c" }),
      item({
        id: "stone_axe",
        name: "Stone Axe",
        icon: "axe",
        color: "#737d8c",
        slot: "mainhand",
        stackable: false,
        maxStack: 1,
        stats: { attack: 6, gather: 3 },
      }),
    ],
    inventory: [
      { id: "berries", qty: 8 },
      { id: "water_flask", qty: 2 },
      { id: "wood", qty: 12 },
      { id: "stone", qty: 9 },
    ],
    hotbar: ["stone_axe", "berries", "water_flask", "wood", "stone", null, null, null, null],
    equipment: { mainhand: "stone_axe" },
    hud: [
      { id: "health", type: "bar", label: "Health", bind: "health", color: "#e5484d", position: "top-left", value: 100, max: 100 },
      { id: "hunger", type: "bar", label: "Hunger", bind: "resource:hunger", color: "#caa24b", position: "top-left", value: 80, max: 100 },
      { id: "thirst", type: "bar", label: "Thirst", bind: "resource:thirst", color: "#2d7fc4", position: "top-left", value: 70, max: 100 },
      { id: "hotbar", type: "hotbar", label: "Hotbar", bind: null, color: "#caa24b", position: "bottom-center", value: 0, max: 0 },
    ],
    menus: [pauseMenu()],
    settings: COMMON_SETTINGS,
    resources: [
      { key: "hunger", label: "Hunger", value: 80, max: 100, color: "#caa24b" },
      { key: "thirst", label: "Thirst", value: 70, max: 100, color: "#2d7fc4" },
    ],
  },
  magic: {
    title: "Arcane Voxels",
    accent: "#7c5cff",
    equipSlots: ["head", "chest", "mainhand", "accessory"],
    items: [
      item({
        id: "apprentice_staff",
        name: "Apprentice Staff",
        icon: "staff",
        color: "#7c5cff",
        slot: "mainhand",
        stackable: false,
        maxStack: 1,
        rarity: "rare",
        description: "Channels arcane energy.",
        stats: { spellpower: 14, mana: 20 },
      }),
      item({
        id: "wizard_hat",
        name: "Wizard Hat",
        icon: "crown",
        color: "#5b3da8",
        slot: "head",
        stackable: false,
        maxStack: 1,
        stats: { spellpower: 5, mana: 15 },
      }),
      item({
        id: "arcane_robe",
        name: "Arcane Robe",
        icon: "armor",
        color: "#6a3d9a",
        slot: "chest",
        stackable: false,
        maxStack: 1,
        rarity: "epic",
        stats: { spellpower: 10, mana: 40 },
      }),
      item({ id: "mana_crystal", name: "Mana Crystal", icon: "gem", color: "#5b8def", description: "Restores 30 mana.", stats: { mana: 30 }, triggers: [{ event: "onUse", effect: "burst", color: 0x5b8def }] }),
      item({ id: "fire_scroll", name: "Scroll of Flame", icon: "scroll", color: "#e0552b", description: "Casts a fireball.", triggers: [{ event: "onUse", effect: "fireball", color: 0xe0552b }] }),
    ],
    inventory: [
      { id: "mana_crystal", qty: 6 },
      { id: "fire_scroll", qty: 3 },
    ],
    hotbar: ["apprentice_staff", "fire_scroll", "mana_crystal", null, null, null, null, null, null],
    equipment: { mainhand: "apprentice_staff", head: "wizard_hat", chest: "arcane_robe" },
    hud: [
      { id: "health", type: "bar", label: "Health", bind: "health", color: "#e5484d", position: "bottom-left", value: 100, max: 100 },
      { id: "mana", type: "bar", label: "Mana", bind: "resource:mana", color: "#7c5cff", position: "bottom-left", value: 100, max: 100 },
      { id: "spells", type: "hotbar", label: "Spells", bind: null, color: "#7c5cff", position: "bottom-center", value: 0, max: 0 },
    ],
    menus: [pauseMenu()],
    settings: COMMON_SETTINGS,
    resources: [{ key: "mana", label: "Mana", value: 100, max: 100, color: "#7c5cff" }],
  },
  crafting: {
    title: "Voxel Forge",
    accent: "#d98a2b",
    equipSlots: ["mainhand", "hands", "accessory"],
    items: [
      item({ id: "iron_ore", name: "Iron Ore", icon: "ore", color: "#9aa3ad" }),
      item({ id: "iron_ingot", name: "Iron Ingot", icon: "coin", color: "#c4ccd4" }),
      item({ id: "plank", name: "Plank", icon: "wood", color: "#a8794a" }),
      item({ id: "gear", name: "Gear", icon: "sparkles", color: "#caa24b" }),
      item({
        id: "smith_hammer",
        name: "Smithing Hammer",
        icon: "hammer",
        color: "#9aa3ad",
        slot: "mainhand",
        stackable: false,
        maxStack: 1,
        rarity: "uncommon",
        stats: { crafting: 10 },
      }),
      item({
        id: "work_gloves",
        name: "Work Gloves",
        icon: "gloves",
        color: "#7a5230",
        slot: "hands",
        stackable: false,
        maxStack: 1,
        stats: { crafting: 4 },
      }),
    ],
    inventory: [
      { id: "iron_ore", qty: 16 },
      { id: "iron_ingot", qty: 8 },
      { id: "plank", qty: 24 },
      { id: "gear", qty: 4 },
    ],
    hotbar: ["smith_hammer", "iron_ingot", "plank", "gear", null, null, null, null, null],
    equipment: { mainhand: "smith_hammer", hands: "work_gloves" },
    hud: [
      { id: "health", type: "bar", label: "Health", bind: "health", color: "#e5484d", position: "top-left", value: 100, max: 100 },
      { id: "materials", type: "counter", label: "Blocks", bind: "blockCount", color: "#d98a2b", position: "top-right", value: 0, max: 0 },
      { id: "hotbar", type: "hotbar", label: "Materials", bind: null, color: "#d98a2b", position: "bottom-center", value: 0, max: 0 },
    ],
    menus: [pauseMenu()],
    settings: COMMON_SETTINGS,
    resources: [],
  },
  timing: {
    title: "Voxel Rhythm",
    accent: "#00e0c6",
    equipSlots: ["mainhand", "accessory"],
    items: [
      item({
        id: "twin_blades",
        name: "Twin Blades",
        icon: "dagger",
        color: "#00e0c6",
        slot: "mainhand",
        stackable: false,
        maxStack: 1,
        rarity: "epic",
        description: "Reward precise timing with extra hits.",
        stats: { attack: 9, combo: 5 },
      }),
      item({
        id: "focus_band",
        name: "Focus Band",
        icon: "star",
        color: "#f2b03d",
        slot: "accessory",
        stackable: false,
        maxStack: 1,
        stats: { combo: 8 },
      }),
      item({ id: "energy_drink", name: "Energy Drink", icon: "flask", color: "#00e0c6", description: "Refills 50 combo.", stats: { combo: 50 }, triggers: [{ event: "onUse", effect: "burst", color: 0x00e0c6 }] }),
    ],
    inventory: [{ id: "energy_drink", qty: 4 }],
    hotbar: ["twin_blades", "energy_drink", null, null, null, null, null, null, null],
    equipment: { mainhand: "twin_blades", accessory: "focus_band" },
    hud: [
      { id: "health", type: "bar", label: "Health", bind: "health", color: "#e5484d", position: "top-left", value: 100, max: 100 },
      { id: "combo", type: "bar", label: "Combo", bind: "resource:combo", color: "#00e0c6", position: "top-center", value: 0, max: 100 },
      { id: "score", type: "counter", label: "Score", bind: "score", color: "#f2b03d", position: "top-right", value: 0, max: 0 },
      { id: "timer", type: "timer", label: "Time", bind: null, color: "#00e0c6", position: "bottom-right", value: 0, max: 0 },
    ],
    menus: [pauseMenu()],
    settings: COMMON_SETTINGS,
    resources: [{ key: "combo", label: "Combo Meter", value: 0, max: 100, color: "#00e0c6" }],
  },
};

const GENRE_THEME: Record<Genre, ThemeId> = {
  sandbox: "studio",
  fps: "tactical",
  rpg: "rpg",
  survival: "fantasy",
  magic: "fantasy",
  crafting: "studio",
  timing: "cyberpunk",
};

export function genrePreset(genre: Genre): GameUiState {
  const spec = PRESETS[genre];
  return {
    version: STATE_VERSION,
    genre,
    title: spec.title,
    accent: spec.accent,
    theme: GENRE_THEME[genre],
    level: 1,
    items: spec.items.map((i) => ({ ...i, stats: { ...i.stats } })),
    inventory: fill(spec.inventory),
    hotbar: [...spec.hotbar],
    equipment: { ...spec.equipment },
    equipSlots: [...spec.equipSlots],
    hud: spec.hud.map((h) => ({ ...h })),
    menus: spec.menus.map((m) => ({ ...m, buttons: m.buttons.map((b) => ({ ...b })) })),
    settings: spec.settings.map((s) => ({ ...s, options: [...s.options] })),
    resources: spec.resources.map((r) => ({ ...r })),
  };
}

export function defaultGameUi(): GameUiState {
  return genrePreset("sandbox");
}
