// The request the free-AI proxy sends for one move to a chat-completions
// endpoint: OpenAI itself or OpenRouter, whichever key the server has. The
// clients that name a model in their request (`model`, since 2026-12-31) are
// served here; a request without one is an older client (the iOS app 1.0.4,
// a page still cached) whose data notice names Google, and goes to Gemini
// (gemini.ts). The conversation arrives in the proxy's own shape (roles
// user / model, as the Gemini path takes it) and is passed on as chat
// messages; the answer goes back with Gemini's usage field names, which the
// clients read.

import type { MoveRequest } from './gemini.js';

import type { TokenPrices } from './limits.js';

export type Upstream = 'openai' | 'openrouter';

export const CHAT_URLS: Record<Upstream, string> = {
  openai: 'https://api.openai.com/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
};

/**
 * The models a client may ask for, by the name the client sends, with each
 * upstream's id. GPT-6.2 Sol: Esperto's level in Scopa and Furbo's in
 * Briscola, played as the free AI plays (docs/decision-models.md, 2026-12-31).
 */
export const FREE_AI_MODELS: Record<string, Record<Upstream, string>> = {
  'gpt-6.2-sol': { openai: 'gpt-6.2-sol', openrouter: 'openai/gpt-6.2-sol' },
};

/** Their list prices (USD per million tokens, 2026-12-31), for what a game may cost (limits.ts). */
export const FREE_AI_PRICES: Record<string, TokenPrices> = {
  'gpt-6.2-sol': { input: 2, output: 10 },
};

/**
 * Room for the answer and its thinking. Sol writes about 150 tokens a move
 * on average; the benchmark's longest run of the Free AI (160 rounds, 2,880
 * requests, scripts/decision-bench.ts --max-tokens 4096) never reached this
 * cap. Kept low, it also limits what one request can cost.
 */
const MAX_OUTPUT_TOKENS = 4096;

/**
 * The chat-completions body for a move. Thinking: medium when the client asks
 * for it, low otherwise (a forced move), the two levels the benchmark measured.
 * The schema is sent strict, so it closes the object (additionalProperties).
 */
export function chatRequestBody(request: MoveRequest, upstream: Upstream, model: string) {
  const effort = request.useThinking ? 'medium' : 'low';
  return {
    model,
    messages: [
      { role: 'system', content: request.systemInstruction },
      ...request.contents.map((entry) => ({
        role: entry.role === 'model' ? 'assistant' : 'user',
        content: entry.parts.map((part) => part.text).join(''),
      })),
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'move', strict: true, schema: { ...request.responseJsonSchema, additionalProperties: false } },
    },
    // The same request in each service's words
    ...(upstream === 'openai'
      ? { reasoning_effort: effort, max_completion_tokens: MAX_OUTPUT_TOKENS }
      : { reasoning: { effort }, max_tokens: MAX_OUTPUT_TOKENS }),
  };
}

interface ChatCompletion {
  choices?: Array<{ message?: { content?: unknown } }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
    completion_tokens_details?: { reasoning_tokens?: number };
  };
}

/** The answer's text, and its token counts under Gemini's names (thinking apart from the answer, as Gemini counts it). */
export function moveFromChatCompletion(json: ChatCompletion) {
  const content = json.choices?.[0]?.message?.content;
  const usage = json.usage ?? {};
  const output = usage.completion_tokens ?? 0;
  const thinking = usage.completion_tokens_details?.reasoning_tokens ?? 0;
  return {
    text: typeof content === 'string' ? content : '',
    usageMetadata: {
      promptTokenCount: usage.prompt_tokens ?? 0,
      candidatesTokenCount: Math.max(0, output - thinking),
      thoughtsTokenCount: thinking,
      totalTokenCount: usage.total_tokens ?? (usage.prompt_tokens ?? 0) + output,
      cachedContentTokenCount: usage.prompt_tokens_details?.cached_tokens ?? 0,
    },
  };
}
