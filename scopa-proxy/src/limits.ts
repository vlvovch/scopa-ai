// Daily quotas for the free-AI proxy, counted in distinct games per UTC
// day: an allowance per player (fingerprint) and a shared cap on the total,
// so a busy day cannot run the bill open-ended; below them, what one game
// may cost and how big a request may be. Everything is in memory: a restart
// forgets the counts, which errs on the generous side.

export type QuotaScope = 'user' | 'global';

export interface QuotaDecision {
  ok: boolean;
  /** Which allowance refused a new game (absent when ok). */
  scope?: QuotaScope;
  /** This player's games today, the per-player allowance. */
  gamesUsed: number;
  gamesLimit: number;
  /** Everyone's games today, the shared cap. */
  globalUsed: number;
  globalLimit: number;
}

interface PlayerEntry {
  gameIds: string[];
  expires: number;
}

/** Expiry for a day's entries: the next UTC midnight plus an hour of slack. */
export function expiryFor(dateKey: string): number {
  const next = new Date(`${dateKey}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  next.setUTCHours(1, 0, 0, 0);
  return next.getTime();
}

export class GameQuota {
  private readonly players = new Map<string, PlayerEntry>();
  private day = { dateKey: '', gameIds: new Set<string>() };

  constructor(readonly perPlayer: number, readonly total: number) {}

  /**
   * Count a request for `gameId` from `fingerprint` on `dateKey`. A game
   * already counted passes; a new one is admitted only while both the
   * player's allowance and the shared cap have room, and is then counted
   * against both.
   */
  admit(fingerprint: string, gameId: string, dateKey: string): QuotaDecision {
    if (this.day.dateKey !== dateKey) this.day = { dateKey, gameIds: new Set() };
    const key = `${fingerprint}:${dateKey}`;
    const entry = this.players.get(key);
    const gameIds = entry ? entry.gameIds : [];
    const newForPlayer = !gameIds.includes(gameId);
    const newForAll = !this.day.gameIds.has(gameId);
    const state = {
      gamesUsed: gameIds.length,
      gamesLimit: this.perPlayer,
      globalUsed: this.day.gameIds.size,
      globalLimit: this.total,
    };
    if (newForPlayer && gameIds.length >= this.perPlayer) return { ok: false, scope: 'user', ...state };
    if (newForAll && this.day.gameIds.size >= this.total) return { ok: false, scope: 'global', ...state };
    if (newForPlayer) {
      gameIds.push(gameId);
      this.players.set(key, { gameIds, expires: expiryFor(dateKey) });
    }
    if (newForAll) this.day.gameIds.add(gameId);
    return { ok: true, ...state, gamesUsed: gameIds.length, globalUsed: this.day.gameIds.size };
  }

  /** Drop the player entries of past days; returns how many were dropped. */
  cleanup(now: number = Date.now()): number {
    let dropped = 0;
    for (const [key, entry] of this.players) {
      if (entry.expires <= now) {
        this.players.delete(key);
        dropped += 1;
      }
    }
    return dropped;
  }

  get activePlayers(): number {
    return this.players.size;
  }
}

// What one game may cost. The quotas above count games, not requests: inside
// a game it has admitted, a script could send long requests in a loop. So
// each game's spending is added up from the token counts the model reports,
// and a game that reached the cap is refused for the rest of the day; with at
// most two requests of a game under way at once, a burst cannot run far past
// the check. A whole game costs well under the cap (about 25 cents with
// GPT-6.2 Sol, about $1 for a long one without the cache discount).

/** List prices in US dollars per million tokens; cache discounts are ignored, so the count errs high. */
export interface TokenPrices {
  input: number;
  output: number;
}

/** The usage fields both upstreams' answers carry (Gemini's names; chat.ts maps OpenAI's onto them). */
export interface MoveUsage {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
}

/** What an answer cost: the prompt at the input price, the answer and its thinking at the output price. */
export function costOfUsage(usage: MoveUsage | undefined, prices: TokenPrices): number {
  const count = (value: unknown) => (typeof value === 'number' && value > 0 ? value : 0);
  const output = count(usage?.candidatesTokenCount) + count(usage?.thoughtsTokenCount);
  return (count(usage?.promptTokenCount) * prices.input + output * prices.output) / 1_000_000;
}

export type SpendRefusal = 'spent' | 'busy';

interface GameEntry {
  usd: number;
  inFlight: number;
  expires: number;
}

export class GameSpend {
  private readonly games = new Map<string, GameEntry>();

  constructor(readonly capUsd: number, readonly maxInFlight: number) {}

  /** Before a request is sent on: null to go ahead (then call finish), or why it is refused. */
  start(gameId: string, dateKey: string): SpendRefusal | null {
    const key = `${gameId}:${dateKey}`;
    const entry = this.games.get(key) ?? { usd: 0, inFlight: 0, expires: expiryFor(dateKey) };
    if (entry.usd >= this.capUsd) return 'spent';
    if (entry.inFlight >= this.maxInFlight) return 'busy';
    entry.inFlight += 1;
    this.games.set(key, entry);
    return null;
  }

  /** After the answer (or the failure, at no cost): what it cost. */
  finish(gameId: string, dateKey: string, usd: number): void {
    const entry = this.games.get(`${gameId}:${dateKey}`);
    if (!entry) return;
    entry.inFlight = Math.max(0, entry.inFlight - 1);
    entry.usd += usd;
  }

  /** What this game has cost today. */
  spent(gameId: string, dateKey: string): number {
    return this.games.get(`${gameId}:${dateKey}`)?.usd ?? 0;
  }

  /** Drop the entries of past days; returns how many were dropped. */
  cleanup(now: number = Date.now()): number {
    let dropped = 0;
    for (const [key, entry] of this.games) {
      if (entry.expires <= now && entry.inFlight === 0) {
        this.games.delete(key);
        dropped += 1;
      }
    }
    return dropped;
  }
}

/** A request body over the size limit. */
export class BodyTooLargeError extends Error {
  constructor(readonly limit: number) {
    super(`Request body over ${limit} bytes`);
    this.name = 'BodyTooLargeError';
  }
}

/**
 * The request body as text, refused with BodyTooLargeError as soon as it
 * passes `limit` bytes (what is sent after that is read and dropped, so the
 * answer can still be written).
 */
export function readBody(stream: NodeJS.ReadableStream, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let refused = false;
    stream.on('data', (chunk: Buffer | string) => {
      if (refused) return;
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      size += buffer.length;
      if (size > limit) {
        refused = true;
        chunks.length = 0;
        reject(new BodyTooLargeError(limit));
        return;
      }
      chunks.push(buffer);
    });
    stream.on('end', () => { if (!refused) resolve(Buffer.concat(chunks).toString('utf-8')); });
    stream.on('error', (error) => { if (!refused) reject(error); });
  });
}
