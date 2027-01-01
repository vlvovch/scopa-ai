// Node.js HTTP server: the free AI's proxy with rate limiting. Clients that
// name a model are served through OpenAI or OpenRouter (chat.ts), older ones
// through Gemini (gemini.ts).

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { GameQuota, GameSpend, BodyTooLargeError, costOfUsage, readBody, type MoveUsage } from './limits.js';
import { GEMINI_PRICES, GEMINI_URL, geminiRequestBody, type MoveRequest } from './gemini.js';
import { CHAT_URLS, FREE_AI_MODELS, FREE_AI_PRICES, chatRequestBody, moveFromChatCompletion, type Upstream } from './chat.js';

// Configuration
const PORT = parseInt(process.env.PORT || '3101', 10);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
// The named models go through OpenAI with OPENAI_API_KEY, or else through
// OpenRouter with OPENROUTER_API_KEY; with neither they are refused.
const CHAT_UPSTREAM: { upstream: Upstream; key: string } | null = process.env.OPENAI_API_KEY
  ? { upstream: 'openai', key: process.env.OPENAI_API_KEY }
  : process.env.OPENROUTER_API_KEY
    ? { upstream: 'openrouter', key: process.env.OPENROUTER_API_KEY }
    : null;
/** A chat answer that has not come in this time is given up (the client shows an error and can try again). */
const CHAT_TIMEOUT_MS = 60_000;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || '*')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const GAMES_PER_DAY = 3;
// Shared cap on everyone's games per UTC day: the bill has a ceiling no
// matter how many players show up (each game is a few tens of cents).
// (a malformed value falls back to 60: NaN would never trip the cap)
const GLOBAL_GAMES_PER_DAY = parseInt(process.env.GLOBAL_GAMES_PER_DAY || '60', 10) || 60;
const CLEANUP_INTERVAL_MS = 60 * 1000; // 1 minute

// In-memory quotas (per player and shared), see limits.ts
const quota = new GameQuota(GAMES_PER_DAY, GLOBAL_GAMES_PER_DAY);

// What one game may cost, and how big a request may be (limits.ts). Real
// requests are 10 to 30 KB: the conversation starts over every round.
const GAME_SPEND_CAP_USD = parseFloat(process.env.GAME_SPEND_CAP_USD || '2') || 2;
const MAX_IN_FLIGHT_PER_GAME = 2;
const MAX_BODY_BYTES = 128 * 1024;
const spend = new GameSpend(GAME_SPEND_CAP_USD, MAX_IN_FLIGHT_PER_GAME);

// Periodic cleanup of expired entries
setInterval(() => {
  const cleaned = quota.cleanup() + spend.cleanup();
  if (cleaned > 0) {
    console.log(`[cleanup] Removed ${cleaned} expired rate limit entries. Active: ${quota.activePlayers}`);
  }
}, CLEANUP_INTERVAL_MS);

