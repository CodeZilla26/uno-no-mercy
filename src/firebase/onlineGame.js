import { ref, runTransaction, update } from 'firebase/database';
import { db } from './config.js';
import { BOT_NAMES, COIN_SIDES } from '../game/constants.js';
import { createInitialGameState } from '../game/engine.js';

/**
 * Firebase Realtime Database rejects `undefined` values anywhere in a payload.
 * Recursively strips `undefined` -> `null` and ensures plain serializable data.
 */
export function serializeGameState(state) {
  if (state === undefined) return null;
  if (state === null || typeof state !== 'object') return state;
  if (Array.isArray(state)) {
    return state.map((item) => serializeGameState(item));
  }
  const clean = {};
  for (const [k, v] of Object.entries(state)) {
    clean[k] = v === undefined ? null : serializeGameState(v);
  }
  return clean;
}

function toArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((x) => x !== undefined && x !== null);
  if (typeof val === 'object') {
    return Object.keys(val)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => val[k])
      .filter((x) => x !== undefined && x !== null);
  }
  return [];
}

/**
 * Re-hydrates a gameState coming back from Firebase RTDB, restoring any empty arrays
 * or objects (`hand`, `drawPile`, `removedCards`, `preCalledUno`, `logs`, etc.)
 * that Firebase omits when empty.
 */
export function hydrateGameState(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const players = toArray(raw.players).map((p) => ({
    ...p,
    hand: toArray(p.hand),
    eliminated: Boolean(p.eliminated),
    isBot: Boolean(p.isBot),
    coin: {
      side:
        p.coin?.side === COIN_SIDES.NO_MERCY
          ? COIN_SIDES.NO_MERCY
          : COIN_SIDES.MERCY,
      used: Boolean(p.coin?.used),
    },
  }));

  const lastRoulette = raw.lastRoulette
    ? {
        ...raw.lastRoulette,
        revealedCards: toArray(raw.lastRoulette.revealedCards),
      }
    : null;

  const lastFinalAttack = raw.lastFinalAttack
    ? {
        ...raw.lastFinalAttack,
        revealedHand: toArray(raw.lastFinalAttack.revealedHand),
        victims: toArray(raw.lastFinalAttack.victims),
      }
    : null;

  return {
    ...raw,
    players,
    drawPile: toArray(raw.drawPile),
    discardPile: toArray(raw.discardPile),
    removedCards: toArray(raw.removedCards),
    logs: toArray(raw.logs),
    preCalledUno: raw.preCalledUno && typeof raw.preCalledUno === 'object'
      ? { ...raw.preCalledUno }
      : {},
    pendingAction: raw.pendingAction || null,
    unoVulnerablePlayerId: raw.unoVulnerablePlayerId || null,
    winnerId: raw.winnerId || null,
    winReason: raw.winReason || null,
    hasDrawnThisTurn: Boolean(raw.hasDrawnThisTurn),
    pendingDraw: Number(raw.pendingDraw || 0),
    lastDrawValue: Number(raw.lastDrawValue || 0),
    currentPlayerIndex: Number(raw.currentPlayerIndex || 0),
    direction: raw.direction === -1 ? -1 : 1,
    turnCount: Number(raw.turnCount || 1),
    lastRoulette,
    lastFinalAttack,
  };
}

/**
 * Host starts a live online match for everyone in `room`.
 * Combines all human members + configured `botFill` AI bots.
 */
export async function startOnlineGameInRoom(room) {
  if (!room?.code || !room.membersList || room.membersList.length === 0) {
    throw new Error('La sala no tiene jugadores suficientes.');
  }

  const humanPlayers = room.membersList.map((m) => ({
    id: m.uid,
    name: `@${m.username}`,
    avatar: m.avatar || '🔥',
    isBot: false,
    coinSide: m.coinSide || COIN_SIDES.MERCY,
  }));

  const maxBots = Math.max(0, 4 - humanPlayers.length);
  const botCount = Math.min(room.settings?.botFill || 0, maxBots);

  const botPlayers = Array.from({ length: botCount }, (_, i) => ({
    id: `bot-${i + 1}`,
    name: BOT_NAMES[i] || `Bot ${i + 1}`,
    avatar: '🤖',
    isBot: true,
    coinSide: i % 2 === 0 ? COIN_SIDES.NO_MERCY : COIN_SIDES.MERCY,
  }));

  const allPlayers = [...humanPlayers, ...botPlayers];
  if (allPlayers.length < 2) {
    throw new Error('Necesitas al menos 2 participantes para iniciar.');
  }

  const initialState = createInitialGameState({
    customPlayers: allPlayers,
    includeExpansion: room.settings?.includeExpansion !== false,
    drawMode: room.settings?.drawMode || 'single',
  });

  await update(ref(db, `rooms/${room.code}`), {
    status: 'playing',
    matchId: `m_${Date.now()}`,
    gameState: serializeGameState(initialState),
  });
}

/**
 * Atomically applies a pure engine reducer to `/rooms/{roomCode}/gameState`
 * using Firebase `runTransaction` to prevent race conditions (e.g. simultaneous UNO catches).
 */
export async function commitOnlineGameAction(roomCode, reducerFn) {
  if (!roomCode || typeof reducerFn !== 'function') return null;

  const stateRef = ref(db, `rooms/${roomCode}/gameState`);
  const result = await runTransaction(stateRef, (currentRaw) => {
    if (!currentRaw) return currentRaw;
    const currentState = hydrateGameState(currentRaw);
    const nextState = reducerFn(currentState);
    if (!nextState || nextState === currentState) {
      // Abort transaction if action was invalid or already superseded
      return;
    }
    return serializeGameState(nextState);
  });

  return result.committed && result.snapshot.exists()
    ? hydrateGameState(result.snapshot.val())
    : null;
}

/**
 * Host returns the room back to the waiting lobby for a rematch (preserving members & code).
 */
export async function returnRoomToLobby(room) {
  if (!room?.code) return;
  const patch = {
    status: 'waiting',
    gameState: null,
  };
  for (const m of room.membersList || []) {
    patch[`members/${m.uid}/ready`] = m.uid === room.hostUid;
  }
  await update(ref(db, `rooms/${room.code}`), patch);
}

/**
 * If a human leaves mid-match, converts their seat to an AI bot so the remaining
 * players' match never stalls on an abandoned turn.
 */
export async function convertOnlinePlayerToBot(roomCode, playerId) {
  if (!roomCode || !playerId) return;
  await commitOnlineGameAction(roomCode, (state) => {
    if (!state || state.phase === 'game_over') return state;
    const idx = state.players.findIndex((p) => p.id === playerId);
    if (idx === -1 || state.players[idx].isBot) return state;

    const nextPlayers = state.players.map((p, i) =>
      i === idx
        ? {
            ...p,
            isBot: true,
            name: `${p.name} (Bot)`,
            avatar: '🤖',
          }
        : p
    );

    return {
      ...state,
      players: nextPlayers,
      logs: [
        {
          id: Date.now(),
          text: `🤖 ${state.players[idx].name} salió de la partida. Un Bot tomó su lugar.`,
          tone: 'system',
          turn: state.turnCount,
        },
        ...state.logs,
      ].slice(0, 80),
    };
  });
}
