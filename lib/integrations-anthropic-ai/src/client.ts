import Anthropic from "@anthropic-ai/sdk";

/**
 * Lazy Anthropic client. Fleet Railway deploys do not always provision the
 * Replit AI integration env vars — Codex / worlds / health must still boot.
 * AI routes fail at call-time if keys are missing.
 */
const baseURL = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL || "";
const apiKey = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || "";

export const anthropicConfigured = Boolean(baseURL && apiKey);

/** Shared client (may be unconfigured; check `anthropicConfigured` before use). */
export const anthropic = new Anthropic({
  // SDK requires a non-empty apiKey string; real calls still need a valid key.
  apiKey: apiKey || "missing-ai-key",
  ...(baseURL ? { baseURL } : {}),
});

export function requireAnthropic(): Anthropic {
  if (!anthropicConfigured) {
    throw new Error(
      "AI_INTEGRATIONS_ANTHROPIC_BASE_URL and AI_INTEGRATIONS_ANTHROPIC_API_KEY must be set for AI features",
    );
  }
  return anthropic;
}
