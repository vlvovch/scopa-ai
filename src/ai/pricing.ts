// Standard paid text rates in USD per million tokens, checked 2027-01-01.
// https://developers.openai.com/api/docs/pricing
// https://platform.claude.com/docs/en/about-claude/pricing
// https://ai.google.dev/gemini-api/docs/pricing
import type { GeminiTokenDelta, GeminiTokenStats } from './tokenStats';

interface Rates {
  input: number;
  output: number;
  cached?: number; // No discount unless the model lists a cached input price.
}

interface Price extends Rates {
  long?: Rates & { above: number };
  paidWrites?: boolean; // OpenAI models with separate 30m / 12h write prices
}

// The long-context tier applies to the entire request, including cache traffic.
function gptRates(input: number, output: number, cached?: number, paidWrites = false): Price {
  return {
    input, output, cached, paidWrites,
    long: { above: 272_000, input: 2 * input, output: 1.5 * output, cached: 2 * (cached ?? input) },
  };
}

const PRICES: Record<string, Price> = {
  // OpenAI
  'gpt-6.3-astra': gptRates(8, 40, 0.4, true),
  'gpt-6.2-astra': gptRates(8, 40, 0.4, true),
  'gpt-6.2-sol': gptRates(2, 10, 0.1, true),
  'gpt-6.1-terra': gptRates(1, 5, 0.05, true),
  'gpt-6.1-sol': gptRates(2, 10, 0.1, true),
  'gpt-6-astra': gptRates(10, 50, 1, true),
  'gpt-6-sol': gptRates(2, 10, 0.2, true),
  'gpt-6-luna': gptRates(0.1, 0.5, 0.01, true),
  'gpt-5.6-sol': gptRates(5, 30, 0.5, true),
  'gpt-5.6-terra': gptRates(2, 12, 0.2, true),
  'gpt-5.6-luna': gptRates(0.2, 1.2, 0.02, true),
  'gpt-5.5-pro': gptRates(30, 180),
  'gpt-5.5': gptRates(5, 30, 0.5),
  'gpt-5.4-pro': gptRates(30, 180),
  'gpt-5.4': gptRates(2.5, 15, 0.25),
  'gpt-5.4-mini': { input: 0.75, output: 4.5, cached: 0.075 },
  'gpt-5.4-nano': { input: 0.2, output: 1.25, cached: 0.02 },
  'gpt-5.2': { input: 1.75, output: 14, cached: 0.175 },
  'gpt-5.2-pro': { input: 21, output: 168 },
  'gpt-5.1': { input: 1.25, output: 10, cached: 0.125 },
  'gpt-5-pro': { input: 15, output: 120 },
  'gpt-5-mini': { input: 0.25, output: 2, cached: 0.025 },
  'gpt-5-nano': { input: 0.05, output: 0.4, cached: 0.005 },
  'gpt-5': { input: 1.25, output: 10, cached: 0.125 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6, cached: 0.1 },
  'gpt-4.1-nano': { input: 0.1, output: 0.4, cached: 0.025 },
  'gpt-4.1': { input: 2, output: 8, cached: 0.5 },
  'gpt-4o-mini': { input: 0.15, output: 0.6, cached: 0.075 },
  'gpt-4o': { input: 2.5, output: 10, cached: 1.25 },
  'gpt-4-turbo': { input: 10, output: 30 },
  'o1': { input: 15, output: 60, cached: 7.5 },
  'o1-mini': { input: 1.1, output: 4.4, cached: 0.55 },
  'o1-pro': { input: 150, output: 600 },
  'o3-mini': { input: 1.1, output: 4.4, cached: 0.55 },
  'o3-pro': { input: 20, output: 80 },
  'o3': { input: 2, output: 8, cached: 0.5 },
  'o4-mini': { input: 1.1, output: 4.4, cached: 0.275 },

  // Anthropic
  'claude-fable-5-2': { input: 8, output: 40, cached: 0.2 },
  'claude-mythos-5-2': { input: 8, output: 40, cached: 0.2 },
  'claude-fable-5-1': { input: 10, output: 50, cached: 0.25 },
  'claude-mythos-5-1': { input: 10, output: 50, cached: 0.25 },
  'claude-fable-5': { input: 10, output: 50, cached: 1 },
  'claude-mythos-5': { input: 10, output: 50, cached: 1 },
  'claude-opus-5-6': { input: 4, output: 20, cached: 0.2 },
  'claude-opus-5-5': { input: 4, output: 20, cached: 0.2 },
  'claude-opus-5': { input: 5, output: 25, cached: 0.5 },
  'claude-opus-4-8': { input: 5, output: 25, cached: 0.5 },
  'claude-opus-4-7': { input: 5, output: 25, cached: 0.5 },
  'claude-opus-4-6': { input: 5, output: 25, cached: 0.5 },
  'claude-opus-4-5': { input: 5, output: 25, cached: 0.5 },
  'claude-opus-4-1': { input: 15, output: 75, cached: 1.5 },
  'claude-opus-4': { input: 15, output: 75, cached: 1.5 },
  'claude-sonnet-5-6': { input: 2, output: 10, cached: 0.1 },
  'claude-sonnet-5-5': { input: 2, output: 10, cached: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10, cached: 0.2 },
  'claude-sonnet-4-6': { input: 3, output: 15, cached: 0.3 },
  'claude-sonnet-4-5': { input: 3, output: 15, cached: 0.3 },
  'claude-sonnet-4': { input: 3, output: 15, cached: 0.3 },
  'claude-3-7-sonnet': { input: 3, output: 15, cached: 0.3 },
  'claude-haiku-5-5': {
    input: 0.1, output: 0.5, cached: 0.01,
    long: { above: 100_000, input: 0.5, output: 2.5, cached: 0.05 },
  },
  'claude-haiku-4-5': { input: 1, output: 5, cached: 0.1 },
  'claude-3-5-haiku': { input: 0.8, output: 4, cached: 0.08 },

  // Gemini. Google routes 3.7 Flash to 3.8 and 3.5 Flash to 3.6.
  'gemini-4-carbon': { input: 4, output: 20, cached: 0.2 },
  'gemini-4-neon': { input: 3, output: 15, cached: 0.15 },
  'gemini-helium': { input: 1.5, output: 7.5, cached: 0.075 },
  'gemini-4-hydrogen': { input: 1.5, output: 7.5, cached: 0.075 },
  'gemini-3.8-flash': { input: 1.5, output: 7.5, cached: 0.15 },
  'gemini-3.7-flash': { input: 1.5, output: 7.5, cached: 0.15 },
  'gemini-3.6-flash': { input: 1.5, output: 7.5, cached: 0.15 },
  'gemini-3.5-flash-lite': { input: 0.3, output: 2.5, cached: 0.03 },
  'gemini-3.5-flash': { input: 1.5, output: 7.5, cached: 0.15 },
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.5, cached: 0.025 },
  'gemini-3.1-pro': {
    input: 2, output: 12, cached: 0.2,
    long: { above: 200_000, input: 4, output: 18, cached: 0.4 },
  },
  'gemini-2.5-flash-lite': { input: 0.1, output: 0.4, cached: 0.01 },
  'gemini-2.5-flash': { input: 0.3, output: 2.5, cached: 0.03 },
  'gemini-2.5-pro': {
    input: 1.25, output: 10, cached: 0.125,
    long: { above: 200_000, input: 2.5, output: 15, cached: 0.25 },
  },
  'gemini-2.0-flash': { input: 0.1, output: 0.4, cached: 0.025 },
};

