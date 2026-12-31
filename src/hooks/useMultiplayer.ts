// useMultiplayer Hook - WebSocket connection management for multiplayer

import { useState, useCallback, useRef, useEffect } from 'react';
import type {
  ClientMessage,
  ServerMessage,
  MultiplayerPlayerId,
  MultiplayerMove,
  PlayerVisibleGameState,
  MultiplayerSession,
  ConnectionStatus,
} from '../games/scopa/multiplayer/types';
import { endOf, type OnlineGameEnd, type OnlineRoundEnd } from '../games/scopa/multiplayer/onlineEnd';
import { resolveWsUrl } from '../multiplayer/wsUrl';
import { storage } from '../platform/storage';

// Configuration
// Scopa server. Both games ship in one bundle, so every build carries both
// servers' URLs (Briscola: VITE_BRISCOLA_WS_URL) — see src/multiplayer/wsUrl.ts.
const WS_URL = resolveWsUrl(import.meta.env.VITE_WS_URL, 'ws://localhost:8080');
const RECONNECT_DELAY_MS = 2000;
const MAX_RECONNECT_ATTEMPTS = 8;
const PING_INTERVAL_MS = 30000;
const SESSION_STORAGE_KEY = 'scopa-mp-session';

export interface UseMultiplayerReturn {
  // Connection state
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  /** True from when a RECONNECT is sent until RECONNECT_SUCCESS or a
   *  terminal failure. connectionStatus flips to 'connected' as soon as
   *  the WS handshake completes (before the room is restored), so this is
   *  the reliable "still restoring the game" signal for the UI. */
  isReconnecting: boolean;

  // Room state
  roomCode: string | null;
  playerId: MultiplayerPlayerId | null;
  nickname: string;
  opponentNickname: string | null;
  isOpponentConnected: boolean;

  // Game settings
  targetScore: number;
  turnTimerEnabled: boolean;
  pileViewEnabled: boolean;
  pileStatsEnabled: boolean;

  // Game state
  gameState: PlayerVisibleGameState | null;

  // Timer state
  turnTimerSeconds: number | null;
  canForceMove: boolean;

  // Round/Game end
  roundEndData: OnlineRoundEnd | null;
  gameEndData: OnlineGameEnd | null;

  // Rematch
  newGameRequestedBy: MultiplayerPlayerId | null;

  // Mid-game restart
  restartRequestedBy: MultiplayerPlayerId | null;

  // Next round
  nextRoundRequests: Set<MultiplayerPlayerId>;

  // Last move (for animations/sounds)
  lastMove: {
    move: MultiplayerMove;
    byPlayer: MultiplayerPlayerId;
    pendingState: PlayerVisibleGameState; // State to apply after animation
  } | null;
  clearLastMove: () => void;
  applyPendingState: () => void;

  // Actions
  createRoom: (
    nickname: string,
    targetScore: number,
    turnTimerEnabled: boolean,
    roomOptions: Record<string, boolean>
  ) => void;
  joinRoom: (code: string, nickname: string) => void;
  playMove: (move: MultiplayerMove) => void;
  forceMove: () => void;
  requestNewGame: () => void;
  requestRestart: () => void;
  declineRestart: () => void;
  continueToNextRound: () => void;
  updateNickname: (nickname: string) => void;
  leaveRoom: () => void;
  clearRoundEnd: () => void;
  clearGameEnd: () => void;
}

