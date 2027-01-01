// The Free AI for Briscola: the same proxy (scopa-proxy) that Scopa uses (no
// API key needed, rate-limited per day by gameId). Multi-turn chat with
// thinking on every request; the model is fixed (src/ai/freeAI.ts: GPT-6.2
// Sol since 2026-12-31) and named in every request. The id and the names
// here still say Gemini, the model it started with.
//
// Mirrors src/games/scopa/ai/gemini-free.ts; the differences are the
// system instruction, the per-turn prompt format, and the JSON schema
// fields we care about — handled in ./prompts.ts.

import type { Move } from '../types';
import type { AsyncAIPlayer, LLMAIContext } from './types';
import { systemInstruction, buildTurnPrompt } from './prompts';
import { TokenTracker } from '../../../ai/tokenTracker';
import { MOVE_JSON_SCHEMA } from '../../../ai/moveSchema';
import { FREE_AI_MODEL, FREE_AI_MODEL_NAME, FREE_AI_STATS_ID } from '../../../ai/freeAI';
import type { GeminiTokenStats, GeminiTokenDelta } from '../../../ai/tokenStats';

const PROXY_URL = import.meta.env.VITE_PROXY_URL as string | undefined;
const MODEL_DISPLAY_NAME = FREE_AI_MODEL_NAME;

interface ContentEntry {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

/** The scope of a refused game: the player's own allowance, or the shared daily cap. */
export type RateLimitScope = 'user' | 'global';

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

function generateGameId(): string {
  return `briscola-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isGeminiFreeAvailable(): boolean {
  return !!PROXY_URL;
}

class GeminiFreeBriscolaAI implements AsyncAIPlayer {
  readonly name = `${MODEL_DISPLAY_NAME} (Free)`;
  readonly isAsync = true as const;

  private gameId: string;
  private conversationHistory: ContentEntry[] = [];
  private tracker = new TokenTracker(FREE_AI_STATS_ID, MODEL_DISPLAY_NAME);

  public lastReasoning: string = '';
  public gamesUsed: number = 0;
  public gamesLimit: number = 3;
  /** The day the proxy last refused a new game for everyone (shared cap). */
  public globalExhaustedOn: string | null = null;

  get tokenStats(): GeminiTokenStats {
    return this.tracker.stats;
  }
  get lastDelta(): GeminiTokenDelta {
    return this.tracker.lastDelta;
  }

  constructor() {
    this.gameId = generateGameId();
  }

  startRound(): void {
    this.conversationHistory = [];
    this.lastReasoning = '';
    this.tracker.resetRound();
  }

  endRound(): void {
    this.conversationHistory = [];
  }

  /** Start a new game — generates a fresh gameId for rate limiting. */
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

    // If there's only one option, pick it locally — saves a round trip
    // and a quota charge, and preserves rate limit for real decisions.
    if (validMoves.length === 1) {
      this.lastReasoning = 'Only one card in hand.';
      return validMoves[0];
    }

    if (!PROXY_URL) {
      throw new Error('Free AI proxy URL not configured');
    }

    const prompt = buildTurnPrompt(context);

     
    console.log('[briscola gemini-free] Prompt:\n', prompt);

    const userMessage: ContentEntry = { role: 'user', parts: [{ text: prompt }] };
    const contentsToSend = [...this.conversationHistory, userMessage];

    const startTime = performance.now();
    let response: Response;
    try {
      response = await fetch(`${PROXY_URL}/api/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: systemInstruction('multiturn'),
          contents: contentsToSend,
          responseJsonSchema: MOVE_JSON_SCHEMA,
          gameId: this.gameId,
          useThinking: true,
          model: FREE_AI_MODEL,
        }),
      });
    } catch (e) {
      console.error('[briscola gemini-free] Network error:', e);
      this.lastReasoning = 'Network error.';
      throw e;
    }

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
      const errorData = (await response.json()) as { error: string; message?: string };
      throw new Error(errorData.message || `Proxy error: ${errorData.error}`);
    }

    const data = (await response.json()) as {
      text: string;
      gamesUsed: number;
      gamesLimit: number;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        thoughtsTokenCount?: number;
        totalTokenCount?: number;
        cachedContentTokenCount?: number;
      };
    };

    this.gamesUsed = data.gamesUsed;
    this.gamesLimit = data.gamesLimit;
    this.tracker.recordTokens({
      promptTokens: data.usageMetadata?.promptTokenCount,
      responseTokens: data.usageMetadata?.candidatesTokenCount,
      thoughtTokens: data.usageMetadata?.thoughtsTokenCount,
      totalTokens: data.usageMetadata?.totalTokenCount,
      cachedTokens: data.usageMetadata?.cachedContentTokenCount,
    });
    this.tracker.recordTiming(performance.now() - startTime);

    if (!data.text) {
      console.warn('[briscola gemini-free] Empty response, falling back.');
      this.lastReasoning = 'Empty response — fell back to first valid move.';
      return validMoves[0];
    }

    // Commit the exchange to history before parsing so we keep context
    // even if the model returns something we have to fall back on.
    this.conversationHistory.push(userMessage);
    this.conversationHistory.push({ role: 'model', parts: [{ text: data.text }] });

    try {
      const result = JSON.parse(data.text) as { moveIndex?: number; reasoning?: string };
      this.lastReasoning = result.reasoning ?? '';
      const idx = result.moveIndex;
      if (typeof idx === 'number' && idx >= 0 && idx < validMoves.length) {
         
        console.log(`[briscola gemini-free] move ${idx}: ${this.lastReasoning}`);
        return validMoves[idx];
      }
      console.warn(`[briscola gemini-free] Invalid moveIndex ${idx}, falling back.`);
    } catch (e) {
      console.warn('[briscola gemini-free] JSON parse failed, falling back.', e);
      this.lastReasoning = 'Parse error — fell back to first valid move.';
    }
    return validMoves[0];
  }

  getRateLimitInfo(): { gamesUsed: number; gamesLimit: number; globalExhausted: boolean } {
    return { gamesUsed: this.gamesUsed, gamesLimit: this.gamesLimit, globalExhausted: this.globalExhaustedOn === todayKey() };
  }
}

