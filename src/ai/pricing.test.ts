import { describe, it, expect } from 'vitest';
import { estimateCostUsd, formatCostUsd, isExactCost } from './pricing';
import type { GeminiTokenStats } from './tokenStats';

const stats = (overrides: Partial<GeminiTokenStats>): GeminiTokenStats => ({
  promptTokens: 0,
  responseTokens: 0,
  thoughtTokens: 0,
  totalTokens: 0,
  cachedTokens: 0,
  requestCount: 1,
  roundPromptTokens: 0,
  roundResponseTokens: 0,
  roundThoughtTokens: 0,
  roundTotalTokens: 0,
  roundRequestCount: 1,
  modelId: '',
  modelDisplayName: '',
  totalTimeMs: 0,
  lastTurnTimeMs: 0,
  minTurnTimeMs: 0,
  maxTurnTimeMs: 0,
  roundTotalTimeMs: 0,
  ...overrides,
});

describe('estimateCostUsd', () => {
  it('returns the provider-reported cost as-is when there is one (OpenRouter ids never match the table)', () => {
    const s = stats({ modelId: 'openai/gpt-5-mini', promptTokens: 1_000_000, responseTokens: 1_000_000, costUsd: 0.0042 });
    expect(estimateCostUsd(s)).toBe(0.0042);
    expect(isExactCost(s)).toBe(true);
    expect(estimateCostUsd(stats({ modelId: 'openai/gpt-5-mini', promptTokens: 1000 }))).toBeNull();
    expect(isExactCost(stats({ modelId: 'gpt-5-mini' }))).toBe(false);
  });

  it('prices Claude with cache reads (0.1x) and writes (1.25x) on top of uncached input', () => {
    // Sonnet 5: $2 in / $10 out per 1M
    const cost = estimateCostUsd(
      stats({
        modelId: 'claude-sonnet-5',
        promptTokens: 10_000, // excludes cache traffic (Anthropic semantics)
        cachedTokens: 50_000,
        cacheCreationTokens: 2_000,
        responseTokens: 3_000,
      })
    );
    // 10k*2 + 50k*0.2 + 2k*2.5 + 3k*10 = 65_000 micro-dollars
    expect(cost).toBeCloseTo(0.065, 6);
  });

  it('prices Gemini cached tokens within the prompt and adds thoughts to output', () => {
    // 3.5 Flash routes to 3.6 Flash at $1.50 in / $7.50 out per 1M
    const cost = estimateCostUsd(
      stats({
        modelId: 'gemini-3.5-flash',
        promptTokens: 20_000, // includes 8k cached
        cachedTokens: 8_000,
        responseTokens: 1_000,
        thoughtTokens: 2_000,
      })
    );
    // (12k*1.5 + 8k*0.15) + 3k*7.5 = 41_700 micro-dollars
    expect(cost).toBeCloseTo(0.0417, 6);
  });

  it('prices OpenAI with cached tokens inside promptTokens (0.1x), reasoning inside output', () => {
    // gpt-5-mini: $0.25 in / $2 out per 1M
    const cost = estimateCostUsd(
      stats({
        modelId: 'gpt-5-mini',
        promptTokens: 10_000, // includes 4k cached
        cachedTokens: 4_000,
        responseTokens: 2_000,
        thoughtTokens: 500, // reasoning is already inside responseTokens — must not double-bill
      })
    );
    // (6k*0.25 + 4k*0.025) + 2k*2 = 5_600 micro-dollars
    expect(cost).toBeCloseTo(0.0056, 6);
  });

  it.each([
    // One thousand each of uncached input, cache reads, and output.
    ['gpt-6.3-astra', 8 + 0.4 + 40],
    ['gpt-6.2-sol-2026-12-03', 2 + 0.1 + 10],
    ['gpt-6-sol', 2 + 0.2 + 10],
    ['gpt-5.6-sol', 5 + 0.5 + 30],
    ['gpt-5.6-luna', 0.2 + 0.02 + 1.2],
    ['gpt-5.2', 1.75 + 0.175 + 14],
    ['gpt-4.1-mini', 0.4 + 0.1 + 1.6],
    ['gpt-4o-mini', 0.15 + 0.075 + 0.6],
    ['o3-mini', 1.1 + 0.55 + 4.4],
    ['o4-mini', 1.1 + 0.275 + 4.4],
    ['claude-sonnet-4-5-20250929', 3 + 0.3 + 15],
    ['claude-sonnet-5-6', 2 + 0.1 + 10],
    ['claude-opus-5-5', 4 + 0.2 + 20],
    ['claude-fable-5-2', 8 + 0.2 + 40],
    ['claude-mythos-5-1', 10 + 0.25 + 50],
    ['gemini-3.8-flash', 1.5 + 0.15 + 7.5],
    ['gemini-3.7-flash', 1.5 + 0.15 + 7.5],
    ['gemini-3.6-flash', 1.5 + 0.15 + 7.5],
    ['gemini-3.5-flash-lite', 0.3 + 0.03 + 2.5],
    ['models/gemini-3.1-pro-preview', 2 + 0.2 + 12],
    ['gemini-2.0-flash-001', 0.1 + 0.025 + 0.4],
  ])('uses the model-specific standard rates for %s', (modelId, perMillion) => {
    const promptTokens = modelId.startsWith('claude') ? 1000 : 2000;
    expect(estimateCostUsd(stats({ modelId, promptTokens, cachedTokens: 1000, responseTokens: 1000 })))
      .toBeCloseTo(perMillion / 1000, 10);
  });

  it('switches all GPT input, cache reads, writes and output above 272k prompt tokens', () => {
    const request = stats({
      modelId: 'gpt-6.2-sol', promptTokens: 272_000, cachedTokens: 100_000,
      cacheCreationTokens: 20_000, longCacheCreationTokens: 10_000, responseTokens: 1000,
    });
    expect(estimateCostUsd(request)).toBeCloseTo(0.304 + 0.01 + 0.025 + 0.05 + 0.01, 9);
    expect(estimateCostUsd({ ...request, promptTokens: 272_001 }))
      .toBeCloseTo(0.608004 + 0.02 + 0.05 + 0.1 + 0.015, 9);
    // The mini variant has neither long-context rates nor a write premium.
    expect(estimateCostUsd({ ...request, modelId: 'gpt-5.4-mini', promptTokens: 300_000 }))
      .toBeCloseTo(0.15 + 0.0075 + 0.0045, 9);
  });

  it('counts Claude reads and both write lifetimes toward the Haiku 5.5 threshold', () => {
    const request = stats({
      modelId: 'claude-haiku-5-5', promptTokens: 10_000, cachedTokens: 80_000,
      cacheCreationTokens: 10_000, longCacheCreationTokens: 4000, responseTokens: 1000,
    });
    expect(estimateCostUsd(request)).toBeCloseTo(0.001 + 0.0008 + 0.00075 + 0.0008 + 0.0005, 9);
    expect(estimateCostUsd({ ...request, promptTokens: 10_001 }))
      .toBeCloseTo(0.0050005 + 0.004 + 0.00375 + 0.004 + 0.0025, 9);
  });

  it('prices a long Gemini Pro prompt including cached input and thoughts', () => {
    const request = stats({
      modelId: 'gemini-3.1-pro-preview', promptTokens: 200_000, cachedTokens: 100_000,
      responseTokens: 1500, thoughtTokens: 500,
    });
    expect(estimateCostUsd(request)).toBeCloseTo(0.2 + 0.02 + 0.024, 9);
    expect(estimateCostUsd({ ...request, promptTokens: 200_001 }))
      .toBeCloseTo(0.400004 + 0.04 + 0.036, 9);
    expect(estimateCostUsd({ ...request, promptTokens: 300_000, requestCount: 3 }))
      .toBeCloseTo(0.4 + 0.02 + 0.024, 9);
  });

  it.each(['gpt-5.9', 'gpt-6.3-astra-pro', 'claude-opus-5-9', 'gemini-3.8-flash-tts'])(
    'does not silently use a cheaper base price for %s', (modelId) => {
      expect(estimateCostUsd(stats({ modelId, promptTokens: 1000 }))).toBeNull();
    }
  );

  it('returns null for unknown models (incl. the free tier, hidden in the UI)', () => {
    expect(estimateCostUsd(stats({ modelId: 'gemini-3-flash-preview' }))).toBeNull();
    // The Free AI (src/ai/freeAI.ts): the player pays nothing, so no cost row
    expect(estimateCostUsd(stats({ modelId: 'free/gpt-6.2-sol' }))).toBeNull();
    // ... while the same model with the player's own key is priced
    expect(estimateCostUsd(stats({ modelId: 'gpt-6.2-sol' }))).not.toBeNull();
    expect(estimateCostUsd(stats({ modelId: '' }))).toBeNull();
  });
});

describe('formatCostUsd', () => {
  it('scales decimals with magnitude', () => {
    expect(formatCostUsd(1.5)).toBe('$1.50');
    expect(formatCostUsd(0.065)).toBe('$0.065');
    expect(formatCostUsd(0.0056)).toBe('$0.0056');
  });
});
