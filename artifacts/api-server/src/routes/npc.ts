import { Router, type IRouter } from "express";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { ChatWithNpcBody, ChatWithNpcResponse } from "@workspace/api-zod";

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
};

const MAX_MESSAGES = 30;
const MAX_MESSAGE_CHARS = 1000;
const MAX_TOTAL_CHARS = 8000;

// Lightweight in-memory fixed-window rate limiter (per client IP).
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

function buildSystemPrompt(npc: NpcDef): string {
  return [
    npc.personality,
    `Your name is ${npc.name} and your role is ${npc.role}.`,
    `You exist inside a blocky voxel sandbox world (a Minecraft-style game called Voxel Realms).`,
    `Stay fully in character at all times. Never break character or mention that you are an AI.`,
    `Keep replies short and conversational — usually 1 to 3 sentences.`,
    `Quests you can offer the player: ${npc.quests.join("; ")}.`,
    `If the player asks for a task, quest, or help, naturally weave in one of your quests.`,
  ].join(" ");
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

  const { npcId, messages } = parsed.data;
  const npc = NPC_DEFS[npcId];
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

  try {
    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 512,
      system: buildSystemPrompt(npc),
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const block = message.content[0];
    const reply =
      block && block.type === "text"
        ? block.text
        : "...";

    const data = ChatWithNpcResponse.parse({ reply });
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "NPC chat failed");
    res.status(500).json({ error: "Failed to get NPC reply" });
  }
});

export default router;
