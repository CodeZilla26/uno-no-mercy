import { push, ref, runTransaction, set, update } from 'firebase/database';
import { db } from './config.js';
import { BOT_NAMES, COIN_SIDES } from '../game/constants.js';
import {
  createInitialGameState,
  getActivePlayers,
  getNextActivePlayerIndex,
} from '../game/engine.js';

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
    abandonedByName: raw.abandonedByName || null,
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
 * Pure reducer that handles a player abandoning an online match (quit, tab closed, or refresh).
 * - Removes their cards from play and marks them eliminated + abandoned.
 * - If only 1 active player remains, crowns them winner immediately with `winReason = 'opponent_abandoned'`.
 * - Otherwise unblocks any pending modal/turn held by the abandoned player so the rest keep playing.
 */
export function applyPlayerAbandonment(prevState, abandonedPlayerId) {
  if (!prevState || prevState.phase === 'game_over') return prevState;
  const idx = prevState.players.findIndex((p) => p.id === abandonedPlayerId);
  if (idx === -1 || prevState.players[idx].eliminated) return prevState;

  const quitter = prevState.players[idx];
  const nextPlayers = prevState.players.map((p, i) =>
    i === idx
      ? {
          ...p,
          hand: [],
          eliminated: true,
          abandoned: true,
        }
      : { ...p, hand: [...p.hand], coin: { ...p.coin } }
  );

  const nextState = {
    ...prevState,
    players: nextPlayers,
    removedCards: [...(prevState.removedCards || []), ...(quitter.hand || [])],
    preCalledUno: { ...(prevState.preCalledUno || {}) },
    logs: [
      {
        id: Date.now() + Math.random(),
        text: `🚪 ${quitter.name} abandonó la sala.`,
        tone: 'warning',
        turn: prevState.turnCount,
      },
      ...(prevState.logs || []),
    ].slice(0, 80),
  };

  delete nextState.preCalledUno[quitter.id];
  if (nextState.unoVulnerablePlayerId === quitter.id) {
    nextState.unoVulnerablePlayerId = null;
  }

  // If the quitter was holding a blocking modal/decision, release it cleanly
  const pendingActorId =
    nextState.pendingAction?.playerId || nextState.pendingAction?.victimId;
  if (pendingActorId === quitter.id) {
    nextState.phase = 'playing';
    nextState.pendingAction = null;
  }

  const remainingActive = getActivePlayers(nextState);
  if (remainingActive.length === 1) {
    const winner = remainingActive[0];
    nextState.phase = 'game_over';
    nextState.winnerId = winner.id;
    nextState.winReason = 'opponent_abandoned';
    nextState.abandonedByName = quitter.name;
    nextState.pendingAction = null;
    nextState.unoVulnerablePlayerId = null;
    nextState.banner = {
      id: Date.now() + Math.random(),
      title: '¡VICTORIA POR ABANDONO!',
      subtitle: `${quitter.name} abandonó la sala`,
      tone: 'win',
    };
    nextState.logs = [
      {
        id: Date.now() + Math.random(),
        text: `🏆 ${winner.name} ganó la partida porque ${quitter.name} abandonó la sala.`,
        tone: 'win',
        turn: nextState.turnCount,
      },
      ...nextState.logs,
    ].slice(0, 80);
    return nextState;
  }

  // 2+ players still active: if it was the quitter's turn, advance turn smoothly
  if (nextState.currentPlayerIndex === idx) {
    nextState.hasDrawnThisTurn = false;
    nextState.currentPlayerIndex = getNextActivePlayerIndex(nextState, idx, 1);
    nextState.turnCount = (nextState.turnCount || 1) + 1;
  }

  nextState.banner = {
    id: Date.now() + Math.random(),
    title: `${quitter.name} ABANDONÓ`,
    subtitle: 'La partida continúa con los jugadores restantes',
    tone: 'warning',
  };

  return nextState;
}

/**
 * Transactionally forfeits an abandoned online player in Firebase.
 */
export async function forfeitAbandonedPlayer(roomCode, playerId) {
  if (!roomCode || !playerId) return null;
  return commitOnlineGameAction(roomCode, (state) =>
    applyPlayerAbandonment(state, playerId)
  );
}

/**
 * Broadcasts a live screen interaction (tomato splat, freeze, fire, etc.)
 * to `/rooms/{roomCode}/interaction` so all other players see it on their screens.
 */
export async function sendRoomInteraction(roomCode, { type, fromUid, fromName, fromAvatar }) {
  if (!roomCode || !type || !fromUid) return;
  const payload = {
    id: `ix_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    fromUid,
    fromName,
    fromAvatar: fromAvatar || '🔥',
    createdAt: Date.now(),
  };
  await update(ref(db, `rooms/${roomCode}`), {
    interaction: payload,
  });
  return payload;
}

/**
 * Appends a live chat message inside `/rooms/{roomCode}/chat`.
 */
export async function sendRoomChatMessage(roomCode, { fromUid, fromName, fromAvatar, text }) {
  if (!roomCode || !fromUid) return null;
  const cleanText = String(text || '').trim().slice(0, 140);
  if (!cleanText) return null;

  const msgRef = push(ref(db, `rooms/${roomCode}/chat`));
  const payload = {
    id: msgRef.key || `msg_${Date.now()}`,
    fromUid,
    fromName,
    fromAvatar: fromAvatar || '🔥',
    text: cleanText,
    createdAt: Date.now(),
  };
  await set(msgRef, payload);
  return payload;
}
