// The seat a player keeps in an online room, as the multiplayer hooks store it:
// one for each game, also while that game is not on screen.
import { DEFAULT_GAME, gameFromRoomCode, type GameId } from '../games/gameSelection';
import { storage } from '../platform/storage';

/** The room in which the player's seat in this game is kept, if any. */
export function storedRoom(game: GameId): string | null {
  try {
    return JSON.parse(storage.get(`${game}-mp-session`) ?? 'null')?.roomCode ?? null;
  } catch {
    return null; // Unreadable, or the browser denies site storage
  }
}

/** Whether joining this room gives up a seat kept in another one of its game. */
export function replacesSeat(code: string): boolean {
  const room = storedRoom(gameFromRoomCode(code) ?? DEFAULT_GAME);
  return room !== null && room !== code;
}
