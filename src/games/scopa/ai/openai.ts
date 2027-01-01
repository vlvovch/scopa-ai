// OpenAI GPT AI Player - Uses OpenAI's Responses API with conversation state

import type { GeminiTokenStats, GeminiTokenDelta } from '../../../ai/tokenStats';
import { TokenTracker } from '../../../ai/tokenTracker';
import { registerApiKeyCacheClearer } from '../../../ai/apiKeyCaches';
import OpenAI from 'openai';
import { getAiThinkingLevel } from '../../../ai/effort';
/** Families that accept the Responses API reasoning.effort param. */
const OPENAI_REASONING_MODELS = /^(gpt-[56]|o\d)/;

import type { Move } from '../types';
import type { AsyncAIPlayer, LLMAIContext } from './types';
import { systemInstruction, buildTurnPrompt } from './prompts';
import { getOpenAIApiKey, isOpenAIAvailable, clearOpenAIModelCache } from '../../../ai/openaiProvider';

// Provider plumbing (key availability, model list) lives in
// src/ai/openaiProvider.ts, shared with Briscola. Re-exported so the Scopa
// barrel and existing importers keep working.
export {
  fetchOpenAIModels,
  getCachedOpenAIModels,
  isOpenAIAvailable,
  getOpenAIApiKey,
} from '../../../ai/openaiProvider';
export type { OpenAIModelInfo } from '../../../ai/openaiProvider';

// Keep the original Scopa API's reasoning fields for existing callers.
export interface OpenAITokenStats extends GeminiTokenStats {
  reasoningTokens: number;
  roundReasoningTokens: number;
}

export interface OpenAITokenDelta extends GeminiTokenDelta {
  reasoningTokens: number;
}

// Default model to use
const DEFAULT_MODEL = 'gpt-6.2-sol';

/**
 * Format model ID into display name
 * e.g., "gpt-4o-mini" -> "GPT-4o Mini"
 */
