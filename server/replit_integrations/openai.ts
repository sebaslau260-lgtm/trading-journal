import OpenAI from "openai";

let _client: OpenAI | null = null;

/**
 * Returns a shared, lazily-initialized OpenAI client.
 * Uses the Replit AI Integrations API key when available,
 * falling back to a raw OPENAI_API_KEY for local development.
 */
export function getOpenAIClient(): OpenAI {
  if (!_client) {
    const apiKey =
      process.env.AI_INTEGRATIONS_OPENAI_API_KEY ||
      process.env.OPENAI_API_KEY;

    if (!apiKey) {
      throw new Error(
        "OpenAI API key not found. " +
          "Set AI_INTEGRATIONS_OPENAI_API_KEY (Replit integration) or OPENAI_API_KEY.",
      );
    }

    _client = new OpenAI({
      apiKey,
      baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    });
  }
  return _client;
}