function priceFor(modelId: string): Price | undefined {
  // Only remove known snapshot/version suffixes. A new Pro or Lite variant
  // must never silently inherit the base model's price.
  let id = modelId.toLowerCase().replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, '');
  if (/^(models\/)?gemini-/.test(id)) {
    id = id.replace(/^models\//, '').replace(/-(?:preview|latest|\d{3})$/, '').replace(/-thinking$/, '');
  }
  return Object.prototype.hasOwnProperty.call(PRICES, id) ? PRICES[id] : undefined;
}

/** Estimate one API call. TokenTracker sums the unrounded results across turns. */
export function estimateRequestCostUsd(
  modelId: string,
  usage: Partial<GeminiTokenDelta> & { requestCount?: number },
  modelVersion?: string,
): number | null {
  const claude = /^claude-/i.test(modelId);
  const gemini = /^(models\/)?gemini-/i.test(modelId);
  // A floating Gemini alias (e.g. gemini-flash-latest) can resolve to a
  // different model over time. Prefer the version in this response.
  const price = (gemini && modelVersion && priceFor(modelVersion)) || priceFor(modelId);
  if (!price) return null;

  const prompt = usage.promptTokens ?? 0;
  const reads = usage.cachedTokens ?? 0;
  const writes = usage.cacheCreationTokens ?? 0;
  const extended = Math.min(writes, usage.longCacheCreationTokens ?? 0);
  // Claude reports uncached input separately. OpenAI and Gemini include
  // cache traffic in the prompt count.
  const context = claude ? prompt + reads + writes : prompt;
  // Old snapshots have totals only. Their combined length is no evidence
  // of a single long request, so keep the standard estimate in that case.
  const single = (usage.requestCount ?? 1) <= 1;
  const rates = single && price.long && context > price.long.above ? price.long : price;
  const uncached = Math.max(0, context - reads - writes);
  const input = uncached * rates.input + reads * (rates.cached ?? rates.input);
  // 5m / 1h on Claude, 30m / 12h on GPT-5.6 and newer. Other models
  // charge regular input for writes.
  const writeCost = (claude || price.paidWrites)
    ? ((writes - extended) * 1.25 + extended * (claude ? 2 : 2.5)) * rates.input
    : writes * rates.input;
  // OpenAI and Claude already include reasoning in their output tokens.
  const output = (usage.responseTokens ?? 0) + (gemini ? (usage.thoughtTokens ?? 0) : 0);
  return (input + writeCost + output * rates.output) / 1_000_000;
}

/** True when the provider reported the spend itself (OpenRouter). */
export function isExactCost(stats: GeminiTokenStats): boolean {
  return typeof stats.costUsd === 'number';
}

export function estimateCostUsd(stats: GeminiTokenStats): number | null {
  if (typeof stats.costUsd === 'number') return stats.costUsd;
  if (stats.estimatedCostUsd !== undefined) return stats.estimatedCostUsd;
  return estimateRequestCostUsd(stats.modelId, stats);
}

/** Format an estimated cost for display, e.g. "$0.0042". */
export function formatCostUsd(cost: number): string {
  if (cost >= 1) return `$${cost.toFixed(2)}`;
  if (cost >= 0.01) return `$${cost.toFixed(3)}`;
  return `$${cost.toFixed(4)}`;
}
