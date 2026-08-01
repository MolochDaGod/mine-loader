// ---------------------------------------------------------------------------
// Puter backup AI calls. These run the SAME contract as the server routes and
// return the SAME shape the engine already applies — so a caller can fall back
// to Puter on server failure without any change to how results are consumed.
//
// Crucially they also run the SAME sanitizers (@workspace/ai-prompts
// sanitize.ts) the server routes apply: unknown fields dropped, non-finite
// numbers rejected, every free-text field clamped, every list capped. A
// hostile or hallucinated payload from the backup path is bounded exactly
// like the primary path.
// ---------------------------------------------------------------------------

import { puterChatJson } from "./puter";
import {
  buildWorldBuilderMessages,
  buildGameArchitectMessages,
  buildDirectorMessages,
  buildNpcMessages,
  SAFE_NPC_INTENTS,
  type WorldBuilderInput,
  type GameArchitectInput,
  type DirectorInput,
} from "./prompts";
import {
  sanitizeActions,
  sanitizeGameUiOps,
  sanitizeDirectives,
  sanitizeDirectorMessage,
  type RawAction,
  type RawOp,
  type RawDirective,
} from "@workspace/ai-prompts";

// Mirrors the server routes' reply-message clamp (aiWorker clampString).
const MAX_MESSAGE = 1200;

function clampMessage(raw: unknown, fallback: string): string {
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim().slice(0, MAX_MESSAGE)
    : fallback;
}

export interface FallbackActionResult {
  message: string;
  actions: RawAction[];
}

export interface FallbackOpResult {
  message: string;
  ops: RawOp[];
}

/** World Builder via Puter — mirrors POST /api/ai/chat ({message, actions}). */
export async function puterWorldBuilder(
  input: WorldBuilderInput,
): Promise<FallbackActionResult> {
  const obj = await puterChatJson(buildWorldBuilderMessages(input));
  return {
    message: clampMessage(obj.message, "Done."),
    actions: sanitizeActions(obj.actions),
  };
}

export interface FallbackDirectorResult {
  message: string;
  directives: RawDirective[];
}

/** World Orchestrator via Puter — mirrors POST /api/ai/director ({message, directives}). */
export async function puterDirector(
  input: DirectorInput,
): Promise<FallbackDirectorResult> {
  const obj = await puterChatJson(buildDirectorMessages(input));
  return {
    message: sanitizeDirectorMessage(obj.message),
    directives: sanitizeDirectives(obj.directives),
  };
}

export interface FallbackNpcResult {
  message: string;
  intent: string | null;
}

export interface NpcFallbackInput {
  prompt: string;
  npc: {
    name: string;
    role: string;
    personality: string;
    knowledge?: string | null;
    allowedIntents?: string[] | null;
  };
  worldSummary?: string | null;
  history?: { role: "user" | "assistant"; content: string }[] | null;
}

const SAFE_NPC_INTENT_SET = new Set<string>(SAFE_NPC_INTENTS);

// Mirrors the server route's reply cap (artifacts/api-server/src/routes/ai/npc.ts).
const MAX_NPC_REPLY = 700;

/**
 * Mirrors the server route's intent clamp: the reply's intent must be a
 * known-safe intent AND one this NPC was configured to allow, else null.
 */
function clampNpcIntent(raw: unknown, allowed: string[]): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  if (v === "" || v === "none") return null;
  if (!SAFE_NPC_INTENT_SET.has(v)) return null;
  const allowedSet = new Set(allowed.map((a) => a.toLowerCase()));
  return allowedSet.has(v) ? v : null;
}

/** NPC conversation via Puter — mirrors POST /api/ai/npc ({message, intent}). */
export async function puterNpcChat(
  input: NpcFallbackInput,
): Promise<FallbackNpcResult> {
  // Same pre-filter the server applies before building the prompt.
  const allowed = (input.npc.allowedIntents ?? []).filter((i) =>
    SAFE_NPC_INTENT_SET.has(i.toLowerCase()),
  );
  const obj = await puterChatJson(
    buildNpcMessages({
      prompt: input.prompt,
      npc: {
        name: input.npc.name,
        role: input.npc.role,
        personality: input.npc.personality,
        knowledge: input.npc.knowledge,
      },
      allowedIntents: allowed,
      worldSummary: input.worldSummary,
      history: input.history,
    }),
  );
  const message =
    typeof obj.message === "string" && obj.message.trim().length > 0
      ? obj.message.trim().slice(0, MAX_NPC_REPLY)
      : "...";
  return { message, intent: clampNpcIntent(obj.intent, allowed) };
}

/** Game UX Architect via Puter — mirrors POST /api/ai/game-ui ({message, ops}). */
export async function puterGameArchitect(
  input: GameArchitectInput,
): Promise<FallbackOpResult> {
  const obj = await puterChatJson(buildGameArchitectMessages(input));
  return {
    message: clampMessage(obj.message, "Done."),
    ops: sanitizeGameUiOps(obj.ops),
  };
}