import type { Seat } from '../../../ai/seat';

const instances = new Map<Seat, GeminiFreeBriscolaAI>();

function getOrCreate(seat: Seat): GeminiFreeBriscolaAI | null {
  if (!isGeminiFreeAvailable()) return null;
  let inst = instances.get(seat);
  if (!inst) {
    inst = new GeminiFreeBriscolaAI();
    instances.set(seat, inst);
  }
  return inst;
}

export function getGeminiFreeBriscolaAI(
  seat: Seat = 'cpu'
): GeminiFreeBriscolaAI | null {
  return getOrCreate(seat);
}

export function startGeminiFreeRound(seat: Seat = 'cpu'): void {
  instances.get(seat)?.startRound();
}

export function endGeminiFreeRound(seat: Seat = 'cpu'): void {
  instances.get(seat)?.endRound();
}

export function newGeminiFreeGame(seat: Seat = 'cpu'): void {
  instances.get(seat)?.newGame();
}

export function clearGeminiFreeCache(): void {
  instances.clear();
}

export function getGeminiFreeRateLimitInfo(
  seat: Seat = 'cpu'
): { gamesUsed: number; gamesLimit: number; globalExhausted: boolean } | null {
  const inst = instances.get(seat);
  return inst ? inst.getRateLimitInfo() : null;
}

export function getGeminiFreeTokenStats(seat: Seat = 'cpu'): GeminiTokenStats | null {
  const inst = instances.get(seat);
  return inst ? inst.tokenStats : null;
}

export function getGeminiFreeTokenDelta(seat: Seat = 'cpu'): GeminiTokenDelta | null {
  const inst = instances.get(seat);
  return inst ? inst.lastDelta : null;
}
