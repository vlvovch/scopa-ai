// The Free AI: the opponent that needs no key, answered through our proxy
// (scopa-proxy) under the server's key. Since 2026-12-31 it is GPT-6.2 Sol
// (Esperto's level in Scopa and Furbo's in Briscola, played the way the Free
// AI plays: docs/decision-models.md); before, Gemini 3 Flash Preview. The
// opponent's internal id is still 'gemini-free': saved settings, statistics
// and the data notice know it by that name.
//
// The clients name the model in every request, and the proxy answers only
// with that model; a request without one (the iOS app 1.0.4, a page still in
// a browser's cache) is answered by Gemini, the recipient its notice names.

/** The model the proxy is asked for (scopa-proxy/src/chat.ts, FREE_AI_MODELS). */
export const FREE_AI_MODEL = 'gpt-6.2-sol';

/** Its name on screen. */
export const FREE_AI_MODEL_NAME = 'GPT-6.2 Sol';

/** The id the token statistics carry: not a priced model id, as the player pays nothing (src/ai/pricing.ts). */
export const FREE_AI_STATS_ID = 'free/gpt-6.2-sol';

/** The Free AI's model before 2026-12-31, as the games played against it were recorded. */
const FORMER_FREE_AI_MODEL = 'gemini-3-flash-preview';

/** Whether a recorded Free AI game was against the former model (Gemini), which keeps its own name and icon. */
export function isFormerFreeAIModel(model: string | undefined): boolean {
  return model === FORMER_FREE_AI_MODEL;
}

/** The on-screen name of the Free AI that played under this model id. */
export function freeAIModelName(model: string | undefined): string {
  return isFormerFreeAIModel(model) ? 'Gemini 3 Flash Preview' : FREE_AI_MODEL_NAME;
}
