// AI Module - Export all AI implementations

import { randomAI, createRandomAI } from './random';
import { heuristicAI, createHeuristicAI } from './heuristic';
import { expertAI, createExpertAI, selectExpertMoveWithState, type ExpertOptions } from './expert';
import { getGeminiAI, isGeminiAvailable, createGeminiAI, fetchGeminiModels, getCachedGeminiModels, getDefaultGeminiModel, getGeminiTokenStats, getGeminiTokenDelta, resetGeminiTokenStats, startGeminiRound, endGeminiRound, clearGeminiCache, type GeminiModelInfo, type GeminiTokenStats, type GeminiTokenDelta } from './gemini';
import { getGeminiSingleTurnAI, createGeminiSingleTurnAI, getGeminiSingleTurnTokenStats, getGeminiSingleTurnTokenDelta, resetGeminiSingleTurnTokenStats, startGeminiSingleTurnRound, endGeminiSingleTurnRound, clearGeminiSingleTurnCache } from './gemini-singleturn';
import { getOpenAI, isOpenAIAvailable, createOpenAI, fetchOpenAIModels, getCachedOpenAIModels, getDefaultOpenAIModel, getOpenAITokenStats, getOpenAITokenDelta, resetOpenAITokenStats, startOpenAIRound, endOpenAIRound, clearOpenAICache, type OpenAIModelInfo, type OpenAITokenStats, type OpenAITokenDelta } from './openai';
import { getOpenAISingleTurnAI, createOpenAISingleTurnAI, getOpenAISingleTurnTokenStats, getOpenAISingleTurnTokenDelta, resetOpenAISingleTurnTokenStats, startOpenAISingleTurnRound, endOpenAISingleTurnRound, clearOpenAISingleTurnCache } from './openai-singleturn';
import { getClaudeAI, isClaudeAvailable, createClaudeAI, fetchClaudeModels, getCachedClaudeModels, getDefaultClaudeModel, getClaudeTokenStats, getClaudeTokenDelta, resetClaudeTokenStats, startClaudeRound, endClaudeRound, clearClaudeCache, type ClaudeModelInfo, type ClaudeTokenStats, type ClaudeTokenDelta } from './claude';
import { getClaudeSingleTurnAI, createClaudeSingleTurnAI, getClaudeSingleTurnTokenStats, getClaudeSingleTurnTokenDelta, resetClaudeSingleTurnTokenStats, startClaudeSingleTurnRound, endClaudeSingleTurnRound, clearClaudeSingleTurnCache } from './claude-singleturn';
import { getOpenRouterAI, isOpenRouterAvailable, fetchOpenRouterModels, getCachedOpenRouterModels, getDefaultOpenRouterModel, getOpenRouterTokenStats, getOpenRouterTokenDelta, resetOpenRouterTokenStats, startOpenRouterRound, endOpenRouterRound, cancelOpenRouterRequests, clearOpenRouterCache, type OpenRouterModelInfo, type OpenRouterConversationMode } from './openrouter';
import { getAppleAI, isAppleAvailable, cancelOnDeviceRequests, prewarmAppleAI } from './apple';
import { FREE_AI_MODEL_NAME } from '../../../ai/freeAI';
import { getGeminiFreeAI, isGeminiFreeAvailable, getGeminiFreeTokenStats, getGeminiFreeTokenDelta, resetGeminiFreeTokenStats, startGeminiFreeRound, endGeminiFreeRound, newGeminiFreeGame, clearGeminiFreeCache, getGeminiFreeRateLimitInfo, RateLimitError } from './gemini-free';

// Re-export types
export type { AIPlayer, AIContext, AIPlayerFactory, AsyncAIPlayer, LLMAIContext, AnyAIPlayer } from './types';
export { isAsyncAI } from './types';

