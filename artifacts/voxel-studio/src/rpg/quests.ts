// ---------------------------------------------------------------------------
// RPG quest registry — data-driven quest chain (talk -> cull -> warlord).
// ---------------------------------------------------------------------------
// Quests are plain data consumed by useRpg. Each quest has a single objective
// (talk to an NPC, or kill N of a creature kind), a reward (XP + items granted
// through the game-ui state), and an optional `next` quest that becomes
// offerable once it completes. Adding a quest is registering data here — no hook
// or engine changes needed. Item ids in rewards must exist in the RPG game-ui
// preset (game-ui/presets.ts) so giveItem can grant them.
// ---------------------------------------------------------------------------

export type QuestObjectiveKind = "talk" | "kill" | "craft" | "chest";

export interface QuestObjective {
  kind: QuestObjectiveKind;
  /** NPC id (talk), creature kind id (kill), recipe id (craft), or "" (chest —
   *  any chest opened counts). */
  target: string;
  count: number;
  label: string;
}

export interface QuestItemReward {
  itemId: string;
  qty: number;
}

export interface QuestReward {
  xp: number;
  items?: QuestItemReward[];
}

export interface QuestDef {
  id: string;
  title: string;
  /** NPC id who offers this quest. */
  giver: string;
  summary: string;
  objective: QuestObjective;
  reward: QuestReward;
  /** Quest unlocked (made offerable) when this one completes. */
  next?: string;
}

export const QUESTS: QuestDef[] = [
  {
    id: "scout",
    title: "Word from the Watch",
    giver: "elder",
    summary: "Speak with Doran the guard to learn what threatens the town.",
    objective: { kind: "talk", target: "guard", count: 1, label: "Speak to the guard" },
    reward: { xp: 25, items: [{ itemId: "gold_coin", qty: 25 }] },
    next: "cull",
  },
  {
    id: "cull",
    title: "Thin the Pack",
    giver: "guard",
    summary: "Stalkers prowl the outskirts. Cull five of them to ease the pressure.",
    objective: { kind: "kill", target: "stalker", count: 5, label: "Stalkers slain" },
    reward: { xp: 70, items: [{ itemId: "health_potion", qty: 2 }, { itemId: "iron_sword", qty: 1 }] },
    next: "warlord",
  },
  {
    id: "warlord",
    title: "End the Raid",
    giver: "elder",
    summary: "The warlord leads the raid. Bring it down and the town is saved.",
    objective: { kind: "kill", target: "boss", count: 1, label: "Warlord defeated" },
    reward: { xp: 200, items: [{ itemId: "iron_plate", qty: 1 }, { itemId: "ruby_ring", qty: 1 }] },
  },
  // --- Raid chain (innkeeper): repel the brutes, then loot their cache -----
  {
    id: "raiders",
    title: "Repel the Raiders",
    giver: "innkeeper",
    summary:
      "Brute raiders are camped past the town gate, scaring off Odette's guests. Drive them off.",
    objective: { kind: "kill", target: "brute", count: 3, label: "Raiders driven off" },
    reward: { xp: 90, items: [{ itemId: "gold_coin", qty: 40 }] },
    next: "cache",
  },
  {
    id: "cache",
    title: "Seek the Raiders' Cache",
    giver: "innkeeper",
    summary:
      "The raiders hid their plunder in a chest beyond the gate. Find the cache and crack it open.",
    objective: { kind: "chest", target: "", count: 1, label: "Cache cracked open" },
    reward: { xp: 60, items: [{ itemId: "health_potion", qty: 2 }] },
  },
  // --- Crafting tutorials: real recipes taught by real teachers ------------
  {
    id: "brew",
    title: "Herbal Lessons",
    giver: "apothecary",
    summary:
      "Silas will teach you brewing: open the Crafting panel and brew a health potion from three Silverleaf.",
    objective: {
      kind: "craft",
      target: "brew_health_potion",
      count: 1,
      label: "Health potion brewed",
    },
    reward: { xp: 40, items: [{ itemId: "herb", qty: 3 }] },
  },
  {
    id: "forge",
    title: "Forge Your Blade",
    giver: "trainer",
    summary:
      "Kessa insists you earn your steel: gather four iron shards from the raiders and forge an iron sword.",
    objective: {
      kind: "craft",
      target: "forge_iron_sword",
      count: 1,
      label: "Iron sword forged",
    },
    reward: { xp: 80, items: [{ itemId: "gold_coin", qty: 30 }] },
  },
];

/** The quest each chain starts from (no prerequisite). */
export const ROOT_QUESTS = QUESTS.filter(
  (q) => !QUESTS.some((o) => o.next === q.id),
).map((q) => q.id);

export function getQuest(id: string): QuestDef | undefined {
  return QUESTS.find((q) => q.id === id);
}

/** XP required to advance FROM the given level to the next. */
export function xpForNext(level: number): number {
  return 100 + Math.max(0, level - 1) * 75;
}

/** Baseline XP granted for defeating an enemy, by creature kind. */
const KILL_XP: Record<string, number> = {
  critter: 3,
  swarmling: 4,
  bird: 4,
  stalker: 12,
  brute: 25,
  boss: 150,
};
const DEFAULT_KILL_XP = 8;

/** XP awarded for a single kill of the given creature kind (always > 0). */
export function killXp(kind: string): number {
  return KILL_XP[kind] ?? DEFAULT_KILL_XP;
}
