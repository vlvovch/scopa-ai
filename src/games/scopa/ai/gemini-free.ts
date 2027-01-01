// The Free AI for Scopa: our proxy (scopa-proxy) with its daily limits, no key
// needed. Multi-turn with thinking; the model is fixed (src/ai/freeAI.ts:
// GPT-6.2 Sol since 2026-12-31) and named in every request. The id and the
// names here still say Gemini, the model it started with.

import type { Move } from '../types';
import type { AsyncAIPlayer, LLMAIContext } from './types';
import type { GeminiTokenStats, GeminiTokenDelta } from './gemini';
import { systemInstruction, buildTurnPrompt } from './prompts';
import { MOVE_JSON_SCHEMA } from '../../../ai/moveSchema';
import { TokenTracker } from '../../../ai/tokenTracker';
import { FREE_AI_MODEL, FREE_AI_MODEL_NAME, FREE_AI_STATS_ID } from '../../../ai/freeAI';

const PROXY_URL = import.meta.env.VITE_PROXY_URL as string | undefined;
const MODEL_DISPLAY_NAME = FREE_AI_MODEL_NAME;

/** Content entry for multi-turn conversation history */
interface ContentEntry {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

/** The scope of a refused game: the player's own allowance, or the shared daily cap. */
export type RateLimitScope = 'user' | 'global';

/** Error thrown when rate limit is exceeded */
export class RateLimitError extends Error {
  gamesUsed: number;
  gamesLimit: number;
  scope: RateLimitScope;
  constructor(gamesUsed: number, gamesLimit: number, scope: RateLimitScope = 'user') {
    super(
      scope === 'global'
        ? "The no-key AI has reached today's limit for all players. Try again tomorrow, or add your own API key in Settings for unlimited games."
        : `Daily game limit reached (${gamesUsed}/${gamesLimit}). Add your own API key in Settings for unlimited games.`
    );
    this.name = 'RateLimitError';
    this.gamesUsed = gamesUsed;
    this.gamesLimit = gamesLimit;
    this.scope = scope;
  }
}

/** Today's UTC date, the key the proxy counts games under. */
function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Generate a simple game ID */
function generateGameId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Check if the free AI proxy is configured
 */
export function isGeminiFreeAvailable(): boolean {
  return !!PROXY_URL;
}

/**
 * The Free AI player, through our proxy.
 * Multi-turn conversation: maintains chat history within each round.
 * Thinking enabled for strategic moves.
 */
class GeminiFreeAI implements AsyncAIPlayer {
  readonly name = `${MODEL_DISPLAY_NAME} (Free)`;
  readonly isAsync = true as const;

  private gameId: string;

  // Multi-turn conversation history for current round
  private conversationHistory: ContentEntry[] = [];

  public lastReasoning: string = '';
  private tracker: TokenTracker;
  get tokenStats(): GeminiTokenStats { return this.tracker.stats; }
  get lastDelta(): GeminiTokenDelta { return this.tracker.lastDelta; }

  // Rate limit info from last response
  public gamesUsed: number = 0;
  public gamesLimit: number = 3;
  /** The day the proxy last refused a new game for everyone (shared cap). */
  public globalExhaustedOn: string | null = null;

  constructor() {
    this.gameId = generateGameId();
    this.tracker = new TokenTracker(FREE_AI_STATS_ID, MODEL_DISPLAY_NAME);
  }

  private updateTokenStats(usageMetadata: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
    cachedContentTokenCount?: number;
    thoughtsTokenCount?: number;
  } | undefined): void {
    if (!usageMetadata) return;
    this.tracker.recordTokens({
      promptTokens: usageMetadata.promptTokenCount,
      responseTokens: usageMetadata.candidatesTokenCount,
      thoughtTokens: usageMetadata.thoughtsTokenCount,
      totalTokens: usageMetadata.totalTokenCount,
      cachedTokens: usageMetadata.cachedContentTokenCount,
    });
  }

  private updateTimingStats(turnTimeMs: number): void {
    this.tracker.recordTiming(turnTimeMs);
  }

  resetTokenStats(): void {
    this.tracker = new TokenTracker(FREE_AI_STATS_ID, MODEL_DISPLAY_NAME);
  }

  resetRoundStats(): void {
    this.tracker.resetRound();
  }

  startRound(): void {
    this.resetRoundStats();
    this.conversationHistory = [];
    this.lastReasoning = '';
  }

  endRound(): void {
    this.conversationHistory = [];
  }

  /** Start a new game (generates new gameId for rate limiting) */
  newGame(): void {
    this.gameId = generateGameId();
  }

