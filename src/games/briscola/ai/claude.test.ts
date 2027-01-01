// Mocked-SDK tests for the BYOK Claude bot. Replaces @anthropic-ai/sdk's
// default export with a fake class exposing messages.create.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { LLMAIContext } from './types';
import type { Card, CardValue, Suit } from '../types';

const card = (suit: Suit, value: CardValue, id?: string): Card => ({
  suit,
  value,
  id: id ?? `${suit}-${value}`,
});

const ctx = (overrides: Partial<LLMAIContext> = {}): LLMAIContext => {
  const hand = overrides.hand ?? [card('coins', 1), card('cups', 7), card('clubs', 4)];
  const validMoves =
    overrides.validMoves ?? hand.map((c) => ({ player: 'cpu' as const, cardPlayed: c }));
  return {
    hand,
    player: 'cpu',
    trump: card('coins', 4),
    trumpSuit: 'coins',
    leadCard: null,
    deckCount: 30,
    myCaptured: [],
    oppCaptured: [],
    scores: { self: 0, opponent: 0 },
    targetScore: 1,
    roundNumber: 1,
    opponentHandCount: 3,
    lastSelfMove: null,
    lastOpponentMove: null,
    validMoves,
    roundMoveHistory: [],
    ...overrides,
  };
};

const mocks = vi.hoisted(() => ({ messagesCreate: vi.fn() }));

vi.mock('@anthropic-ai/sdk', () => ({
  default: class FakeAnthropic {
    messages = { create: mocks.messagesCreate };
  },
}));

vi.mock('../../../ai/claudeProvider', () => ({
  getClaudeApiKey: () => 'sk-test',
  isClaudeAvailable: () => true,
  fetchClaudeModels: async () => [],
  getCachedClaudeModels: () => [],
  // Mirror the real gating: adaptive for 4.6+ and the 5-family,
  // legacy budget_tokens only for pre-4.6 models.
  isAdaptiveThinkingModel: (m: string) =>
    !/claude-3|sonnet-4-5|haiku-4-5|opus-4-5|opus-4-1|opus-4-2\d{7}/.test(m),
  isAlwaysThinkingModel: (m: string) => /fable|sonnet-5|opus-5|haiku-5/.test(m),
}));

function fakeClaudeResponse(json: object, options: { usage?: object } = {}) {
  return {
    content: [{ type: 'text', text: JSON.stringify(json) }],
    usage: options.usage,
  };
}

