/**
 * The "AI worker": registers async AI job types on the background job queue.
 *
 * Today this exposes a generic `ai.generate` job (prompt -> text) so any slow
 * AI work runs off the request path and is polled via GET /api/jobs/{id}. It's
 * the seam the chat-to-dungeon generator will plug into (register a
 * `dungeon.generate` handler that returns a structured DungeonSpec).
 */
import { registerJobHandler } from "../runtime/jobQueue";
import { runCompletion } from "./aiService";

export const AI_GENERATE = "ai.generate";

export interface AiGeneratePayload {
  prompt: string;
  system?: string;
  maxTokens?: number;
}

const DEFAULT_SYSTEM =
  "You are a helpful creative assistant for Voxel Realms, a blocky voxel sandbox game.";

/** Register all AI job handlers on the worker. Call once at boot. */
export function registerAiJobs(): void {
  registerJobHandler(AI_GENERATE, async (payload) => {
    const p = payload as AiGeneratePayload;
    const text = await runCompletion({
      system: p.system ?? DEFAULT_SYSTEM,
      messages: [{ role: "user", content: p.prompt }],
      maxTokens: p.maxTokens ?? 1024,
    });
    return { text };
  });
}
