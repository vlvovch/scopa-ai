// The Free AI's name on screen: GPT-6.2 Sol since 2026-12-31, while the
// games recorded against it before (model id gemini-3-flash-preview) keep
// Gemini's name and icon in the statistics.
import { describe, it, expect } from 'vitest';
import { FREE_AI_MODEL, FREE_AI_STATS_ID, freeAIModelName, isFormerFreeAIModel } from './freeAI';
import { getAIDisplayNameText } from '../components/UI/AIPlayerLabel';
import { estimateCostUsd } from './pricing';

describe('the Free AI on screen', () => {
  it('is GPT-6.2 Sol now, Gemini for the games recorded before the switch', () => {
    expect(freeAIModelName(FREE_AI_MODEL)).toBe('GPT-6.2 Sol');
    expect(freeAIModelName(undefined)).toBe('GPT-6.2 Sol');
    expect(isFormerFreeAIModel('gemini-3-flash-preview')).toBe(true);
    expect(getAIDisplayNameText('gemini-free', FREE_AI_MODEL, false)).toBe('⬡ GPT-6.2 Sol');
    expect(getAIDisplayNameText('gemini-free', 'gemini-3-flash-preview', false)).toBe('✦ Gemini 3 Flash Preview');
  });

  it('shows no cost: its statistics carry an id the price table does not know', () => {
    expect(estimateCostUsd({
      modelId: FREE_AI_STATS_ID, modelDisplayName: 'GPT-6.2 Sol',
      inputTokens: 1000, outputTokens: 100, thinkingTokens: 0, cachedTokens: 0, totalTokens: 1100, requestCount: 1,
    } as unknown as Parameters<typeof estimateCostUsd>[0])).toBeNull();
  });
});
