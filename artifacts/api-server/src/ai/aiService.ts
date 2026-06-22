/**
 * Shared AI completion layer over the Replit-managed Anthropic integration.
 *
 * Single place that owns the model id, default token budget, and transient
 * rate-limit retry, so every AI caller (NPC chat synchronously, the job worker
 * asynchronously) behaves consistently. No API key handling here — the
 * @workspace/integrations-anthropic-ai client is pre-authenticated.
 */
import { anthropic, isRateLimitError } from "@workspace/integrations-anthropic-ai";

/** Default model for all game AI. */
export const AI_MODEL = "claude-sonnet-4-6";

export interface CompletionRequest {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens?: number;
  model?: string;
}

const MAX_ATTEMPTS = 3;

/** Run a chat completion and return the text reply. Retries on rate limits. */
export async function runCompletion(req: CompletionRequest): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const message = await anthropic.messages.create({
        model: req.model ?? AI_MODEL,
        max_tokens: req.maxTokens ?? 512,
        system: req.system,
        messages: req.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      });
      const block = message.content[0];
      return block && block.type === "text" ? block.text : "";
    } catch (err) {
      lastErr = err;
      // Back off and retry only transient rate-limit errors.
      if (isRateLimitError(err) && attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
