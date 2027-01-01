import { describe, expect, it } from 'vitest';
import { estimateCostUsd, isExactCost } from './pricing';
import { TokenTracker } from './tokenTracker';

describe('request pricing', () => {
  it('splits OpenAI prompt reads, 30m and 12h writes without counting reasoning twice', () => {
    const tracker = new TokenTracker('gpt-6.2-sol', 'Sol');
    tracker.recordOpenAI({
      input_tokens: 12_000,
      input_tokens_details: {
        cached_tokens: 4000,
        cache_write_tokens: 7000,
        cache_write_tokens_details: { ttl_30m_tokens: 3000, ttl_12h_tokens: 4000 },
      },
      output_tokens: 1000,
      output_tokens_details: { reasoning_tokens: 200 },
    });
    // 1k regular + 4k cached + 3k short writes + 4k extended writes + 1k output
    expect(estimateCostUsd(tracker.stats)).toBeCloseTo(0.002 + 0.0004 + 0.0075 + 0.02 + 0.01, 10);
    expect(isExactCost(tracker.stats)).toBe(false);
    expect(tracker.lastDelta).toMatchObject({
      cacheCreationTokens: 7000, longCacheCreationTokens: 4000, thoughtTokens: 200, totalTokens: 13_000,
    });
  });

  it('handles write totals without TTLs and TTLs without totals', () => {
    const tracker = new TokenTracker('gpt-5.6-sol', 'Sol');
    tracker.recordOpenAI({ input_tokens: 1000, output_tokens: 0, input_tokens_details: { cache_write_tokens: 1000 } });
    tracker.recordOpenAI({
      input_tokens: 1000, output_tokens: 0,
      input_tokens_details: { cache_write_tokens_details: { ttl_30m_tokens: 200, ttl_12h_tokens: 800 } },
    });
    expect(estimateCostUsd(tracker.stats)).toBeCloseTo((1200 * 6.25 + 800 * 12.5) / 1e6, 10);
    expect(tracker.stats.cacheCreationTokens).toBe(2000);
    expect(tracker.stats.longCacheCreationTokens).toBe(800);
  });

  it('keeps Claude cache reads and writes separate from prompt input', () => {
    const tracker = new TokenTracker('claude-sonnet-5-6', 'Claude');
    tracker.recordClaude({
      input_tokens: 1000,
      cache_read_input_tokens: 2000,
      cache_creation_input_tokens: 7000,
      cache_creation: { ephemeral_5m_input_tokens: 4000, ephemeral_1h_input_tokens: 3000 },
      output_tokens: 1000,
    }, 600);
    expect(estimateCostUsd(tracker.stats)).toBeCloseTo(0.002 + 0.0002 + 0.01 + 0.012 + 0.01, 10);
    expect(tracker.stats).toMatchObject({
      promptTokens: 1000, responseTokens: 1000, thoughtTokens: 600, totalTokens: 11_000,
      cachedTokens: 2000, cacheCreationTokens: 7000, longCacheCreationTokens: 3000,
    });
  });

  it('prices short requests independently across rounds, then bills only the long request at higher rates', () => {
    const tracker = new TokenTracker('gpt-6.2-sol', 'Sol');
    tracker.recordOpenAI({ input_tokens: 200_000, output_tokens: 1000 });
    tracker.resetRound();
    tracker.recordOpenAI({ input_tokens: 200_000, output_tokens: 1000 });
    expect(estimateCostUsd(tracker.stats)).toBeCloseTo(0.82, 9);
    expect(tracker.stats).toMatchObject({ requestCount: 2, roundRequestCount: 1 });
    tracker.recordOpenAI({ input_tokens: 300_000, output_tokens: 1000 });
    expect(estimateCostUsd(tracker.stats)).toBeCloseTo(0.82 + 1.215, 9);
    tracker.recordOpenAI(undefined);
    expect(tracker.lastDelta.totalTokens).toBe(0);
    expect(tracker.stats.requestCount).toBe(3);
  });

  it('prices each Gemini alias response by its returned version and includes thoughts', () => {
    const tracker = new TokenTracker('gemini-flash-latest', 'Flash');
    const usage = {
      promptTokenCount: 2000, cachedContentTokenCount: 1000, candidatesTokenCount: 700, thoughtsTokenCount: 300,
    };
    tracker.recordGemini(usage, 'models/gemini-3.8-flash');
    tracker.recordGemini(usage, 'gemini-3.5-flash-lite');
    expect(estimateCostUsd(tracker.stats)).toBeCloseTo(0.00915 + 0.00283, 10);
    expect(tracker.stats.totalTokens).toBe(6000);
    tracker.recordGemini(usage, 'gemini-new');
    // A partial total would understate the game's cost.
    expect(estimateCostUsd(tracker.stats)).toBeNull();
  });

  it('keeps Free AI unpriced and passes through zero and nonzero OpenRouter charges', () => {
    const free = new TokenTracker('free/gpt-6.2-sol', 'Free AI');
    free.recordTokens({ promptTokens: 200_000, responseTokens: 1000 });
    expect(estimateCostUsd(free.stats)).toBeNull();
    const router = new TokenTracker('openai/gpt-6.2-sol', 'Router');
    router.recordTokens({ costUsd: 0 });
    expect(estimateCostUsd(router.stats)).toBe(0);
    expect(isExactCost(router.stats)).toBe(true);
    router.recordTokens({ promptTokens: 200_000, costUsd: 0.0123 });
    expect(estimateCostUsd(router.stats)).toBe(0.0123);
  });
});