// Re-export AI implementations
export { randomAI, createRandomAI };
export { heuristicAI, createHeuristicAI };
export { expertAI, createExpertAI, selectExpertMoveWithState };
export type { ExpertOptions };
export { getGeminiAI, isGeminiAvailable, createGeminiAI, fetchGeminiModels, getCachedGeminiModels, getDefaultGeminiModel, getGeminiTokenStats, getGeminiTokenDelta, resetGeminiTokenStats, startGeminiRound, endGeminiRound, clearGeminiCache };
export { getGeminiSingleTurnAI, createGeminiSingleTurnAI, getGeminiSingleTurnTokenStats, getGeminiSingleTurnTokenDelta, resetGeminiSingleTurnTokenStats, startGeminiSingleTurnRound, endGeminiSingleTurnRound, clearGeminiSingleTurnCache };
export { getOpenAI, isOpenAIAvailable, createOpenAI, fetchOpenAIModels, getCachedOpenAIModels, getDefaultOpenAIModel, getOpenAITokenStats, getOpenAITokenDelta, resetOpenAITokenStats, startOpenAIRound, endOpenAIRound, clearOpenAICache };
export { getOpenAISingleTurnAI, createOpenAISingleTurnAI, getOpenAISingleTurnTokenStats, getOpenAISingleTurnTokenDelta, resetOpenAISingleTurnTokenStats, startOpenAISingleTurnRound, endOpenAISingleTurnRound, clearOpenAISingleTurnCache };
export { getClaudeAI, isClaudeAvailable, createClaudeAI, fetchClaudeModels, getCachedClaudeModels, getDefaultClaudeModel, getClaudeTokenStats, getClaudeTokenDelta, resetClaudeTokenStats, startClaudeRound, endClaudeRound, clearClaudeCache };
export { getClaudeSingleTurnAI, createClaudeSingleTurnAI, getClaudeSingleTurnTokenStats, getClaudeSingleTurnTokenDelta, resetClaudeSingleTurnTokenStats, startClaudeSingleTurnRound, endClaudeSingleTurnRound, clearClaudeSingleTurnCache };
export { getOpenRouterAI, isOpenRouterAvailable, fetchOpenRouterModels, getCachedOpenRouterModels, getDefaultOpenRouterModel, getOpenRouterTokenStats, getOpenRouterTokenDelta, resetOpenRouterTokenStats, startOpenRouterRound, endOpenRouterRound, cancelOpenRouterRequests, clearOpenRouterCache };
export { getAppleAI, isAppleAvailable, cancelOnDeviceRequests, prewarmAppleAI };
export { getGeminiFreeAI, isGeminiFreeAvailable, getGeminiFreeTokenStats, getGeminiFreeTokenDelta, resetGeminiFreeTokenStats, startGeminiFreeRound, endGeminiFreeRound, newGeminiFreeGame, clearGeminiFreeCache, getGeminiFreeRateLimitInfo, RateLimitError };
export type { GeminiModelInfo, GeminiTokenStats, GeminiTokenDelta };
export type { OpenAIModelInfo, OpenAITokenStats, OpenAITokenDelta };
export type { ClaudeModelInfo, ClaudeTokenStats, ClaudeTokenDelta };
export type { OpenRouterModelInfo, OpenRouterConversationMode };

// Available sync AI players for selection
export const AI_PLAYERS = {
  random: randomAI,
  heuristic: heuristicAI,
  expert: expertAI,
} as const;

// All AI types (sync only - async AIs handled separately)
export type AIType = keyof typeof AI_PLAYERS;

// Extended AI type including async AIs and multiplayer
export type ExtendedAIType = AIType | 'gemini' | 'gemini-singleturn' | 'gemini-free' | 'openai' | 'openai-singleturn' | 'claude' | 'claude-singleturn' | 'openrouter' | 'openrouter-singleturn' | 'apple' | 'multiplayer';