function corsHeaders(origin: string | undefined): Record<string, string> {
  const allowAnyOrigin = ALLOWED_ORIGINS.includes('*');
  const allowedOrigin = allowAnyOrigin
    ? '*'
    : origin && ALLOWED_ORIGINS.includes(origin)
      ? origin
      : ALLOWED_ORIGINS[0] || 'null';

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function getFingerprint(req: IncomingMessage): string {
  // Use X-Forwarded-For (set by Caddy) for real client IP
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null)
    || req.socket.remoteAddress
    || 'unknown';
  const ua = req.headers['user-agent'] || 'unknown';
  const raw = `${ip}:${ua}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    const char = raw.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function getDateKey(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function sendJson(res: ServerResponse, status: number, data: unknown, extraHeaders: Record<string, string> = {}): void {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json', ...extraHeaders });
  res.end(body);
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin;
  const cors = corsHeaders(origin);

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    res.end();
    return;
  }

  // Parse URL path
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  // Only accept POST to /api/move
  if (req.method !== 'POST' || url.pathname !== '/api/move') {
    sendJson(res, 404, { error: 'not_found' }, cors);
    return;
  }

  try {
    const rawBody = await readBody(req, MAX_BODY_BYTES);
    const request: MoveRequest = JSON.parse(rawBody);
    const { systemInstruction, contents, responseJsonSchema, gameId } = request;

    if (!systemInstruction || !contents || !responseJsonSchema || !gameId) {
      sendJson(res, 400, { error: 'bad_request', message: 'Missing required fields' }, cors);
      return;
    }
    const models = request.model === undefined ? null : FREE_AI_MODELS[request.model];
    if (request.model !== undefined && !models) {
      sendJson(res, 400, { error: 'bad_request', message: `Unknown model ${String(request.model)}` }, cors);
      return;
    }
    // A named model is never answered by another one: the player was told who gets the game.
    if (models && !CHAT_UPSTREAM) {
      console.error(`[chat] ${request.model} asked for, but neither OPENAI_API_KEY nor OPENROUTER_API_KEY is set`);
      sendJson(res, 502, { error: 'api_error', message: 'The free AI is not available right now' }, cors);
      return;
    }

    // Quotas: the player's daily allowance, then the shared daily cap. The
    // client tells them apart by `scope` and shows the matching message.
    const dateKey = getDateKey();
    const decision = quota.admit(getFingerprint(req), gameId, dateKey);
    if (!decision.ok) {
      if (decision.scope === 'global') {
        console.warn(`[quota] shared daily cap reached (${decision.globalUsed}/${decision.globalLimit} games)`);
      }
      sendJson(res, 429, {
        error: 'rate_limit',
        scope: decision.scope,
        gamesUsed: decision.gamesUsed,
        gamesLimit: decision.gamesLimit,
        globalGamesUsed: decision.globalUsed,
        globalGamesLimit: decision.globalLimit,
      }, cors);
      return;
    }

    // What this game may still cost, and no more than two of its requests at once
    const refusal = spend.start(gameId, dateKey);
    if (refusal) {
      console.warn(`[spend] game refused (${refusal}): $${spend.spent(gameId, dateKey).toFixed(2)} of $${GAME_SPEND_CAP_USD}`);
      sendJson(res, 429, {
        error: 'rate_limit',
        scope: 'game',
        message: refusal === 'spent' ? 'This game has used its share of the free AI' : 'One move at a time',
        gamesUsed: decision.gamesUsed,
        gamesLimit: decision.gamesLimit,
      }, cors);
      return;
    }
    let usage: MoveUsage | undefined;
    const prices = models ? FREE_AI_PRICES[request.model as string] : GEMINI_PRICES;
    try {
      if (models && CHAT_UPSTREAM) {
        const { upstream, key } = CHAT_UPSTREAM;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
        let chatResponse: Response;
        try {
          chatResponse = await fetch(CHAT_URLS[upstream], {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${key}`,
              'Content-Type': 'application/json',
              ...(upstream === 'openrouter' ? { 'HTTP-Referer': 'https://playscopa.net', 'X-Title': 'Scopa AI free opponent' } : {}),
            },
            body: JSON.stringify(chatRequestBody(request, upstream, models[upstream])),
            signal: controller.signal,
          });
        } catch (error) {
          console.error(`[chat] ${upstream} request failed:`, error instanceof Error ? error.message : error);
          sendJson(res, 502, { error: 'api_error', message: `${upstream} did not answer` }, cors);
          return;
        } finally {
          clearTimeout(timer);
        }
        if (!chatResponse.ok) {
          console.error(`[chat] ${upstream} error:`, chatResponse.status, (await chatResponse.text()).slice(0, 500));
          sendJson(res, 502, { error: 'api_error', message: `${upstream} returned ${chatResponse.status}` }, cors);
          return;
        }
        const move = moveFromChatCompletion(await chatResponse.json() as Parameters<typeof moveFromChatCompletion>[0]);
        usage = move.usageMetadata;
        sendJson(res, 200, { ...move, gamesUsed: decision.gamesUsed, gamesLimit: decision.gamesLimit }, cors);
        return;
      }

      // Call Gemini API
      const geminiResponse = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(geminiRequestBody(request)),
      });

      if (!geminiResponse.ok) {
        const errorText = await geminiResponse.text();
        console.error('Gemini API error:', geminiResponse.status, errorText);
        sendJson(res, 502, {
          error: 'api_error',
          message: `Gemini API returned ${geminiResponse.status}`,
        }, cors);
        return;
      }

      const geminiResult = await geminiResponse.json() as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: Record<string, unknown>;
      };

      const text = geminiResult.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const usageMetadata = geminiResult.usageMetadata || {};
      usage = usageMetadata as MoveUsage;

      sendJson(res, 200, {
        text,
        usageMetadata,
        gamesUsed: decision.gamesUsed,
        gamesLimit: decision.gamesLimit,
      }, cors);
    } finally {
      spend.finish(gameId, dateKey, costOfUsage(usage, prices));
    }

  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      sendJson(res, 413, { error: 'too_large', message: error.message }, { ...cors, Connection: 'close' });
      return;
    }
    console.error('Server error:', error);
    sendJson(res, 500, {
      error: 'internal_error',
      message: error instanceof Error ? error.message : 'Unknown error',
    }, cors);
  }
});

if (!GEMINI_API_KEY) {
  console.warn('WARNING: GEMINI_API_KEY not set. Requests from older clients will fail.');
}
if (!CHAT_UPSTREAM) {
  console.warn('WARNING: neither OPENAI_API_KEY nor OPENROUTER_API_KEY set. Requests naming a model will fail.');
}

server.listen(PORT, () => {
  console.log(`Scopa AI Proxy running on port ${PORT}`);
  console.log(`Rate limit: ${GAMES_PER_DAY} games/day per user, ${GLOBAL_GAMES_PER_DAY} games/day shared`);
  console.log(`Per game: at most $${GAME_SPEND_CAP_USD}, ${MAX_IN_FLIGHT_PER_GAME} requests at once; requests up to ${MAX_BODY_BYTES / 1024} KB`);
  console.log(`CORS origins: ${ALLOWED_ORIGINS.join(', ')}`);
  console.log(`Named models through: ${CHAT_UPSTREAM?.upstream ?? 'nothing (no key)'}; older clients through Gemini`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down...');
  server.close(() => process.exit(0));
});

process.on('SIGTERM', () => {
  console.log('Shutting down...');
  server.close(() => process.exit(0));
});
