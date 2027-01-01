import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { estimateCostUsd } from '../../../ai/pricing';
import { createDeck } from '../deck';
import { getValidMoves } from '../rules';
import type { LLMAIContext } from './types';
import { getOpenAI, getOpenAITokenStats, resetOpenAITokenStats } from './openai';
import { getOpenAISingleTurnAI, getOpenAISingleTurnTokenStats, resetOpenAISingleTurnTokenStats } from './openai-singleturn';
import { getClaudeAI, getClaudeTokenStats, getClaudeTokenDelta } from './claude';
import { getClaudeSingleTurnAI, getClaudeSingleTurnTokenStats, getClaudeSingleTurnTokenDelta } from './claude-singleturn';
import { getGeminiAI, getGeminiTokenStats } from './gemini';
import { getGeminiSingleTurnAI, getGeminiSingleTurnTokenStats } from './gemini-singleturn';

vi.mock('../../../hooks/useSettings', () => ({
  getOpenAIApiKey: () => 'test', isOpenAIKeyValid: () => true,
  getClaudeApiKey: () => 'test', isClaudeKeyValid: () => true,
  getGeminiApiKey: () => 'test', isGeminiKeyValid: () => true,
}));
const api = vi.hoisted(() => ({ openAI: vi.fn(), claude: vi.fn(), gemini: vi.fn() }));
vi.mock('openai', () => ({ default: class { responses = { create: api.openAI }; } }));
vi.mock('@anthropic-ai/sdk', () => ({ default: class { messages = { create: api.claude }; } }));
vi.mock('@google/genai', () => ({
  ThinkingLevel: { HIGH: 'HIGH', MEDIUM: 'MEDIUM', LOW: 'LOW' },
  GoogleGenAI: class {
    chats = { create: () => ({ sendMessage: api.gemini }) };
    models = { generateContent: api.gemini };
  },
}));

function turn(count = 3): LLMAIContext {
  const hand = createDeck().slice(0, count);
  return {
    hand, table: [], player: 'cpu', validMoves: hand.flatMap(c => getValidMoves(c, [], 'cpu')),
    scores: { self: 0, opponent: 0 }, targetScore: 11, roundNumber: 1,
    opponentHandCount: 3, selfCapturedCount: 0, opponentCapturedCount: 0, deckCount: 30,
    lastOpponentMove: null, lastSelfMove: null,
  };
}
const text = JSON.stringify({ moveIndex: 0, reasoning: 'Play the first card' });

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe.each(['multiturn', 'singleturn'])('Scopa %s token stats', mode => {
  const single = mode === 'singleturn';

  it('keeps per-request prices for each seat and clears them on a new game', async () => {
    const bot = single ? getOpenAISingleTurnAI : getOpenAI;
    const stats = single ? getOpenAISingleTurnTokenStats : getOpenAITokenStats;
    const reset = single ? resetOpenAISingleTurnTokenStats : resetOpenAITokenStats;
    const model = 'gpt-6.2-sol';
    api.openAI.mockResolvedValue({
      output_text: text,
      usage: {
        input_tokens: 150_000, output_tokens: 1000,
        input_tokens_details: { cached_tokens: 100_000, cache_write_tokens: 10_000 },
        output_tokens_details: { reasoning_tokens: 400 },
      },
    });
    const p1 = bot(model, 'p1')!;
    const p2 = bot(model, 'p2')!;
    await p1.selectMove(turn());
    await p2.selectMove(turn());
    p1.startRound!();
    await p1.selectMove(turn());
    const perMove = 0.08 + 0.01 + 0.025 + 0.01;
    expect(estimateCostUsd(stats(model, 'p1')!)).toBeCloseTo(2 * perMove, 9);
    expect(estimateCostUsd(stats(model, 'p2')!)).toBeCloseTo(perMove, 9);
    expect(stats(model, 'p1')).toMatchObject({
      requestCount: 2, roundRequestCount: 1, thoughtTokens: 800, reasoningTokens: 800,
    });
    // A reply to a request already sent before reset belongs to the old game.
    const pending = p1.selectMove(turn());
    reset();
    await pending;
    expect(estimateCostUsd(stats(model, 'p1')!)).toBe(0);
    expect(stats(model, 'p2')?.requestCount).toBe(0);
  });

  it('keeps Claude extended writes and skips forced moves', async () => {
    const model = 'claude-opus-5-6';
    const bot = (single ? getClaudeSingleTurnAI : getClaudeAI)(model)!;
    const stats = single ? getClaudeSingleTurnTokenStats : getClaudeTokenStats;
    const delta = single ? getClaudeSingleTurnTokenDelta : getClaudeTokenDelta;
    api.claude.mockResolvedValueOnce({
      content: [{ type: 'text', text }],
      usage: {
        input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 1000,
        cache_creation_input_tokens: 1000, cache_creation: { ephemeral_1h_input_tokens: 1000 },
      },
    });
    await bot.selectMove(turn());
    expect(delta(model)?.longCacheCreationTokens).toBe(1000);
    await bot.selectMove(turn(1));
    expect(delta(model)?.totalTokens).toBe(0);
    expect(stats(model)?.requestCount).toBe(1);
    expect(estimateCostUsd(stats(model)!)).toBeCloseTo(0.0004 + 0.002 + 0.0002 + 0.008, 9);
  });

  it('uses the Gemini version returned for a floating alias', async () => {
    const model = 'gemini-flash-latest';
    const bot = (single ? getGeminiSingleTurnAI : getGeminiAI)(model)!;
    const stats = single ? getGeminiSingleTurnTokenStats : getGeminiTokenStats;
    api.gemini.mockResolvedValueOnce({
      text, modelVersion: 'gemini-3.8-flash',
      usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100, thoughtsTokenCount: 300 },
    });
    bot.startRound!();
    await bot.selectMove(turn());
    expect(estimateCostUsd(stats(model)!)).toBeCloseTo(0.0045, 9);
  });
});