export function useMultiplayer(): UseMultiplayerReturn {
  // WebSocket ref
  const wsRef = useRef<WebSocket | null>(null);
  // Timestamp of the last message from the server (any type, incl. PONG)
  const lastServerActivityRef = useRef(0);
  const probeTimeoutRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const pingIntervalRef = useRef<number | null>(null);

  // Connection state
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);
  // True between sending RECONNECT and its resolution. Lets the ERROR
  // handler tell a reconnect-rejection (stale room) apart from an
  // in-game error so only the former tears down the session and falls
  // back to the lobby.
  const reconnectPendingRef = useRef(false);

  // Room state
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<MultiplayerPlayerId | null>(null);
  const [nickname, setNickname] = useState('');
  const [opponentNickname, setOpponentNickname] = useState<string | null>(null);
  const [isOpponentConnected, setIsOpponentConnected] = useState(false);

  // Game settings
  const [targetScore, setTargetScore] = useState(11);
  const [turnTimerEnabled, setTurnTimerEnabled] = useState(false);
  // Host option: whether the captured-pile review modal is available.
  // Default OFF — between two humans piles are public info but you play
  // from memory; hosts opt in.
  const [pileViewEnabled, setPileViewEnabled] = useState(false);
  // Host option: whether the mid-game captured-pile stats badge is shown.
  // Default OFF — stats are revealed at the round-end summary instead.
  const [pileStatsEnabled, setPileStatsEnabled] = useState(false);

  // Game state
  const [gameState, setGameState] = useState<PlayerVisibleGameState | null>(null);

  // Timer state
  const [turnTimerSeconds, setTurnTimerSeconds] = useState<number | null>(null);
  const [canForceMove, setCanForceMove] = useState(false);
  const timerIntervalRef = useRef<number | null>(null);

  // Round/Game end
  const [roundEndData, setRoundEndData] = useState<UseMultiplayerReturn['roundEndData']>(null);
  const [gameEndData, setGameEndData] = useState<UseMultiplayerReturn['gameEndData']>(null);

  // Rematch
  const [newGameRequestedBy, setNewGameRequestedBy] = useState<MultiplayerPlayerId | null>(null);

  // Mid-game restart
  const [restartRequestedBy, setRestartRequestedBy] = useState<MultiplayerPlayerId | null>(null);

  // Next round
  const [nextRoundRequests, setNextRoundRequests] = useState<Set<MultiplayerPlayerId>>(new Set());

  // Last move (for animations/sounds)
  const [lastMove, setLastMove] = useState<UseMultiplayerReturn['lastMove']>(null);

  // Session ref for reconnection
  const sessionRef = useRef<MultiplayerSession | null>(null);

  // Ref to always have the latest handleServerMessage (avoids stale closure in WebSocket onmessage)
  const handleServerMessageRef = useRef<(message: ServerMessage) => void>(() => {});

  // ============================================================================
  // Session Persistence
  // ============================================================================

  const saveSession = useCallback((session: MultiplayerSession) => {
    sessionRef.current = session;
    try {
      storage.set(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // localStorage not available
    }
  }, []);

  const loadSession = useCallback((): MultiplayerSession | null => {
    try {
      const stored = storage.get(SESSION_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {
      // localStorage not available or invalid data
    }
    return null;
  }, []);

  const clearSession = useCallback(() => {
    sessionRef.current = null;
    try {
      storage.remove(SESSION_STORAGE_KEY);
    } catch {
      // localStorage not available
    }
  }, []);

  // Remembered with the session, so that a reload at the end of a match does not
  // count the match once more
  const noteEndSeen = useCallback((endSeen: boolean) => {
    const session = loadSession();
    if (session && !!session.endSeen !== endSeen) saveSession({ ...session, endSeen });
  }, [loadSession, saveSession]);

  // No turn is under way until the server starts the next one (TIMER_START)
  const stopTurnTimer = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setCanForceMove(false);
    setTurnTimerSeconds(null);
  }, []);

  // The server says when a turn begins and when its time is up; the seconds
  // in between are counted here
  const startTurnTimer = useCallback((seconds: number) => {
    stopTurnTimer();
    setTurnTimerSeconds(seconds);
    timerIntervalRef.current = window.setInterval(() => {
      setTurnTimerSeconds(prev => {
        if (prev === null || prev <= 1) {
          if (timerIntervalRef.current) {
            clearInterval(timerIntervalRef.current);
            timerIntervalRef.current = null;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [stopTurnTimer]);

  // ============================================================================
  // WebSocket Message Handling
  // ============================================================================

  const handleServerMessage = useCallback((message: ServerMessage) => {
    switch (message.type) {
      case 'ROOM_CREATED':
        setRoomCode(message.payload.roomCode);
        setPlayerId(message.payload.playerId);
        saveSession({
          sessionToken: message.payload.sessionToken,
          roomCode: message.payload.roomCode,
          playerId: message.payload.playerId,
          nickname,
        });
        break;

      case 'ROOM_JOINED':
        setRoomCode(message.payload.roomCode);
        setPlayerId(message.payload.playerId);
        setOpponentNickname(message.payload.opponentNickname);
        setIsOpponentConnected(true);
        setTargetScore(message.payload.targetScore);
        setTurnTimerEnabled(message.payload.turnTimerEnabled);
        setPileViewEnabled(message.payload.pileViewEnabled);
        setPileStatsEnabled(message.payload.pileStatsEnabled);
        saveSession({
          sessionToken: message.payload.sessionToken,
          roomCode: message.payload.roomCode,
          playerId: message.payload.playerId,
          nickname,
        });
        break;

      case 'OPPONENT_JOINED':
        setOpponentNickname(message.payload.opponentNickname);
        setIsOpponentConnected(true);
        break;

      case 'GAME_START':
        setGameState(message.payload.state);
        setRoundEndData(null);
        setGameEndData(null);
        setNewGameRequestedBy(null);
        break;

      case 'GAME_STATE':
        setGameState(message.payload.state);
        break;

      case 'MOVE_PLAYED':
        // Don't update game state immediately - store it for after animation
        // The animation effect in App.tsx will apply the pending state after animation completes
        // Stop local timer countdown (server will send TIMER_START for next turn)
        stopTurnTimer();
        // Track last move with pending state for animations
        setLastMove({
          move: message.payload.move,
          byPlayer: message.payload.move.player,
          pendingState: message.payload.state,
        });
        break;

      case 'ROUND_END':
        setRoundEndData({
          scores: message.payload.scores,
          cumulativeScores: message.payload.cumulativeScores,
          capturedCards: message.payload.capturedCards,
          scopaCaptures: message.payload.scopaCaptures,
          lastCapture: message.payload.lastCapture,
          remainingTableCards: message.payload.remainingTableCards,
        });
        break;

      case 'GAME_END':
        setGameEndData({
          winner: message.payload.winner,
          finalScores: message.payload.finalScores,
          roundScores: message.payload.roundScores,
          capturedCards: message.payload.capturedCards,
        });
        setRestartRequestedBy(null); // From here on it is a rematch
        noteEndSeen(true);
        break;

      case 'OPPONENT_DISCONNECTED':
        setIsOpponentConnected(false);
        break;

      case 'OPPONENT_RECONNECTED':
        setIsOpponentConnected(true);
        break;

      case 'RECONNECT_SUCCESS':
        // Restore all state after successful reconnection
        reconnectPendingRef.current = false;
        setIsReconnecting(false);
        setPlayerId(message.payload.playerId);
        setOpponentNickname(message.payload.opponentNickname);
        setIsOpponentConnected(message.payload.opponentConnected);
        setTargetScore(message.payload.targetScore);
        setTurnTimerEnabled(message.payload.turnTimerEnabled);
        setPileViewEnabled(message.payload.pileViewEnabled);
        setPileStatsEnabled(message.payload.pileStatsEnabled);
        // An answer to a restart request may have been missed, and Cancel would
        // make a new one of the old one. (An older server does not say)
        if (message.payload.restartRequestedBy !== undefined) {
          setRestartRequestedBy(message.payload.restartRequestedBy);
        }
        // One's own "Next round" may have been lost with the connection: the
        // button would wait for ever. Asking once more does no harm
        setNextRoundRequests(new Set(message.payload.nextRoundRequestedBy));
        // So may one's own wish for another match
        setNewGameRequestedBy(by => (by === message.payload.playerId ? null : by));
        // The turn went on being timed meanwhile, and that its time was up is
        // said only once. (An older server does not say)
        if (message.payload.turnTimer !== undefined) {
          const { turnTimer } = message.payload;
          stopTurnTimer();
          if (turnTimer && turnTimer.secondsLeft > 0) startTurnTimer(turnTimer.secondsLeft);
          else if (turnTimer) {
            setTurnTimerSeconds(0);
            setCanForceMove(turnTimer.player !== message.payload.playerId);
          }
        }
        // (While the room still waits for the other player there is no table yet)
        if (message.payload.state && message.payload.state.status !== 'waiting') {
          const { state } = message.payload;
          setGameState(state);
          setLastMove(null); // It is in the state
          // The end of the round or match may have been missed, or forgotten in
          // a reload; or the other player has gone on to the next one meanwhile
          const { roundEnd, gameEnd } = endOf(state, message.payload.playerId);
          const known = gameState?.roundNumber === state.roundNumber && (roundEndData || gameEndData);
          if (!roundEnd) {
            setRoundEndData(null);
            setGameEndData(null);
            setNewGameRequestedBy(null);
          } else {
            if (!known) setRoundEndData(roundEnd);
            if (!known || !gameEndData) {
              setGameEndData(gameEnd && { ...gameEnd, seenBefore: !!loadSession()?.endSeen });
            }
          }
          noteEndSeen(gameEnd !== null);
        }
        break;

      case 'TIMER_START':
        startTurnTimer(message.payload.seconds);
        break;

      case 'TIMER_EXPIRED':
        // Stop local countdown
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        setTurnTimerSeconds(0);
        if (playerId && message.payload.player !== playerId) {
          setCanForceMove(true);
        }
        break;

      case 'NEW_GAME_REQUESTED':
        setNewGameRequestedBy(message.payload.by);
        break;

      case 'NEW_GAME_STARTED':
        setGameState(message.payload.state);
        setLastMove(null); // A move of the old game must not be applied to the new one
        setRoundEndData(null);
        setGameEndData(null);
        setNewGameRequestedBy(null);
        setRestartRequestedBy(null);
        setNextRoundRequests(new Set());
        noteEndSeen(false);
        break;

      case 'RESTART_REQUESTED':
        setRestartRequestedBy(message.payload.by);
        break;

      case 'RESTART_CANCELLED':
        setRestartRequestedBy(null);
        break;

      case 'NEXT_ROUND_REQUESTED':
        setNextRoundRequests(prev => new Set([...prev, message.payload.by]));
        break;

      case 'NEXT_ROUND_STARTED':
        setGameState(message.payload.state);
        setRoundEndData(null);
        setNextRoundRequests(new Set());
        break;

      case 'NICKNAME_UPDATED':
        if (playerId && message.payload.playerId !== playerId) {
          setOpponentNickname(message.payload.nickname);
        }
        break;

      case 'ERROR': {
        const code = message.payload.code;
        const isReconnectRejection =
          reconnectPendingRef.current &&
          (code === 'ROOM_NOT_FOUND' || code === 'INVALID_SESSION');

        if (isReconnectRejection) {
          // The room is gone (server restarted, or it expired). Tear the
          // stale session down and fall back to the lobby with a clear,
          // persistent message instead of hanging on a "Reconnecting…"
          // screen forever. clearSession() makes the ws.onclose handler's
          // loadSession() return null, so it won't loop-retry either.
          reconnectPendingRef.current = false;
          setIsReconnecting(false);
          clearSession();
          setRoomCode(null);
          setPlayerId(null);
          setGameState(null);
          setRoundEndData(null);
          setGameEndData(null);
          setNewGameRequestedBy(null);
          setRestartRequestedBy(null);
          setNextRoundRequests(new Set());
          setLastMove(null);
          setConnectionStatus('disconnected');
          setConnectionError(
            'Your previous game is no longer available — it may have ended or the server restarted.'
          );
          // Persistent: no auto-clear, the lobby keeps showing it.
          break;
        }

        setConnectionError(message.payload.message);
        // Transient in-game error (e.g. rejected move) — clear after 5s.
        setTimeout(() => setConnectionError(null), 5000);
        break;
      }

      case 'PONG':
        // Keep-alive response, nothing to do
        break;
    }
  }, [nickname, playerId, gameState, roundEndData, gameEndData, saveSession, loadSession, clearSession, noteEndSeen, startTurnTimer, stopTurnTimer]);

  // Keep the ref updated with the latest callback
  handleServerMessageRef.current = handleServerMessage;

  // ============================================================================
  // WebSocket Connection
  // ============================================================================

  const sendMessage = useCallback((message: ClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  const connect = useCallback((attemptReconnect = false) => {
    // Don't create new connection if already connected/connecting
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }
    if (wsRef.current?.readyState === WebSocket.CONNECTING) {
      return;
    }

    setConnectionStatus(attemptReconnect ? 'reconnecting' : 'connecting');
    setConnectionError(null);

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnectionStatus('connected');
      reconnectAttemptsRef.current = 0;
      lastServerActivityRef.current = Date.now();

      // Start ping interval
      pingIntervalRef.current = window.setInterval(() => {
        // Two silent ping cycles = the socket is dead even if it claims
        // OPEN (silent mobile suspend) — recycle it via the reconnect path.
        if (
          Date.now() - lastServerActivityRef.current > PING_INTERVAL_MS * 2 + 5000 &&
          wsRef.current === ws
        ) {
          reconnectAttemptsRef.current = 0;
          wsRef.current = null;
          try { ws.close(); } catch { /* already dead */ }
          connect(true);
          return;
        }
        sendMessage({ type: 'PING' });
      }, PING_INTERVAL_MS);

      // If we have a stored session and this is a reconnection, try to restore it
      const session = loadSession();
      if (attemptReconnect && session) {
        reconnectPendingRef.current = true;
        setIsReconnecting(true);
        sendMessage({
          type: 'RECONNECT',
          payload: {
            sessionToken: session.sessionToken,
            roomCode: session.roomCode,
          },
        });
        setNickname(session.nickname);
        setRoomCode(session.roomCode);
        setPlayerId(session.playerId);
      }
    };

    ws.onmessage = (event) => {
      lastServerActivityRef.current = Date.now();
      try {
        const message: ServerMessage = JSON.parse(event.data);
        // Use ref to always call the latest callback (avoids stale closure)
        handleServerMessageRef.current(message);
      } catch {
        console.error('Failed to parse server message');
      }
    };

    ws.onclose = () => {
      // A socket we already detached and replaced must not disturb the
      // live connection's state or schedule duplicate reconnects.
      if (wsRef.current !== ws && wsRef.current !== null) return;
      setConnectionStatus('disconnected');

      // Clear ping interval
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }

      // Attempt reconnection if we have a session
      const session = loadSession();
      if (session && reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
        reconnectAttemptsRef.current++;
        // Mild backoff — mobile radios can take 10-15s to come back
        // after suspend, so early instant failures must not burn all
        // attempts before the network even exists.
        reconnectTimeoutRef.current = window.setTimeout(() => {
          connect(true);
        }, Math.min(RECONNECT_DELAY_MS * reconnectAttemptsRef.current, 10000));
      } else if (reconnectAttemptsRef.current >= MAX_RECONNECT_ATTEMPTS) {
        // Give up for now but KEEP the session: the server holds our seat
        // for token-based reconnection, and clearing it here forced users
        // into a fresh join that bounces off "Room is already full". The
        // online/visibility probes reset the attempt counter and resume.
        setConnectionError('Connection lost. Reopen the app or check your network.');
      }
    };

    ws.onerror = () => {
      setConnectionError('Failed to connect to server');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendMessage, loadSession, clearSession]);

  // Android (and background tabs generally) kill the socket silently on
  // suspend: no close event fires, timers freeze, and on resume the dead
  // socket still reports OPEN — the UI looks live while the server (and
  // the opponent) dropped us long ago. Re-validate whenever we return to
  // the foreground or the network comes back: probe with a PING and run
  // the normal reconnect path if the server stays silent.
  const verifyConnection = useCallback(() => {
    const session = loadSession();
    if (!session) return; // not in a game
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      if (ws && ws.readyState === WebSocket.CONNECTING) return;
      reconnectAttemptsRef.current = 0;
      wsRef.current = null;
      try { ws?.close(); } catch { /* already dead */ }
      connect(true);
      return;
    }
    // Socket claims OPEN — challenge it. Any server message counts.
    const probeStart = Date.now();
    sendMessage({ type: 'PING' });
    if (probeTimeoutRef.current) clearTimeout(probeTimeoutRef.current);
    probeTimeoutRef.current = window.setTimeout(() => {
      if (lastServerActivityRef.current < probeStart && wsRef.current === ws) {
        // Zombie socket: detach it so its late close event is ignored,
        // then reconnect with the stored session.
        reconnectAttemptsRef.current = 0;
        wsRef.current = null;
        try { ws.close(); } catch { /* already dead */ }
        connect(true);
      }
    }, 4000);
  }, [connect, sendMessage, loadSession]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') verifyConnection();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', verifyConnection);
    window.addEventListener('focus', verifyConnection);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', verifyConnection);
      window.removeEventListener('focus', verifyConnection);
      if (probeTimeoutRef.current) clearTimeout(probeTimeoutRef.current);
    };
  }, [verifyConnection]);


  const disconnect = useCallback(() => {
    // Clear reconnect timeout
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    // Clear ping interval
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }

    // Close WebSocket
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // Reset state
    setConnectionStatus('disconnected');
    reconnectAttemptsRef.current = 0;
  }, []);

  // ============================================================================
  // Actions
  // ============================================================================

  const createRoom = useCallback((
    playerNickname: string,
    score: number,
    timerEnabled: boolean,
    roomOptions: Record<string, boolean>
  ) => {
    const pileView = roomOptions.pileView ?? false;
    const pileStats = roomOptions.pileStats ?? false;

    // Clear any existing session when creating a new game
    clearSession();

    setNickname(playerNickname);
    setTargetScore(score);
    setTurnTimerEnabled(timerEnabled);
    setPileViewEnabled(pileView);
    setPileStatsEnabled(pileStats);
    connect();

    // Wait for connection then send create room message
    const checkConnection = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        clearInterval(checkConnection);
        sendMessage({
          type: 'CREATE_ROOM',
          payload: {
            nickname: playerNickname,
            targetScore: score,
            turnTimerEnabled: timerEnabled,
            pileViewEnabled: pileView,
            pileStatsEnabled: pileStats,
          },
        });
      }
    }, 100);

    // Timeout after 10 seconds
    setTimeout(() => clearInterval(checkConnection), 10000);
  }, [clearSession, connect, sendMessage]);

  const joinRoom = useCallback((code: string, playerNickname: string) => {
    // Clear any existing session when joining a game
    clearSession();

    setNickname(playerNickname);
    connect();

    // Wait for connection then send join room message
    const checkConnection = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        clearInterval(checkConnection);
        sendMessage({
          type: 'JOIN_ROOM',
          payload: {
            roomCode: code.toUpperCase(),
            nickname: playerNickname,
          },
        });
      }
    }, 100);

    setTimeout(() => clearInterval(checkConnection), 10000);
  }, [clearSession, connect, sendMessage]);

  const playMove = useCallback((move: MultiplayerMove) => {
    sendMessage({
      type: 'PLAY_MOVE',
      payload: { move },
    });
  }, [sendMessage]);

  const forceMove = useCallback(() => {
    sendMessage({ type: 'FORCE_MOVE' });
  }, [sendMessage]);

  const requestNewGame = useCallback(() => {
    sendMessage({ type: 'START_NEW_GAME' });
    // The server tells only the other player of it
    if (playerId) setNewGameRequestedBy(playerId);
  }, [sendMessage, playerId]);

  const requestRestart = useCallback(() => {
    sendMessage({ type: 'RESTART_GAME' });
    // Optimistically set ourselves as requester (UI feedback)
    // If already requested, this will cancel (server handles toggle)
    if (playerId) {
      setRestartRequestedBy(prev => prev === playerId ? null : playerId);
    }
  }, [sendMessage, playerId]);

  // Refuses the other player's restart. RESTART_GAME would be taken for consent.
  // A server that does not know the message yet ignores it: then the request is
  // only closed on this side, and the other player can cancel it.
  const declineRestart = useCallback(() => {
    sendMessage({ type: 'DECLINE_RESTART' });
    setRestartRequestedBy(null);
  }, [sendMessage]);

  const continueToNextRound = useCallback(() => {
    sendMessage({ type: 'CONTINUE_ROUND' });
    // Optimistically add ourselves to the set (UI feedback while waiting for opponent)
    if (playerId) {
      setNextRoundRequests(prev => new Set([...prev, playerId]));
    }
  }, [sendMessage, playerId]);

  const updateNickname = useCallback((newNickname: string) => {
    setNickname(newNickname);
    sendMessage({
      type: 'UPDATE_NICKNAME',
      payload: { nickname: newNickname },
    });
  }, [sendMessage]);

  const leaveRoom = useCallback(() => {
    // Try to notify server, but don't block on it
    try {
      sendMessage({ type: 'LEAVE_ROOM' });
    } catch {
      // Ignore errors - we're leaving anyway
    }
    disconnect();
    clearSession();

    // Clear timer interval
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    // A reconnect still pending is abandoned together with the room.
    // Without this the flag outlives the room and the "Reconnecting…"
    // screen keeps winning over the lobby the next time multiplayer is
    // entered (Leave Game then Multiplayer, or joining an invitation
    // from the reconnecting screen).
    reconnectPendingRef.current = false;
    setIsReconnecting(false);

    // Reset all state
    setRoomCode(null);
    setPlayerId(null);
    setOpponentNickname(null);
    setIsOpponentConnected(false);
    setGameState(null);
    setRoundEndData(null);
    setGameEndData(null);
    setNewGameRequestedBy(null);
    setRestartRequestedBy(null);
    setNextRoundRequests(new Set());
    setTurnTimerSeconds(null);
    setCanForceMove(false);
    setLastMove(null);
    setConnectionError(null);
  }, [sendMessage, disconnect, clearSession]);

  const clearRoundEnd = useCallback(() => {
    setRoundEndData(null);
  }, []);

  const clearGameEnd = useCallback(() => {
    setGameEndData(null);
  }, []);

  const clearLastMove = useCallback(() => {
    setLastMove(null);
  }, []);

  const applyPendingState = useCallback(() => {
    // Apply the pending state from lastMove and clear lastMove
    setLastMove(prev => {
      if (prev?.pendingState) {
        setGameState(prev.pendingState);
      }
      return null;
    });
  }, []);

  // ============================================================================
  // Cleanup on unmount
  // ============================================================================

  useEffect(() => {
    return () => {
      disconnect();
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [disconnect]);

  // ============================================================================
  // Auto-reconnect on mount if session exists
  // ============================================================================

  useEffect(() => {
    const session = loadSession();
    if (session) {
      connect(true);
    }
  }, [connect, loadSession]);

  return {
    // Connection state
    connectionStatus,
    connectionError,
    isReconnecting,

    // Room state
    roomCode,
    playerId,
    nickname,
    opponentNickname,
    isOpponentConnected,

    // Game settings
    targetScore,
    turnTimerEnabled,
    pileViewEnabled,
    pileStatsEnabled,

    // Game state
    gameState,

    // Timer state
    turnTimerSeconds,
    canForceMove,

    // Round/Game end
    roundEndData,
    gameEndData,

    // Rematch
    newGameRequestedBy,

    // Mid-game restart
    restartRequestedBy,

    // Next round
    nextRoundRequests,

    // Last move (for animations/sounds)
    lastMove,
    clearLastMove,
    applyPendingState,

    // Actions
    createRoom,
    joinRoom,
    playMove,
    forceMove,
    requestNewGame,
    requestRestart,
    declineRestart,
    continueToNextRound,
    updateNickname,
    leaveRoom,
    clearRoundEnd,
    clearGameEnd,
  };
}
