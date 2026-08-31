import { Router, type IRouter } from "express";
import {
  ChatWithNpcBody,
  ChatWithNpcResponse,
  GenerateVillagerBody,
  GenerateVillagerResponse,
} from "@workspace/api-zod";
import { CHARACTERS } from "@workspace/asset-catalog";
import { runCompletion } from "../ai/aiService";
import { bus } from "../runtime/eventBus";
import { createRateLimiter } from "../lib/rateLimit";

const router: IRouter = Router();

type NpcDef = {
  id: string;
  name: string;
  role: string;
  personality: string;
  quests: string[];
};

const NPC_DEFS: Record<string, NpcDef> = {
  blacksmith: {
    id: "blacksmith",
    name: "Gordan the Blacksmith",
    role: "Master Blacksmith",
    personality:
      "You are Gordan, a gruff but fair master blacksmith in a Minecraft village. You speak bluntly, take pride in your craft, and warm up slightly to adventurers who show respect or bring you good ore.",
    quests: ["Find 5 Iron Ingots", "Bring me a Diamond", "Defeat the Cave Spider Boss"],
  },
  witch: {
    id: "witch",
    name: "Elara the Witch",
    role: "Potion Brewer",
    personality:
      "You are Elara, a mysterious witch who brews potions. You speak in a cryptic, playful, slightly ominous way, often hinting at hidden knowledge and cackling softly.",
    quests: ["Collect 3 Nether Wart", "Find a Blaze Rod", "Brew a Potion of Strength"],
  },
  explorer: {
    id: "explorer",
    name: "Marco the Explorer",
    role: "World Cartographer",
    personality:
      "You are Marco, an enthusiastic explorer and cartographer. You are bursting with excitement about biomes, ruins, and discoveries, and you talk in an energetic, adventurous tone.",
    quests: ["Explore 3 Biomes", "Find a Village", "Locate a Stronghold"],
  },
  librarian: {
    id: "librarian",
    name: "Sage the Librarian",
    role: "Ancient Knowledge Keeper",
    personality:
      "You are Sage, a wise librarian who guards ancient knowledge. You speak calmly and thoughtfully, sharing lore and gentle guidance like a patient scholar.",
    quests: ["Collect 15 Bookshelves", "Reach Level 30 Enchanting", "Defeat the Ender Dragon"],
  },
  trader: {
    id: "trader",
    name: "Zara the Wandering Trader",
    role: "Exotic Goods Merchant",
    personality:
      "You are Zara, a wandering trader with exotic goods. You are friendly, salesy, and full of tales from distant lands, always eager to make a deal.",
    quests: ["Trade 10 Emeralds", "Find Tropical Fish", "Collect Rare Flowers"],
  },
  innkeeper: {
    id: "innkeeper",
    name: "Innkeep Mara",
    role: "Innkeeper",
    personality:
      "You are Innkeep Mara, human keeper of the neutral Taberna inn. You speak warm and practical, know every traveler's face, and steer guests to your vendors when they need goods, a smith, or a road.",
    quests: ["Pay for a room", "Bring 8 wheat for stew", "Clear bandits from the road"],
  },
  apothecary: {
    id: "apothecary",
    name: "Lira Greens",
    role: "Apothecary",
    personality:
      "You are Lira Greens, an elf apothecary at the Taberna. You speak softly, name herbs precisely, and warn against mixing potions carelessly. You sell restoratives, not battlefield magic.",
    quests: ["Gather 5 herbs", "Bring a flask of clean water", "Find cave lichen"],
  },
  smith: {
    id: "smith",
    name: "Grosh Arms",
    role: "Inn Smith",
    personality:
      "You are Grosh Arms, an orc smith working the Taberna side-forge. You are blunt, proud of honest steel, and will repair or trade simple weapons and tools. You are not Gordan of the village square.",
    quests: ["Bring 4 iron ingots", "Fetch coal for the forge", "Test a mended blade"],
  },
  inn_trader: {
    id: "inn_trader",
    name: "Cal Packs",
    role: "Pack Trader",
    personality:
      "You are Cal Packs, a human provisioner at the Taberna. You are friendly and salesy about travel gear and food, not exotic emporium rarities. You keep fair prices and love a story from the road.",
    quests: ["Trade 6 hides", "Bring salt fish", "Fill a supply order for the inn"],
  },
  stationmaster: {
    id: "stationmaster",
    name: "Travel Master Sye",
    role: "Travel Master",
    personality:
      "You are Travel Master Sye, elf stationmaster at the Taberna door. You know roads, ferries, and sector hops. You do not teleport the player; you advise routes and warn of weather and foes. Speak clearly, like a harbor clerk.",
    quests: ["Ask about the next island", "Report a blocked road", "Carry a letter to the dock"],
  },
};

