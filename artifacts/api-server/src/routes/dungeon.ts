/**
 * AI dungeon generator: turns a plain-language description into a structured,
 * engine-safe DungeonSpec the game can load straight into Play.
 *
 * Hardening (mirrors /npc/chat): per-IP rate limiting, generated-Zod input
 * validation, a bounded prompt, a large-but-capped token budget, and — crucially
 * — every AI response is run through the shared `normalizeDungeon` (clamps grid
 * size, room counts, numeric ranges) BEFORE the generated-Zod output check, so a
 * malformed or hostile model reply can never crash the engine. Failures return a
 * friendly message the UI surfaces as a retry prompt. The grid alphabet + the
 * few-shot examples come from the SAME `@workspace/dungeon-spec` lib the engine
 * and the pre-made templates use, so a generated dungeon mirrors what plays.
 */
import { Router, type IRouter } from "express";
import { GenerateDungeonBody, GenerateDungeonResponse } from "@workspace/api-zod";
import {
  DUNGEON_CHARS,
  REFERENCE_DUNGEONS,
  normalizeDungeon,
} from "@workspace/dungeon-spec";
import { runCompletion } from "../ai/aiService";
import { bus } from "../runtime/eventBus";
import { createRateLimiter } from "../lib/rateLimit";

const router: IRouter = Router();

// Dungeon generation is heavier than chat — keep the per-IP budget tight.
const rateLimited = createRateLimiter(10, 60_000);

// Dungeon JSON is large (a full grid + rooms); chat's 512 is far too small.
const DUNGEON_MAX_TOKENS = 3500;

function charLegend(): string {
  return [
    `'${DUNGEON_CHARS.WALL}' solid rock wall (also any blank/space)`,
    `'${DUNGEON_CHARS.FLOOR}' open floor`,
    `'${DUNGEON_CHARS.ENTRANCE}' the player entrance (exactly ONE)`,
    `'${DUNGEON_CHARS.BOSS}' the boss spawn (exactly ONE)`,
    `'${DUNGEON_CHARS.ENEMY}' an enemy spawn`,
    `'${DUNGEON_CHARS.DOOR}' a doorway`,
    `'${DUNGEON_CHARS.LAVA}' lava pool`,
    `'${DUNGEON_CHARS.WATER}' water pool`,
    `'${DUNGEON_CHARS.SPIKE}' spike trap`,
    `'${DUNGEON_CHARS.CHEST}' treasure chest`,
    `'${DUNGEON_CHARS.CRYSTAL}' glowing crystal`,
    `'${DUNGEON_CHARS.ALTAR}' altar`,
    `'${DUNGEON_CHARS.WELL}' well`,
    `'${DUNGEON_CHARS.PILLAR}' pillar`,
    `'${DUNGEON_CHARS.TORCH}' torch`,
    `'${DUNGEON_CHARS.STATUE}' statue`,
    `'${DUNGEON_CHARS.RITUAL}' ritual marker`,
    `'${DUNGEON_CHARS.CRACKED}' cracked (mineable) wall hiding a passage`,
  ].join("\n");
}

function buildSystemPrompt(): string {
  return [
    "You are a dungeon architect for a Minecraft-style voxel game called Voxel Realms.",
    "Given a player's description, design a dungeon and reply with ONLY a single JSON object — no prose, no markdown fences.",
    "",
    'The JSON shape is: {"name": string, "spec": DungeonSpec}.',
    "DungeonSpec fields:",
    '- "kind": always the string "dungeon".',
    '- "cellSize": world blocks per grid cell (use 6).',
    '- "floorY": floor height (use 40).',
    '- "corridorHeight": ceiling height in blocks for open cells outside any room (use 4).',
    '- "bedrockLayers": unbreakable layers at the bottom (use 2).',
    '- "wallBlock"/"floorBlock"/"ceilingBlock": optional block names to theme the dungeon (e.g. "brickRed", "stone", "brickDark").',
    '- "cells": an array of equal-length strings — the top-down ASCII grid (top row first). Each character is ONE square cell.',
    '- "rooms": optional list of labelled rectangles {name,x,z,w,l,height} in GRID cells, used for per-room ceiling heights and the minimap.',
    '- "boss": optional {name, scale} — its position is the \'B\' cell.',
    "",
    "Grid character legend:",
    charLegend(),
    "",
    "Rules:",
    "- Make the grid between 12x12 and 24x24 cells. Every row MUST be the same length.",
    "- The outermost border MUST be all walls so the dungeon is fully enclosed.",
    "- Include EXACTLY one entrance 'E' (near a border) and EXACTLY one boss 'B' (in a large room far from the entrance).",
    "- Carve connected rooms and corridors so the player can walk from 'E' to 'B'. Never leave open cells sealed off.",
    "- Sprinkle enemies, treasure, traps, and themed features to match the description.",
    "- Provide a 'rooms' entry for each notable room.",
    "Match the requested theme, mood, and features as closely as you can.",
  ].join("\n");
}

/** A few-shot conversation: each reference dungeon as a prompt→JSON pair. */
function buildFewShot(): { role: "user" | "assistant"; content: string }[] {
  const msgs: { role: "user" | "assistant"; content: string }[] = [];
  for (const ref of REFERENCE_DUNGEONS) {
    msgs.push({ role: "user", content: ref.prompt });
    msgs.push({
      role: "assistant",
      content: JSON.stringify({ name: ref.name, spec: ref.spec }),
    });
  }
  return msgs;
}

/** Pull the first JSON object out of a model reply (tolerates stray fences). */
function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  const slice = trimmed.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    return null;
  }
}

router.post("/dungeon/generate", async (req, res) => {
  if (rateLimited(req.ip ?? "unknown")) {
    res
      .status(429)
      .json({ error: "Too many dungeon requests. Give it a moment, then try again." });
    return;
  }

  const parsed = GenerateDungeonBody.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Please describe the dungeon you want (a short sentence or two)." });
    return;
  }

  const { prompt } = parsed.data;
  const startedAt = Date.now();
  try {
    const text = await runCompletion({
      system: buildSystemPrompt(),
      messages: [...buildFewShot(), { role: "user", content: prompt }],
      maxTokens: DUNGEON_MAX_TOKENS,
    });

    const rawObj = extractJson(text);
    const rawSpec =
      rawObj && typeof rawObj === "object"
        ? (rawObj as { spec?: unknown }).spec ?? rawObj
        : null;
    const spec = normalizeDungeon(rawSpec);
    if (!spec) {
      req.log.warn({ prompt }, "Dungeon generation produced no usable spec");
      res.status(502).json({
        error: "The forge fizzled — couldn't shape that dungeon. Try rephrasing your idea.",
      });
      return;
    }

    const nameRaw =
      rawObj && typeof rawObj === "object"
        ? (rawObj as { name?: unknown }).name
        : undefined;
    const name =
      typeof nameRaw === "string" && nameRaw.trim().length
        ? nameRaw.trim().slice(0, 60)
        : "Forged Dungeon";

    const data = GenerateDungeonResponse.parse({ name, spec });
    bus.emit("ai.dungeon.generated", {
      durationMs: Date.now() - startedAt,
      rows: spec.cells.length,
    });
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "Dungeon generation failed");
    res.status(502).json({
      error: "The forge went cold — dungeon generation failed. Please try again.",
    });
  }
});

export default router;