describe('ClaudeBriscolaAI', () => {
  beforeEach(() => mocks.messagesCreate.mockReset());
  afterEach(() => vi.restoreAllMocks());

  it('multi-turn: accumulates the messages array across calls', async () => {
    // Snapshot the length at call-time — the bot mutates the same array
    // by reference, so a later assertion on mock.calls[0][0].messages
    // would see the post-mutation state.
    const lengths: number[] = [];
    const roles: string[][] = [];
    mocks.messagesCreate.mockImplementation((params: { messages: { role: string }[] }) => {
      lengths.push(params.messages.length);
      roles.push(params.messages.map((m) => m.role));
      return Promise.resolve(
        fakeClaudeResponse({ moveIndex: lengths.length - 1, reasoning: 'r' })
      );
    });
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-4-5-20250929', true, 'multiturn');
    ai!.startRound();
    await ai!.selectMove(ctx());
    await ai!.selectMove(ctx());

    // First call: 1 user message. Second: user + assistant + user = 3.
    expect(lengths).toEqual([1, 3]);
    expect(roles[1]).toEqual(['user', 'assistant', 'user']);
  });

  it('uses both Claude cache lifetimes and leaves a forced move uncharged', async () => {
    mocks.messagesCreate.mockResolvedValueOnce(fakeClaudeResponse({ moveIndex: 0, reasoning: 'a' }, {
      usage: {
        input_tokens: 200, output_tokens: 100, cache_read_input_tokens: 1000,
        cache_creation_input_tokens: 800, cache_creation: { ephemeral_5m_input_tokens: 500, ephemeral_1h_input_tokens: 300 },
      },
    }));
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-5-6', true, 'singleturn')!;
    await ai.selectMove(ctx());
    expect(ai.lastDelta.cacheCreationTokens).toBe(800);
    await ai.selectMove(ctx({ hand: [card('cups', 1)] }));
    expect(ai.lastDelta.totalTokens).toBe(0);
    expect(ai.tokenStats.requestCount).toBe(1);
    expect(ai.tokenStats.estimatedCostUsd).toBeCloseTo((400 + 1000 + 100 + 1250 + 1200) / 1e6, 10);
  });

  it('single-turn: messages array is always length 1 (just the prompt)', async () => {
    mocks.messagesCreate
      .mockResolvedValueOnce(fakeClaudeResponse({ moveIndex: 0, reasoning: 'a' }))
      .mockResolvedValueOnce(fakeClaudeResponse({ moveIndex: 1, reasoning: 'b' }));
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-4-5-20250929', true, 'singleturn');
    ai!.startRound();
    await ai!.selectMove(ctx());
    await ai!.selectMove(ctx());

    for (const call of mocks.messagesCreate.mock.calls) {
      expect((call[0].messages as unknown[]).length).toBe(1);
    }
  });

  it('uses adaptive thinking for opus-4-7 (not the legacy "enabled" shape)', async () => {
    mocks.messagesCreate.mockResolvedValueOnce(
      fakeClaudeResponse({ moveIndex: 0, reasoning: 'x' })
    );
    const { setAiThinkingLevel } = await import('../../../ai/effort');
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    setAiThinkingLevel('high'); // the knob's default is 'medium'
    try {
      const ai = getClaudeBriscolaAI('claude-opus-4-7-20251015', true, 'multiturn');
      ai!.startRound();
      await ai!.selectMove(ctx());
    } finally {
      setAiThinkingLevel('medium');
    }

    const params = mocks.messagesCreate.mock.calls[0][0];
    expect(params.thinking).toEqual({ type: 'adaptive', display: 'summarized' });
    expect(params.output_config.effort).toBe('high');
    // Structured outputs ride in output_config.format (output_format is deprecated)
    expect(params.output_config.format).toBeDefined();
    expect(params.output_format).toBeUndefined();
  });

  it('uses legacy thinking.enabled for non-adaptive models (Sonnet)', async () => {
    mocks.messagesCreate.mockResolvedValueOnce(
      fakeClaudeResponse({ moveIndex: 0, reasoning: 'x' })
    );
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-4-5-20250929', true, 'multiturn');
    ai!.startRound();
    await ai!.selectMove(ctx());

    const params = mocks.messagesCreate.mock.calls[0][0];
    expect(params.thinking).toMatchObject({ type: 'enabled' });
    expect(params.thinking.budget_tokens).toBeGreaterThan(0);
  });

  it('5-family "off" maps to adaptive effort:low (omitting still thinks there)', async () => {
    mocks.messagesCreate.mockResolvedValueOnce(
      fakeClaudeResponse({ moveIndex: 0, reasoning: 'x' })
    );
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-5', false, 'multiturn');
    ai!.startRound();
    await ai!.selectMove(ctx());

    const params = mocks.messagesCreate.mock.calls[0][0];
    expect(params.thinking).toEqual({ type: 'adaptive', display: 'summarized' });
    expect(params.output_config.effort).toBe('low');
    expect(params.max_tokens).toBe(16000); // thinking needs headroom
  });

  it('omits thinking entirely when useThinking=false (Flash-style)', async () => {
    mocks.messagesCreate.mockResolvedValueOnce(
      fakeClaudeResponse({ moveIndex: 0, reasoning: 'x' })
    );
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-4-5-20250929', false, 'multiturn');
    ai!.startRound();
    await ai!.selectMove(ctx());

    const params = mocks.messagesCreate.mock.calls[0][0];
    expect(params.thinking).toBeUndefined();
  });

  it('falls back to a legal (heuristic) move when response has no text block', async () => {
    mocks.messagesCreate.mockResolvedValueOnce({ content: [], usage: undefined });
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-4-5-20250929', true, 'multiturn');
    ai!.startRound();
    const context = ctx();
    const move = await ai!.selectMove(context);
    // The fallback delegates to the heuristic bot — any legal move is fine
    expect(context.validMoves.map((m) => m.cardPlayed.id)).toContain(move.cardPlayed.id);
  });

  it('falls back to a legal move on a refusal stop reason (no throw)', async () => {
    mocks.messagesCreate.mockResolvedValueOnce({
      content: [],
      usage: undefined,
      stop_reason: 'refusal',
    });
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-4-5-20250929', true, 'multiturn');
    ai!.startRound();
    const context = ctx();
    const move = await ai!.selectMove(context);
    expect(context.validMoves.map((m) => m.cardPlayed.id)).toContain(move.cardPlayed.id);
  });

  it('maps the medium thinking knob to effort: medium', async () => {
    const { setAiThinkingLevel } = await import('../../../ai/effort');
    mocks.messagesCreate.mockResolvedValueOnce(
      fakeClaudeResponse({ moveIndex: 0, reasoning: 'x' })
    );
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    setAiThinkingLevel('medium');
    try {
      const ai = getClaudeBriscolaAI('claude-sonnet-5', true, 'multiturn');
      ai!.startRound();
      await ai!.selectMove(ctx());
      expect(mocks.messagesCreate.mock.calls[0][0].output_config.effort).toBe('medium');
    } finally {
      setAiThinkingLevel('medium');
    }
  });

  it('requests incremental prompt caching on every call', async () => {
    mocks.messagesCreate.mockResolvedValueOnce(
      fakeClaudeResponse({ moveIndex: 0, reasoning: 'x' })
    );
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-5', true, 'multiturn');
    ai!.startRound();
    await ai!.selectMove(ctx());
    const params = mocks.messagesCreate.mock.calls[0][0];
    expect(params.cache_control).toEqual({ type: 'ephemeral' });
  });

  it('single-card hand short-circuits (no API call)', async () => {
    const { getClaudeBriscolaAI, clearClaudeCache } = await import('./claude');
    clearClaudeCache();
    const ai = getClaudeBriscolaAI('claude-sonnet-4-5-20250929', true, 'multiturn');
    ai!.startRound();
    const only = card('cups', 1);
    const move = await ai!.selectMove(
      ctx({ hand: [only], validMoves: [{ player: 'cpu', cardPlayed: only }] })
    );
    expect(move.cardPlayed.id).toBe('cups-1');
    expect(mocks.messagesCreate).not.toHaveBeenCalled();
  });
});