  async selectMove(context: LLMAIContext): Promise<Move> {
    const { hand, validMoves } = context;

    if (hand.length === 0) {
      throw new Error('Cannot select move with empty hand');
    }

    if (validMoves.length === 0) {
      throw new Error('No valid moves available');
    }

    // If only one move, still send to API for context continuity in multi-turn
    // but use thinking disabled to save cost
    const hasMultipleMoves = validMoves.length > 1;

    if (!PROXY_URL) {
      throw new Error('Free AI proxy URL not configured');
    }

    try {
      const prompt = buildTurnPrompt(context);
      console.log(`[gemini-free] Prompt:\n`, prompt);
      const startTime = performance.now();

      // Add user message to conversation history
      const userMessage: ContentEntry = { role: 'user', parts: [{ text: prompt }] };
      const contentsToSend = [...this.conversationHistory, userMessage];

      const response = await fetch(`${PROXY_URL}/api/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: systemInstruction('multiturn'),
          contents: contentsToSend,
          responseJsonSchema: MOVE_JSON_SCHEMA,
          gameId: this.gameId,
          useThinking: hasMultipleMoves,
          model: FREE_AI_MODEL,
        }),
      });

      const turnTime = performance.now() - startTime;

      if (response.status === 429) {
        const errorData = (await response.json()) as { gamesUsed: number; gamesLimit: number; scope?: RateLimitScope };
        const scope: RateLimitScope = errorData.scope === 'global' ? 'global' : 'user';
        if (scope === 'global') {
          this.globalExhaustedOn = todayKey();
        } else {
          this.gamesUsed = errorData.gamesUsed;
          this.gamesLimit = errorData.gamesLimit;
        }
        throw new RateLimitError(errorData.gamesUsed, errorData.gamesLimit, scope);
      }

      if (!response.ok) {
        const errorData = await response.json() as { error: string; message?: string };
        throw new Error(errorData.message || `Proxy error: ${errorData.error}`);
      }

      const data = await response.json() as {
        text: string;
        usageMetadata: Record<string, unknown>;
        gamesUsed: number;
        gamesLimit: number;
      };

      // Update rate limit info
      this.gamesUsed = data.gamesUsed;
      this.gamesLimit = data.gamesLimit;

      this.updateTokenStats(data.usageMetadata as {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
        cachedContentTokenCount?: number;
        thoughtsTokenCount?: number;
      });
      this.updateTimingStats(turnTime);

      console.log(`[gemini-free] Response:`, data.text);

      if (!data.text) {
        throw new Error('Empty response from AI');
      }

      // Append user message and model response to conversation history
      this.conversationHistory.push(userMessage);
      this.conversationHistory.push({ role: 'model', parts: [{ text: data.text }] });

      const result = JSON.parse(data.text);
      const index = result.moveIndex;
      this.lastReasoning = result.reasoning || '';

      if (typeof index === 'number' && index >= 0 && index < validMoves.length) {
        console.log(`[gemini-free] ${this.lastReasoning}`);
        return validMoves[index];
      }

      console.warn(`[gemini-free] Invalid moveIndex ${index}, using first valid move`);
      return validMoves[0];
    } catch (error) {
      if (error instanceof RateLimitError) {
        throw error;
      }
      console.error(`[gemini-free] API error:`, error);
      this.lastReasoning = 'API error occurred.';
      throw error;
    }
  }
}

// Per-seat instance map — spectator-mode with Free AI on both sides
// would otherwise share a single chat session and rate-limit counter.
// Each seat ('cpu' | 'p1' | 'p2') gets its own instance.
import type { Seat } from './types';

const instances = new Map<Seat, GeminiFreeAI>();

export function createGeminiFreeAI(): AsyncAIPlayer | null {
  if (!isGeminiFreeAvailable()) return null;
  return new GeminiFreeAI();
}

export function getGeminiFreeAI(seat: Seat = 'cpu'): AsyncAIPlayer | null {
  if (!isGeminiFreeAvailable()) return null;
  let inst = instances.get(seat);
  if (!inst) {
    inst = new GeminiFreeAI();
    instances.set(seat, inst);
  }
  return inst;
}

export function getGeminiFreeTokenStats(seat: Seat = 'cpu'): GeminiTokenStats | null {
  const inst = instances.get(seat);
  if (inst && 'tokenStats' in inst) {
    return { ...inst.tokenStats };
  }
  return null;
}

export function getGeminiFreeTokenDelta(seat: Seat = 'cpu'): GeminiTokenDelta | null {
  const inst = instances.get(seat);
  if (inst && 'lastDelta' in inst) {
    return { ...inst.lastDelta };
  }
  return null;
}

export function resetGeminiFreeTokenStats(): void {
  for (const inst of instances.values()) {
    if ('resetTokenStats' in inst) inst.resetTokenStats();
  }
}

export function startGeminiFreeRound(seat: Seat = 'cpu'): void {
  const inst = instances.get(seat);
  if (inst && 'startRound' in inst) {
    inst.startRound();
  }
}

export function endGeminiFreeRound(seat: Seat = 'cpu'): void {
  const inst = instances.get(seat);
  if (inst && 'endRound' in inst) {
    inst.endRound();
  }
}

/** Call when starting a new game to get a fresh gameId for rate limiting */
export function newGeminiFreeGame(seat: Seat = 'cpu'): void {
  instances.get(seat)?.newGame();
}

export function clearGeminiFreeCache(): void {
  instances.clear();
}

/** Rate limit info from the free AI instance: the player's own count, and
 *  whether the proxy refused a new game for everyone today (shared cap). */
export function getGeminiFreeRateLimitInfo(seat: Seat = 'cpu'): { gamesUsed: number; gamesLimit: number; globalExhausted: boolean } | null {
  const inst = instances.get(seat);
  if (!inst) return null;
  return { gamesUsed: inst.gamesUsed, gamesLimit: inst.gamesLimit, globalExhausted: inst.globalExhaustedOn === todayKey() };
}
