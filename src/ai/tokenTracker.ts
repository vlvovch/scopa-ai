// Small helper that bundles the token + timing bookkeeping each LLM bot
// needs. Shared between Scopa and Briscola; renders uniformly through
// the shared TokenStatsDisplay component.

import type { Usage as ClaudeUsage } from '@anthropic-ai/sdk/resources/messages';
import type { GenerateContentResponseUsageMetadata } from '@google/genai';
import { estimateRequestCostUsd } from './pricing';
import type { GeminiTokenStats, GeminiTokenDelta } from './tokenStats';

// The installed OpenAI SDK predates the optional cache write breakdown.
interface OpenAIUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens?: number;
  output_tokens_details?: { reasoning_tokens?: number };
  input_tokens_details?: {
    cached_tokens?: number;
    cache_write_tokens?: number;
    cache_write_tokens_details?: { ttl_30m_tokens?: number; ttl_12h_tokens?: number };
  };
}

function emptyDelta(): GeminiTokenDelta {
  return { promptTokens: 0, responseTokens: 0, thoughtTokens: 0, totalTokens: 0, turnTimeMs: 0 };
}

export class TokenTracker {
  public stats: GeminiTokenStats & { cacheCreationTokens: number };
  public lastDelta = emptyDelta();

  constructor(modelId: string, modelDisplayName: string) {
    this.stats = {
      promptTokens: 0,
      responseTokens: 0,
      thoughtTokens: 0,
      totalTokens: 0,
      cachedTokens: 0,
      cacheCreationTokens: 0,
      requestCount: 0,
      roundPromptTokens: 0,
      roundResponseTokens: 0,
      roundThoughtTokens: 0,
      roundTotalTokens: 0,
      roundRequestCount: 0,
      modelId,
      modelDisplayName,
      totalTimeMs: 0,
      lastTurnTimeMs: 0,
      minTurnTimeMs: 0,
      maxTurnTimeMs: 0,
      roundTotalTimeMs: 0,
    };
  }

  clearDelta(): void {
    this.lastDelta = emptyDelta();
  }

  recordOpenAI(usage?: OpenAIUsage): void {
    if (!usage) return this.clearDelta();
    const details = usage.input_tokens_details;
    const ttl = details?.cache_write_tokens_details;
    const extended = ttl?.ttl_12h_tokens ?? 0;
    this.recordTokens({
      promptTokens: usage.input_tokens,
      responseTokens: usage.output_tokens,
      thoughtTokens: usage.output_tokens_details?.reasoning_tokens,
      totalTokens: usage.total_tokens ?? usage.input_tokens + usage.output_tokens,
      cachedTokens: details?.cached_tokens,
      cacheCreationTokens: details?.cache_write_tokens ?? (ttl?.ttl_30m_tokens ?? 0) + extended,
      longCacheCreationTokens: extended,
    });
  }

  recordClaude(usage?: Partial<ClaudeUsage>, thoughtTokens = 0): void {
    if (!usage) return this.clearDelta();
    const extended = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const writes = usage.cache_creation_input_tokens ??
      (usage.cache_creation?.ephemeral_5m_input_tokens ?? 0) + extended;
    const reads = usage.cache_read_input_tokens ?? 0;
    this.recordTokens({
      promptTokens: usage.input_tokens,
      responseTokens: usage.output_tokens,
      thoughtTokens,
      totalTokens: (usage.input_tokens ?? 0) + reads + writes + (usage.output_tokens ?? 0),
      cachedTokens: reads,
      cacheCreationTokens: writes,
      longCacheCreationTokens: extended,
    });
  }

  recordGemini(usage?: GenerateContentResponseUsageMetadata, modelVersion?: string): void {
    if (!usage) return this.clearDelta();
    this.recordTokens({
      promptTokens: usage.promptTokenCount,
      responseTokens: usage.candidatesTokenCount,
      thoughtTokens: usage.thoughtsTokenCount,
      totalTokens: usage.totalTokenCount,
      cachedTokens: usage.cachedContentTokenCount,
    }, modelVersion);
  }

  recordTokens(usage: Partial<GeminiTokenDelta>, modelVersion?: string): void {
    const p = usage.promptTokens ?? 0;
    const r = usage.responseTokens ?? 0;
    const t = usage.thoughtTokens ?? 0;
    const total = usage.totalTokens ?? p + r + t;
    this.stats.promptTokens += p;
    this.stats.responseTokens += r;
    this.stats.thoughtTokens += t;
    this.stats.totalTokens += total;
    this.stats.cachedTokens += usage.cachedTokens ?? 0;
    this.stats.cacheCreationTokens += usage.cacheCreationTokens ?? 0;
    this.stats.longCacheCreationTokens =
      (this.stats.longCacheCreationTokens ?? 0) + (usage.longCacheCreationTokens ?? 0);
    // Price each call before aggregating. A game's combined prompt length
    // can cross a tier even when every individual request is short.
    if (usage.costUsd !== undefined) {
      this.stats.costUsd = (this.stats.costUsd ?? 0) + usage.costUsd;
    } else if (this.stats.estimatedCostUsd !== null) {
      const cost = estimateRequestCostUsd(this.stats.modelId, usage, modelVersion);
      this.stats.estimatedCostUsd = cost === null ? null : (this.stats.estimatedCostUsd ?? 0) + cost;
    }
    this.stats.requestCount += 1;
    this.stats.roundPromptTokens += p;
    this.stats.roundResponseTokens += r;
    this.stats.roundThoughtTokens += t;
    this.stats.roundTotalTokens += total;
    this.stats.roundRequestCount += 1;
    this.lastDelta = {
      promptTokens: p,
      responseTokens: r,
      thoughtTokens: t,
      totalTokens: total,
      cachedTokens: usage.cachedTokens ?? 0,
      cacheCreationTokens: usage.cacheCreationTokens ?? 0,
      longCacheCreationTokens: usage.longCacheCreationTokens ?? 0,
      costUsd: usage.costUsd,
      turnTimeMs: 0,
    };
  }

  /**
   * Remember which model actually answered when it is not the one asked for
   * (a router such as OpenRouter's `openrouter/free` picks one per request).
   * Variant suffixes (":free") do not count as a substitution.
   */
  noteServedModel(served: string | null | undefined): void {
    const base = (id: string) => id.split(':')[0].toLowerCase();
    const differs = !!served && base(served) !== base(this.stats.modelId);
    this.stats.servedModel = differs ? served : undefined;
    this.lastDelta.servedModel = differs ? served : undefined;
  }

  recordTiming(turnTimeMs: number): void {
    this.stats.lastTurnTimeMs = turnTimeMs;
    this.stats.totalTimeMs += turnTimeMs;
    this.stats.roundTotalTimeMs += turnTimeMs;
    if (
      this.stats.minTurnTimeMs === 0 ||
      turnTimeMs < this.stats.minTurnTimeMs
    ) {
      this.stats.minTurnTimeMs = turnTimeMs;
    }
    if (turnTimeMs > this.stats.maxTurnTimeMs) {
      this.stats.maxTurnTimeMs = turnTimeMs;
    }
    this.lastDelta.turnTimeMs = turnTimeMs;
  }

  resetRound(): void {
    this.stats.roundPromptTokens = 0;
    this.stats.roundResponseTokens = 0;
    this.stats.roundThoughtTokens = 0;
    this.stats.roundTotalTokens = 0;
    this.stats.roundRequestCount = 0;
    this.stats.roundTotalTimeMs = 0;
  }
}