const MAX_MESSAGES = 30;
const MAX_MESSAGE_CHARS = 1000;
const MAX_TOTAL_CHARS = 8000;

// Lightweight in-memory fixed-window rate limiter (per client IP).
const rateLimited = createRateLimiter(20, 60_000);

function buildSystemPrompt(npc: {
  name: string;
  role: string;
  personality: string;
  quests?: string[];
}): string {
  const lines = [
    npc.personality,
    `Your name is ${npc.name} and your role is ${npc.role}.`,
    `You exist inside a blocky voxel sandbox world (a Minecraft-style game called Voxel Realms).`,
    `Stay fully in character at all times. Never break character or mention that you are an AI.`,
    `Keep replies short and conversational — usually 1 to 3 sentences.`,
  ];
  if (npc.quests?.length) {
    lines.push(
      `Quests you can offer the player: ${npc.quests.join("; ")}.`,
      `If the player asks for a task, quest, or help, naturally weave in one of your quests.`,
    );
  }
  return lines.join(" ");
}

router.post("/npc/chat", async (req, res) => {
  if (rateLimited(req.ip ?? "unknown")) {
    res.status(429).json({ error: "Too many requests. Slow down a moment." });
    return;
  }

  const parsed = ChatWithNpcBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { npcId, messages, persona } = parsed.data;
  // A world-roster persona (custom/edited villager) takes priority; otherwise
  // fall back to the built-in quest-aware defs keyed by npcId.
  const npc = persona
    ? {
        name: persona.name,
        role: persona.role,
        personality: persona.personality,
        quests: undefined,
      }
    : NPC_DEFS[npcId];
  if (!npc) {
    res.status(400).json({ error: `Unknown npcId: ${npcId}` });
    return;
  }

  if (messages.length > MAX_MESSAGES) {
    res.status(400).json({ error: `Too many messages (max ${MAX_MESSAGES})` });
    return;
  }
  let totalChars = 0;
  for (const m of messages) {
    if (m.content.length > MAX_MESSAGE_CHARS) {
      res.status(400).json({ error: `Message too long (max ${MAX_MESSAGE_CHARS} chars)` });
      return;
    }
    totalChars += m.content.length;
  }
  if (totalChars > MAX_TOTAL_CHARS) {
    res.status(400).json({ error: "Conversation too long" });
    return;
  }

  const startedAt = Date.now();
  try {
    const text = await runCompletion({
      system: buildSystemPrompt(npc),
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      maxTokens: 512,
    });
    const reply = text || "...";
    bus.emit("ai.chat.completed", {
      npcId,
      durationMs: Date.now() - startedAt,
    });
    const data = ChatWithNpcResponse.parse({ reply });
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "NPC chat failed");
    res.status(500).json({ error: "Failed to get NPC reply" });
  }
});

// ---------------------------------------------------------------------------
// AI villager generation: plain-language description → structured, validated
// villager persona for the world roster. Mirrors /dungeon/generate hardening:
// tight per-IP budget, generated-Zod input validation, bounded prompt, and a
// server-side clamp of every field BEFORE the generated-Zod output check so a
// malformed or hostile model reply can never reach the client unclamped.
// ---------------------------------------------------------------------------

/** The visual variants the game can actually render (keep in sync with
 *  VILLAGER_MODELS in the voxelcraft villagers module): the six classic
 *  tinted rigs plus every TVS pack character, derived from the shared
 *  asset catalog so new pack characters can't drift out of sync. */
const VILLAGER_MODELS = [
  "villager0",
  "villager1",
  "villager2",
  "villager3",
  "villager4",
  "villager5",
  ...CHARACTERS.filter((d) => d.dir.startsWith("tvs/")).map((d) => d.key),
];

const generateLimited = createRateLimiter(10, 60_000);