function formatModelName(modelId: string): string {
  return modelId
    .replace(/^gpt-/i, 'GPT-')
    .replace(/^o(\d)/, 'O$1')  // o3 -> O3
    .split('-')
    .map((part, i) => {
      if (i === 0) return part; // Keep GPT- or O3 as is
      if (part === 'mini') return 'Mini';
      if (part === 'nano') return 'Nano';
      if (part === 'pro') return 'Pro';
      if (part === 'turbo') return 'Turbo';
      if (/^\d{4}$/.test(part)) return ''; // Skip date parts like 2024
      if (/^\d{2}$/.test(part)) return ''; // Skip month parts like 08
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .filter(Boolean)
    .join(' ');
}

/**
 * OpenAI GPT AI Player using Responses API with conversation state
 */
class OpenAIAI implements AsyncAIPlayer {
  readonly name: string;
  readonly isAsync = true as const;

  private client: OpenAI;
  private model: string;
  private modelDisplayName: string;
  // Conversation ID for automatic state management (Responses API)
  private conversationId: string | null = null;
  public lastReasoning: string = '';
  private tracker: TokenTracker;
  get tokenStats(): OpenAITokenStats {
    const stats = this.tracker.stats;
    return { ...stats, reasoningTokens: stats.thoughtTokens, roundReasoningTokens: stats.roundThoughtTokens };
  }
  get lastDelta(): OpenAITokenDelta {
    const delta = this.tracker.lastDelta;
    return { ...delta, reasoningTokens: delta.thoughtTokens };
  }

  constructor(apiKey: string, model: string = DEFAULT_MODEL) {
    this.client = new OpenAI({
      apiKey,
      dangerouslyAllowBrowser: true
    });
    this.model = model;
    this.modelDisplayName = formatModelName(model);
    this.name = this.modelDisplayName;

    this.tracker = new TokenTracker(model, this.modelDisplayName);
  }

  resetTokenStats(): void {
    this.tracker = new TokenTracker(this.model, this.modelDisplayName);
  }

  resetRoundStats(): void {
    this.tracker.resetRound();
  }

  /**
   * Start a new round - reset conversation for fresh state
   */
  startRound(): void {
    this.resetRoundStats();
    // Clear conversation ID to start fresh (new conversation will be created on first request)
    this.conversationId = null;
    this.lastReasoning = '';
  }

  /**
   * End the current round
   */
  endRound(): void {
    this.conversationId = null;
  }

  /**
   * Select a move using OpenAI Responses API with conversation state
   */
  async selectMove(context: LLMAIContext): Promise<Move> {
    const { hand, validMoves } = context;

    if (hand.length === 0) {
      throw new Error('Cannot select move with empty hand');
    }

    if (validMoves.length === 0) {
      throw new Error('No valid moves available');
    }

    try {
      const prompt = buildTurnPrompt(context);
      const tracker = this.tracker; // Keep late replies with the game that sent them.
      const startTime = performance.now();

      // Use Responses API with conversation state management
      const thinkingKnob = getAiThinkingLevel();
      const response = await this.client.responses.create({
        model: this.model,
        // Reasoning effort for reasoning-capable families (gpt-5*/o*);
        // omitted otherwise and at knob 'off' (provider default applies).
        reasoning: OPENAI_REASONING_MODELS.test(this.model) && thinkingKnob !== 'off'
          ? { effort: thinkingKnob }
          : undefined,
        instructions: systemInstruction('multiturn'),
        input: prompt,
        // If we have a conversation ID, continue it; otherwise create new
        conversation: this.conversationId
          ? { id: this.conversationId }
          : undefined,
        text: {
          format: {
            type: 'json_schema',
            name: 'move_selection',
            schema: {
              type: 'object',
              properties: {
                moveIndex: { type: 'integer' },
                reasoning: { type: 'string' }
              },
              required: ['moveIndex', 'reasoning'],
              additionalProperties: false
            }
          }
        }
      });

      const turnTime = performance.now() - startTime;
      tracker.recordOpenAI(response.usage);
      tracker.recordTiming(turnTime);

      // Store conversation ID for next turn (server manages history)
      if (response.conversation?.id) {
        this.conversationId = response.conversation.id;
      }

      const content = response.output_text;
      if (!content) {
        throw new Error('Empty response from AI');
      }

      const result = JSON.parse(content);
      this.lastReasoning = result.reasoning || '';

      // Only one move - still called API for context continuity
      if (validMoves.length === 1) {
        console.log(`[${this.model}] ${this.lastReasoning}`);
        return validMoves[0];
      }

      const index = result.moveIndex;

      if (typeof index === 'number' && index >= 0 && index < validMoves.length) {
        console.log(`[${this.model}] ${this.lastReasoning}`);
        return validMoves[index];
      }

      console.warn(`[${this.model}] Invalid moveIndex ${index}, using first valid move`);
      return validMoves[0];
    } catch (error) {
      console.error(`[${this.model}] API error:`, error);
      this.lastReasoning = 'API error occurred.';
      // Re-throw so App.tsx can catch and display error badge
      throw error;
    }
  }
}

/**
 * Create an OpenAI AI player instance
 */
export function createOpenAI(model: string = DEFAULT_MODEL): AsyncAIPlayer | null {
  const apiKey = getOpenAIApiKey();
  if (!apiKey) {
    console.warn('OpenAI API key not found. Set VITE_OPENAI_API_KEY in .env.local');
    return null;
  }
  return new OpenAIAI(apiKey, model);
}

// Cache instances by model ID (supports multiple models in spectator mode)
const instanceCache = new Map<string, AsyncAIPlayer>();

/**
 * Get an OpenAI AI instance (cached by model ID)
 */
export function getOpenAI(
  model: string = DEFAULT_MODEL,
  seat: import('./types').Seat = 'cpu'
): AsyncAIPlayer | null {
  if (!isOpenAIAvailable()) {
    return null;
  }

  // Cache key now includes seat — spectator-mode same-model self-play
  // needs distinct instances so the OpenAI conversation id isn't shared.
  const cacheKey = `${model}:${seat}`;
  const cached = instanceCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const instance = createOpenAI(model);
  if (instance) {
    instanceCache.set(cacheKey, instance);
  }
  return instance;
}

/**
 * Get the default OpenAI model ID
 */
export function getDefaultOpenAIModel(): string {
  return DEFAULT_MODEL;
}

/**
 * Get token stats from an OpenAI AI instance by (model, seat)
 */
export function getOpenAITokenStats(
  model?: string,
  seat: import('./types').Seat = 'cpu'
): OpenAITokenStats | null {
  const instance = model
    ? (instanceCache.get(`${model}:${seat}`) as OpenAIAI | null)
    : null;
  if (instance && 'tokenStats' in instance) {
    return { ...instance.tokenStats };
  }
  return null;
}

/**
 * Get last turn delta from an OpenAI AI instance by (model, seat)
 */
export function getOpenAITokenDelta(
  model?: string,
  seat: import('./types').Seat = 'cpu'
): OpenAITokenDelta | null {
  const instance = model
    ? (instanceCache.get(`${model}:${seat}`) as OpenAIAI | null)
    : null;
  if (instance && 'lastDelta' in instance) {
    return { ...instance.lastDelta };
  }
  return null;
}

/**
 * Reset token stats on all cached OpenAI AI instances
 */
export function resetOpenAITokenStats(): void {
  for (const instance of instanceCache.values()) {
    const ai = instance as OpenAIAI;
    if ('resetTokenStats' in ai) {
      ai.resetTokenStats();
    }
  }
}

/**
 * Start a new round on all cached OpenAI AI instances (creates fresh conversations)
 */
export function startOpenAIRound(): void {
  for (const instance of instanceCache.values()) {
    const ai = instance as OpenAIAI;
    if ('startRound' in ai) {
      ai.startRound();
    }
  }
}

/**
 * End the current round on all cached OpenAI AI instances (clears conversations)
 */
export function endOpenAIRound(): void {
  for (const instance of instanceCache.values()) {
    const ai = instance as OpenAIAI;
    if ('endRound' in ai) {
      ai.endRound();
    }
  }
}

/**
 * Clear the OpenAI instance cache (call when API key changes)
 */
export function clearOpenAICache(): void {
  instanceCache.clear();
  clearOpenAIModelCache();
}
// Let the shared Settings modal drop these instances when the key changes
// without importing this module statically (keeps the code split intact).
registerApiKeyCacheClearer('openai', clearOpenAICache);