// Display info for each AI (including async and multiplayer)
export const AI_INFO: Record<ExtendedAIType, { name: string; description: string; isAsync?: boolean; icon: string }> = {
  random: { name: 'Scimmietta', description: 'Plays randomly like a little monkey', icon: '🐒' },
  heuristic: { name: 'Furbo', description: 'Greedy strategy, prioritizes valuable captures', icon: '🦊' },
  expert: { name: 'Esperto', description: 'Advanced CPU using Monte Carlo tree search', icon: '🐍' },
  gemini: { name: 'Gemini 💬', description: 'Google AI with multi-turn chat (remembers context)', isAsync: true, icon: '✦' },
  'gemini-singleturn': { name: 'Gemini 1️⃣', description: 'Google AI with single requests (full history each turn)', isAsync: true, icon: '✦' },
  openai: { name: 'GPT 💬', description: 'OpenAI GPT with multi-turn conversation (remembers context)', isAsync: true, icon: '⬡' },
  'openai-singleturn': { name: 'GPT 1️⃣', description: 'OpenAI GPT with single requests (full history each turn)', isAsync: true, icon: '⬡' },
  claude: { name: 'Claude 💬', description: 'Anthropic Claude with multi-turn conversation (remembers context)', isAsync: true, icon: '🔮' },
  'claude-singleturn': { name: 'Claude 1️⃣', description: 'Anthropic Claude with single requests (full history each turn)', isAsync: true, icon: '🔮' },
  openrouter: { name: 'OpenRouter 💬', description: 'Any model via OpenRouter with multi-turn conversation (remembers context)', isAsync: true, icon: '⇄' },
  'openrouter-singleturn': { name: 'OpenRouter 1️⃣', description: 'Any model via OpenRouter with single requests (full history each turn)', isAsync: true, icon: '⇄' },
  'gemini-free': { name: FREE_AI_MODEL_NAME, description: 'Free AI with multi-turn chat + thinking (3 games/day)', isAsync: true, icon: '⬡' },
  apple: { name: 'Apple Intelligence', description: 'Runs on this device, works offline', isAsync: true, icon: '✦' },
  multiplayer: { name: 'Human', description: 'Online multiplayer opponent', icon: '👤' },
};

/**
 * Get list of available AI types based on API key availability
 */
export function getAvailableAITypes(): ExtendedAIType[] {
  const types: ExtendedAIType[] = ['random', 'heuristic', 'expert'];
  if (isGeminiFreeAvailable()) {
    types.push('gemini-free');
  }
  if (isGeminiAvailable()) {
    types.push('gemini');
    types.push('gemini-singleturn');
  }
  if (isOpenAIAvailable()) {
    types.push('openai');
    types.push('openai-singleturn');
  }
  if (isClaudeAvailable()) {
    types.push('claude');
    types.push('claude-singleturn');
  }
  if (isOpenRouterAvailable()) {
    types.push('openrouter');
    types.push('openrouter-singleturn');
  }
  if (isAppleAvailable()) {
    types.push('apple');
  }
  return types;
}

/**
 * Check if an AI type is the on-device model (Apple Intelligence, iOS app only)
 */
export function isOnDeviceAIType(aiType: ExtendedAIType): boolean {
  return aiType === 'apple';
}

/**
 * Check if an AI type is a Gemini variant (multi-turn or single-turn)
 */
export function isGeminiAIType(aiType: ExtendedAIType): boolean {
  return aiType === 'gemini' || aiType === 'gemini-singleturn';
}

/**
 * Check if an AI type is the free Gemini variant
 */
export function isGeminiFreeAIType(aiType: ExtendedAIType): boolean {
  return aiType === 'gemini-free';
}

/**
 * Check if an AI type is an OpenAI variant (multi-turn or single-turn)
 */
export function isOpenAIAIType(aiType: ExtendedAIType): boolean {
  return aiType === 'openai' || aiType === 'openai-singleturn';
}

/**
 * Check if an AI type is a Claude variant (multi-turn or single-turn)
 */
export function isClaudeAIType(aiType: ExtendedAIType): boolean {
  return aiType === 'claude' || aiType === 'claude-singleturn';
}

/**
 * Check if an AI type is an OpenRouter variant (multi-turn or single-turn)
 */
export function isOpenRouterAIType(aiType: ExtendedAIType): boolean {
  return aiType === 'openrouter' || aiType === 'openrouter-singleturn';
}