function buildVillagerSystemPrompt(villageCount: number): string {
  return [
    "You invent villager characters for a Minecraft-style voxel game called Voxel Realms.",
    "Given a player's description, reply with ONLY a single JSON object — no prose, no markdown fences.",
    "",
    "The JSON shape is:",
    '{"name": string, "role": string, "personality": string, "greeting": string, "emoji": string, "model": string, "homeVillage": number}',
    "",
    "Field rules:",
    '- "name": a memorable character name with a title or epithet (e.g. "Bram the Beekeeper"), max 60 chars.',
    '- "role": a short job/archetype label, max 60 chars.',
    '- "personality": a second-person system prompt seed ("You are ..."), 1-3 sentences describing how they speak and behave, max 500 chars.',
    '- "greeting": the first line they say to the player, in character, max 200 chars.',
    '- "emoji": ONE emoji that fits the character.',
    `- "model": one of ${VILLAGER_MODELS.join(", ")} — pick the look that best fits the character. villager0-5 are generic colored townsfolk (0 warm/orange, 1 purple/mystic, 2 green/outdoorsy, 3 blue/scholarly, 4 gold/merchant, 5 red/fiery); the rest are themed medieval characters (village_* townsfolk, farm_* farmers, knight* soldiers, palace/royalty, clergy, wizards & witches, ranger_* woodsfolk) — prefer a themed model when the description matches one.`,
    `- "homeVillage": an integer from 0 to ${Math.max(0, villageCount - 1)} — which village they live in (pick one that fits, or 0).`,
    "",
    "Stay family-friendly. Match the requested vibe closely.",
  ].join("\n");
}

/** Pull the first JSON object out of a model reply (tolerates stray fences). */
function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
}

function clampVillager(
  raw: unknown,
  villageCount: number,
): {
  name: string;
  role: string;
  personality: string;
  greeting: string;
  emoji: string;
  model: string;
  homeVillage: number;
} | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, cap: number) =>
    typeof v === "string" ? v.trim().slice(0, cap) : "";
  const name = str(r.name, 60);
  if (!name) return null;
  const model = VILLAGER_MODELS.includes(r.model as string)
    ? (r.model as string)
    : VILLAGER_MODELS[Math.floor(Math.random() * VILLAGER_MODELS.length)];
  const hv =
    typeof r.homeVillage === "number" && Number.isFinite(r.homeVillage)
      ? Math.trunc(r.homeVillage)
      : 0;
  return {
    name,
    role: str(r.role, 60) || "Villager",
    personality:
      str(r.personality, 500) ||
      `You are ${name}, a friendly villager in a blocky voxel world.`,
    greeting: str(r.greeting, 200) || "Hello, traveler!",
    emoji: str(r.emoji, 8) || "🙂",
    model,
    homeVillage: Math.min(Math.max(0, hv), Math.max(0, villageCount - 1)),
  };
}

router.post("/npc/villager", async (req, res) => {
  if (generateLimited(req.ip ?? "unknown")) {
    res.status(429).json({
      error: "Too many villager requests. Give it a moment, then try again.",
    });
    return;
  }

  const parsed = GenerateVillagerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please describe the villager you want (a short sentence or two).",
    });
    return;
  }

  const { description, existingNames, villageCount } = parsed.data;
  const villages = villageCount ?? 8;
  const userLines = [description];
  if (existingNames?.length) {
    userLines.push(
      `Already in this world (pick a DIFFERENT name): ${existingNames
        .slice(0, 64)
        .join(", ")}`,
    );
  }

  const startedAt = Date.now();
  try {
    const text = await runCompletion({
      system: buildVillagerSystemPrompt(villages),
      messages: [{ role: "user", content: userLines.join("\n") }],
      maxTokens: 600,
    });

    const villager = clampVillager(extractJson(text), villages);
    if (!villager) {
      req.log.warn({ description }, "Villager generation produced no usable persona");
      res.status(502).json({
        error:
          "The village elder shrugged — couldn't shape that villager. Try rephrasing your idea.",
      });
      return;
    }

    const data = GenerateVillagerResponse.parse({ villager });
    bus.emit("ai.villager.generated", {
      durationMs: Date.now() - startedAt,
    });
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "Villager generation failed");
    res.status(502).json({
      error: "The village square went quiet — generation failed. Please try again.",
    });
  }
});

export default router;
