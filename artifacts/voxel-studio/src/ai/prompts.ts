// ---------------------------------------------------------------------------
// Client-side system prompts for the Puter backup AI.
//
// The prompt text and message assembly live in @workspace/ai-prompts — the
// SAME package the server routes use — so the backup path produces the exact
// JSON contract the engine already applies and can never drift from the
// primary path:
//   - World Builder  -> artifacts/api-server/src/routes/ai/index.ts    ({message, actions})
//   - Game Architect -> artifacts/api-server/src/routes/ai/gameUi.ts   ({message, ops})
//   - Orchestrator   -> artifacts/api-server/src/routes/ai/director.ts ({message, directives})
// To change an op contract, edit lib/ai-prompts/src/index.ts once.
// ---------------------------------------------------------------------------

import {
  buildWorldBuilderMessages as buildWorldBuilderPrompt,
  buildGameArchitectMessages as buildGameArchitectPrompt,
  buildDirectorMessages as buildDirectorPrompt,
  buildNpcMessages as buildNpcPrompt,
  type WorldBuilderInput,
  type GameArchitectInput,
  type DirectorInput,
  type NpcInput,
} from "@workspace/ai-prompts";
import type { PuterChatMessage } from "./puter";

export type { WorldBuilderInput, GameArchitectInput, DirectorInput, NpcInput };
export {
  MAX_WORLD_ACTIONS,
  MAX_GAME_UI_OPS,
  MAX_DIRECTOR_DIRECTIVES,
  DIRECTOR_OPS,
  SAFE_NPC_INTENTS,
} from "@workspace/ai-prompts";

export function buildWorldBuilderMessages(
  input: WorldBuilderInput,
): PuterChatMessage[] {
  return buildWorldBuilderPrompt(input);
}

export function buildGameArchitectMessages(
  input: GameArchitectInput,
): PuterChatMessage[] {
  return buildGameArchitectPrompt(input);
}

export function buildDirectorMessages(
  input: DirectorInput,
): PuterChatMessage[] {
  return buildDirectorPrompt(input);
}

export function buildNpcMessages(input: NpcInput): PuterChatMessage[] {
  return buildNpcPrompt(input);
}
