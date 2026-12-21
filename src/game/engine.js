import {
  BOT_NAMES,
  CARD_TYPES,
  COIN_SIDES,
  COLOR_LABELS,
  MERCY_LIMIT,
  STARTING_HAND_SIZE,
  SUDDEN_DEATH_TARGET,
  getCardLabel,
  isActionOrWildCard,
} from './constants.js';
import { createCard, createNoMercyDeck, shuffle } from './deck.js';

let logIdCounter = 1;

function cloneState(state) {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      hand: [...p.hand],
      coin: { ...p.coin },
    })),
    drawPile: [...state.drawPile],
    discardPile: [...state.discardPile],
    removedCards: [...state.removedCards],
    preCalledUno: { ...state.preCalledUno },
    logs: [...state.logs],
    pendingAction: state.pendingAction ? { ...state.pendingAction } : null,
    lastRoulette: state.lastRoulette
      ? { ...state.lastRoulette, revealedCards: [...state.lastRoulette.revealedCards] }
      : null,
    lastFinalAttack: state.lastFinalAttack
      ? {
          ...state.lastFinalAttack,
          revealedHand: [...state.lastFinalAttack.revealedHand],
          victims: state.lastFinalAttack.victims.map((v) => ({ ...v })),
        }
      : null,
  };
}

function addLog(state, text, tone = 'info') {
  state.logs = [
    { id: logIdCounter++, text, tone, turn: state.turnCount },
    ...state.logs,
  ].slice(0, 80);
}

function setBanner(state, title, subtitle = '', tone = 'info') {
  state.banner = { id: Date.now() + Math.random(), title, subtitle, tone };
}

export function getActivePlayers(state) {
  return state.players.filter((p) => !p.eliminated);
}

export function getTopDiscard(state) {
  return state.discardPile[state.discardPile.length - 1] || null;
}

export function getNextActivePlayerIndex(state, fromIndex = state.currentPlayerIndex, steps = 1) {
  const total = state.players.length;
  let idx = fromIndex;
  let remaining = steps;
  let guard = 0;

  while (remaining > 0 && guard < total * 4) {
    idx = (idx + state.direction + total) % total;
    if (!state.players[idx].eliminated) {
      remaining--;
    }
    guard++;
  }
  return idx;
}

/**
 * Checks whether a card can legally be played given the current table state.
 * When `useNoMercyCoin` is true, draw cards have double their base drawValue for stacking.
 */
export function canPlayCard(card, state, { useNoMercyCoin = false } = {}) {
  if (!card) return false;
  const topCard = getTopDiscard(state);
  if (!topCard) return true;

  // Rule: Stacking draw penalties (+2, +4, +4 Reverse, Wild +6, Wild Reverse +8, Wild +10).
  // Non-draw wilds (Color Roulette, Wild Discard All, Wild Final Attack, Wild Sudden Death) NEVER stack.
  if (state.pendingDraw > 0) {
    if (card.drawValue <= 0) return false;
    const effectiveValue = useNoMercyCoin ? card.drawValue * 2 : card.drawValue;
    return effectiveValue >= state.lastDrawValue;
  }

  // Normal turn playability
  if (card.color === 'wild') return true;
  if (card.color === state.activeColor) return true;
  if (card.type === CARD_TYPES.NUMBER && topCard.type === CARD_TYPES.NUMBER) {
    return card.value === topCard.value;
  }
  if (card.type !== CARD_TYPES.NUMBER && card.type === topCard.type) {
    return true;
  }

  return false;
}

export function getPlayableCards(player, state, { useNoMercyCoin = false } = {}) {
  if (!player || player.eliminated) return [];
  const allowNoMercy =
    useNoMercyCoin &&
    player.coin?.side === COIN_SIDES.NO_MERCY &&
    !player.coin?.used;
  return player.hand.filter((card) =>
    canPlayCard(card, state, { useNoMercyCoin: allowNoMercy })
  );
}

function ensureDrawPile(state) {
  if (state.drawPile.length > 0) return;
  if (state.discardPile.length <= 1) return;

  const top = state.discardPile[state.discardPile.length - 1];
  const rest = state.discardPile.slice(0, -1);
  state.drawPile = shuffle(rest);
  state.discardPile = [top];
  addLog(state, 'Se barajó el mazo de descarte para reponer cartas.', 'system');
}

function drawOneFromPile(state) {
  ensureDrawPile(state);
  if (state.drawPile.length === 0) return null;
  return state.drawPile.pop();
}

/**
 * Executes the Mercy Coin effect on a player:
 * puts all cards in their hand at the bottom of the draw pile and draws 7 new cards.
 */
function performMercyCoinEffect(state, player, { isEmergencySave = false } = {}) {
  const discardedCount = player.hand.length;
  // drawOneFromPile pops from the end, so unshift puts cards at the bottom of the draw pile
  if (discardedCount > 0) {
    state.drawPile.unshift(...player.hand);
  }
  player.hand = [];
  player.coin.used = true;
  delete state.preCalledUno[player.id];
  if (state.unoVulnerablePlayerId === player.id) {
    state.unoVulnerablePlayerId = null;
  }

  let drawn = 0;
  for (let i = 0; i < STARTING_HAND_SIZE; i++) {
    const card = drawOneFromPile(state);
    if (!card) break;
    player.hand.push(card);
    drawn++;
  }

  if (isEmergencySave) {
    addLog(
      state,
      `🛡️ ¡${player.name} activó su ficha MERCY para evitar la eliminación (tenía ${discardedCount} cartas)! Puso su mano bajo el mazo y robó ${drawn} nuevas.`,
      'special'
    );
    setBanner(
      state,
      `🛡️ ¡${player.name} SE SALVÓ CON MERCY!`,
      `Cambió ${discardedCount} cartas por ${drawn} nuevas`,
      'special'
    );
  } else {
    addLog(
      state,
      `🛡️ ¡${player.name} activó su ficha MERCY! Colocó ${discardedCount} cartas bajo el mazo y robó ${drawn} nuevas.`,
      'special'
    );
    setBanner(
      state,
      `🛡️ ¡FICHA MERCY ACTIVADA!`,
      `${player.name} cambió ${discardedCount} cartas por ${drawn} nuevas`,
      'special'
    );
  }
}

function eliminatePlayer(state, player) {
  const removedCount = player.hand.length;
  state.removedCards.push(...player.hand);
  player.hand = [];
  player.eliminated = true;
  delete state.preCalledUno[player.id];
  if (state.unoVulnerablePlayerId === player.id) {
    state.unoVulnerablePlayerId = null;
  }
  addLog(
    state,
    `☠️ ${player.name} alcanzó ${removedCount} cartas (límite ${MERCY_LIMIT}) y queda ELIMINADO. Sus cartas se apartan del juego.`,
    'danger'
  );
  setBanner(
    state,
    `¡${player.name} ELIMINADO!`,
    `Superó las ${MERCY_LIMIT} cartas (Regla de Piedad)`,
    'danger'
  );
}

/**
 * Checks if any player hit 25+ cards (Mercy Rule) or 0 cards (Winner).
 * - If a bot hits 25+ and holds an unused Mercy coin, it automatically saves itself.
 * - If the human hits 25+ and holds an unused Mercy coin, pauses in phase 'mercy_save'
 *   so the human can choose to activate it (or accept elimination).
 * Returns 'game_over' | 'mercy_save' | 'continue'.
 */
function checkMercyAndVictory(state, { resumeTurnFromIndex = null, resumeTurnSteps = 0, keepSameTurn = false } = {}) {
  // 1. Check victory by empty hand first
  const emptyWinner = state.players.find((p) => !p.eliminated && p.hand.length === 0);
  if (emptyWinner) {
    state.phase = 'game_over';
    state.winnerId = emptyWinner.id;
    state.winReason = 'empty_hand';
    state.pendingAction = null;
    state.unoVulnerablePlayerId = null;
    addLog(state, `🏆 ¡${emptyWinner.name} se quedó sin cartas y GANÓ la partida!`, 'win');
    setBanner(state, `¡${emptyWinner.name} GANA!`, 'Se quedó sin cartas', 'win');
    return 'game_over';
  }

  let humanPendingMercySave = null;

  // 2. Check 25+ card eliminations (and Mercy coin emergency saves)
  for (const player of state.players) {
    if (player.eliminated) continue;

    if (player.hand.length >= MERCY_LIMIT) {
      const canUseMercy =
        player.coin?.side === COIN_SIDES.MERCY && !player.coin?.used;

      if (canUseMercy && player.isBot) {
        performMercyCoinEffect(state, player, { isEmergencySave: true });
      } else if (canUseMercy && !player.isBot) {
        humanPendingMercySave = player;
      } else {
        eliminatePlayer(state, player);
      }
    }
  }

  // If human can save themselves with Mercy coin, pause before finalizing turn/game over
  if (humanPendingMercySave) {
    state.phase = 'mercy_save';
    state.pendingAction = {
      type: 'mercy_save',
      playerId: humanPendingMercySave.id,
      cardCount: humanPendingMercySave.hand.length,
      resumeTurnFromIndex,
      resumeTurnSteps,
      keepSameTurn,
    };
    return 'mercy_save';
  }

  // 3. Check victory by last player standing
  const alive = getActivePlayers(state);
  if (alive.length === 1) {
    state.phase = 'game_over';
    state.winnerId = alive[0].id;
    state.winReason = 'last_standing';
    state.pendingAction = null;
    state.unoVulnerablePlayerId = null;
    addLog(
      state,
      `🏆 ¡${alive[0].name} es el último jugador en pie y GANA la partida!`,
      'win'
    );
    setBanner(state, `¡${alive[0].name} GANA!`, 'Último jugador en pie', 'win');
    return 'game_over';
  }

  return 'continue';
}

function evaluateUnoAfterPlay(state, player) {
  if (player.eliminated) return;
  if (player.hand.length === 1) {
    if (state.preCalledUno[player.id]) {
      state.preCalledUno[player.id] = false;
      state.unoVulnerablePlayerId = null;
      addLog(state, `📣 ¡${player.name} anunció UNO a tiempo!`, 'uno');
      setBanner(state, `¡UNO!`, `${player.name} está a 1 carta de ganar`, 'uno');
    } else {
      state.unoVulnerablePlayerId = player.id;
      addLog(
        state,
        `⚠️ ${player.name} quedó con 1 carta sin anunciar UNO.`,
        'warning'
      );
    }
  } else {
    state.preCalledUno[player.id] = false;
  }
}

/**
 * Starts a brand-new UNO No Mercy match.
 */
export function createInitialGameState({
  playerName = 'Tú',
  botCount = 1,
  drawMode = 'single', // 'single' | 'until_playable'
  includeExpansion = true,
  humanCoinSide = COIN_SIDES.MERCY,
  botCoinSides = null,
  customPlayers = null,
  customDeck = null,
} = {}) {
  const deck = customDeck
    ? [...customDeck]
    : createNoMercyDeck({ includeExpansion });

  let players;
  if (Array.isArray(customPlayers) && customPlayers.length >= 2) {
    players = customPlayers.map((p, idx) => ({
      id: p.id || `player-${idx + 1}`,
      name: p.name || `Jugador ${idx + 1}`,
      avatar: p.avatar || (p.isBot ? '🤖' : '🔥'),
      isBot: Boolean(p.isBot),
      hand: [],
      eliminated: false,
      coin: {
        side:
          p.coinSide === COIN_SIDES.NO_MERCY
            ? COIN_SIDES.NO_MERCY
            : COIN_SIDES.MERCY,
        used: false,
      },
    }));
  } else {
    const clampedBots = Math.max(1, Math.min(3, botCount));
    players = [
      {
        id: 'human',
        name: playerName,
        avatar: '🧑',
        isBot: false,
        hand: [],
        eliminated: false,
        coin: {
          side:
            humanCoinSide === COIN_SIDES.NO_MERCY
              ? COIN_SIDES.NO_MERCY
              : COIN_SIDES.MERCY,
          used: false,
        },
      },
    ];

    for (let i = 0; i < clampedBots; i++) {
      const chosenSide =
        botCoinSides && botCoinSides[i]
          ? botCoinSides[i]
          : i % 2 === 0
            ? COIN_SIDES.NO_MERCY
            : COIN_SIDES.MERCY;

      players.push({
        id: `bot-${i + 1}`,
        name: BOT_NAMES[i] || `Bot ${i + 1}`,
        avatar: '🤖',
        isBot: true,
        hand: [],
        eliminated: false,
        coin: {
          side: chosenSide,
          used: false,
        },
      });
    }
  }

  // Deal 7 cards to each player
  for (let round = 0; round < STARTING_HAND_SIZE; round++) {
    for (const player of players) {
      const card = deck.pop();
      if (card) player.hand.push(card);
    }
  }

  // Pick a clean non-special number card (1-6, 8-9) to start the discard pile
  let startCardIndex = deck.findIndex(
    (c) => c.type === CARD_TYPES.NUMBER && c.value !== 0 && c.value !== 7
  );
  if (startCardIndex === -1) startCardIndex = deck.length - 1;
  const [startCard] = deck.splice(startCardIndex, 1);

  const state = {
    phase: 'playing', // 'playing' | 'choosing_color' | 'choosing_swap_target' | 'choosing_roulette_color' | 'choosing_wild_discard_color' | 'choosing_wild_continue_color' | 'mercy_save' | 'game_over'
    players,
    currentPlayerIndex: 0,
    direction: 1, // 1 = clockwise, -1 = counter-clockwise
    drawPile: deck,
    discardPile: [startCard],
    removedCards: [],
    activeColor: startCard.color === 'wild' ? 'red' : startCard.color,
    pendingDraw: 0,
    lastDrawValue: 0,
    hasDrawnThisTurn: false,
    drawMode,
    includeExpansion,
    pendingAction: null,
    unoVulnerablePlayerId: null,
    preCalledUno: {},
    winnerId: null,
    winReason: null,
    turnCount: 1,
    lastRoulette: null,
    lastFinalAttack: null,
    banner: {
      id: 1,
      title: includeExpansion ? '¡NO MERCY + EXPANSIÓN!' : '¡QUE COMIENCE NO MERCY!',
      subtitle: `Carta inicial: ${getCardLabel(startCard)}`,
      tone: 'info',
    },
    logs: [],
  };

  addLog(
    state,
    `Partida iniciada (${players.length} jugadores${includeExpansion ? ' · Expansión activa' : ''}). Tu ficha: ${
      players[0].coin.side === COIN_SIDES.MERCY ? 'Mercy (Piedad)' : 'No Mercy (Sin Piedad)'
    }. Carta inicial: ${getCardLabel(startCard)}.`,
    'system'
  );

  return state;
}

/**
 * Proactive Mercy Coin activation during the player's own turn:
 * puts all cards in hand under the draw pile and draws 7 new cards.
 */
export function activateMercyCoin(prevState, playerId) {
  if (prevState.phase !== 'playing') return prevState;
  const actorIndex = prevState.currentPlayerIndex;
  const currentPlayer = prevState.players[actorIndex];
  if (
    !currentPlayer ||
    currentPlayer.id !== playerId ||
    currentPlayer.eliminated ||
    currentPlayer.coin.side !== COIN_SIDES.MERCY ||
    currentPlayer.coin.used
  ) {
    return prevState;
  }

  const state = cloneState(prevState);
  const actor = state.players[actorIndex];
  performMercyCoinEffect(state, actor, { isEmergencySave: false });
  return state;
}

/**
 * Resolves the human player's choice when they reach 25+ cards and still hold an unused Mercy coin.
 */
export function resolveMercySave(prevState, useMercy) {
  if (prevState.phase !== 'mercy_save' || !prevState.pendingAction) {
    return prevState;
  }

  const state = cloneState(prevState);
  const { playerId, resumeTurnFromIndex, resumeTurnSteps, keepSameTurn } =
    state.pendingAction;
  const player = state.players.find((p) => p.id === playerId && !p.eliminated);
  state.phase = 'playing';
  state.pendingAction = null;

  if (player) {
    if (useMercy && player.coin.side === COIN_SIDES.MERCY && !player.coin.used) {
      performMercyCoinEffect(state, player, { isEmergencySave: true });
    } else {
      eliminatePlayer(state, player);
    }
  }

  // Re-check in case another human player also reached 25+ on the same turn (e.g. Wild Final Attack)
  const recheck = checkMercyAndVictory(state, {
    resumeTurnFromIndex,
    resumeTurnSteps,
    keepSameTurn,
  });
  if (recheck !== 'continue') {
    return state;
  }

  if (!keepSameTurn && resumeTurnFromIndex !== null && resumeTurnSteps > 0) {
    state.currentPlayerIndex = getNextActivePlayerIndex(
      state,
      resumeTurnFromIndex,
      resumeTurnSteps
    );
    state.turnCount++;
  } else if (state.players[state.currentPlayerIndex]?.eliminated) {
    state.currentPlayerIndex = getNextActivePlayerIndex(
      state,
      state.currentPlayerIndex,
      1
    );
    state.turnCount++;
  }

  return state;
}

/**
 * Player announces UNO (either pre-calling before dropping to 1 card, or saving themselves while vulnerable).
 */
export function declareUno(prevState, playerId) {
  if (prevState.phase === 'game_over') return prevState;
  const state = cloneState(prevState);
  const player = state.players.find((p) => p.id === playerId && !p.eliminated);
  if (!player) return prevState;

  if (state.unoVulnerablePlayerId === playerId) {
    state.unoVulnerablePlayerId = null;
    addLog(state, `📣 ¡${player.name} gritó UNO justo a tiempo!`, 'uno');
    setBanner(state, '¡UNO!', `${player.name} se salvó de la penalización`, 'uno');
    return state;
  }

  const hasDiscardAll = player.hand.some(
    (c) =>
      c.type === CARD_TYPES.DISCARD_ALL ||
      c.type === CARD_TYPES.WILD_DISCARD_ALL
  );
  if (player.hand.length <= 2 || hasDiscardAll) {
    if (!state.preCalledUno[playerId]) {
      state.preCalledUno[playerId] = true;
      addLog(state, `📣 ${player.name} preparó su grito de ¡UNO!`, 'uno');
      setBanner(state, '¡UNO PREPARADO!', `${player.name} anunció UNO`, 'uno');
    }
    return state;
  }

  return prevState;
}

/**
 * Another player catches a vulnerable player who dropped to 1 card without saying UNO.
 */
export function catchUno(prevState, catcherId) {
  if (prevState.phase === 'game_over') return prevState;
  if (!prevState.unoVulnerablePlayerId) return prevState;
  if (prevState.unoVulnerablePlayerId === catcherId) return prevState;

  const state = cloneState(prevState);
  const catcher = state.players.find((p) => p.id === catcherId && !p.eliminated);
  const target = state.players.find(
    (p) => p.id === state.unoVulnerablePlayerId && !p.eliminated
  );
  if (!catcher || !target) return prevState;

  const drawn = [];
  for (let i = 0; i < 2; i++) {
    const c = drawOneFromPile(state);
    if (c) {
      target.hand.push(c);
      drawn.push(c);
    }
  }

  state.unoVulnerablePlayerId = null;
  addLog(
    state,
    `🚨 ¡${catcher.name} atrapó a ${target.name} sin decir UNO! ${target.name} roba +${drawn.length} cartas.`,
    'warning'
  );
  setBanner(
    state,
    '¡ATRAPADO SIN UNO!',
    `${catcher.name} atrapó a ${target.name} (+${drawn.length} cartas)`,
    'warning'
  );

  checkMercyAndVictory(state, { keepSameTurn: true });
  return state;
}

function finalizeCardEffect(
  state,
  actorIndex,
  card,
  { chosenColor = null, discardColor = null, doubledByNoMercy = false } = {}
) {
  const actor = state.players[actorIndex];
  const activeCount = getActivePlayers(state).length;

  // Immediate win if player emptied their hand
  if (actor.hand.length === 0) {
    checkMercyAndVictory(state);
    return state;
  }

  const effectiveDraw = doubledByNoMercy ? card.drawValue * 2 : card.drawValue;
  const noMercyTag = doubledByNoMercy ? ' 🔥[FICHA NO MERCY ×2]' : '';

  switch (card.type) {
    case CARD_TYPES.NUMBER: {
      state.activeColor = card.color;

      if (card.value === 0) {
        const activeIndices = [];
        for (let i = 0; i < state.players.length; i++) {
          if (!state.players[i].eliminated) activeIndices.push(i);
        }

        if (activeIndices.length >= 2) {
          const snapshotHands = new Map(
            activeIndices.map((idx) => [idx, [...state.players[idx].hand]])
          );
          for (const idx of activeIndices) {
            const receiverIdx = getNextActivePlayerIndex(state, idx, 1);
            state.players[receiverIdx].hand = snapshotHands.get(idx);
          }
          addLog(
            state,
            `🔄 ¡Carta 0! Todos los jugadores pasan sus manos al siguiente jugador.`,
            'special'
          );
          setBanner(
            state,
            '¡MANOS ROTADAS! (0)',
            'Todos pasaron sus cartas al siguiente jugador',
            'special'
          );
        }

        evaluateUnoAfterPlay(state, actor);
        state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
        state.turnCount++;
        return state;
      }

      if (card.value === 7) {
        const otherActive = state.players.filter(
          (p) => !p.eliminated && p.id !== actor.id
        );
        if (otherActive.length === 1) {
          const target = otherActive[0];
          const temp = actor.hand;
          actor.hand = target.hand;
          target.hand = temp;
          addLog(
            state,
            `🤝 ¡Carta 7! ${actor.name} intercambió su mano con ${target.name}.`,
            'special'
          );
          setBanner(
            state,
            '¡INTERCAMBIO DE MANOS! (7)',
            `${actor.name} ⇄ ${target.name}`,
            'special'
          );
          evaluateUnoAfterPlay(state, actor);
          state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
          state.turnCount++;
          return state;
        }

        state.phase = 'choosing_swap_target';
        state.pendingAction = {
          type: 'swap_target',
          playerId: actor.id,
          actorIndex,
        };
        addLog(
          state,
          `🤝 ${actor.name} jugó un 7 y elige con quién intercambiar mano...`,
          'special'
        );
        return state;
      }

      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.PLAY_AGAIN_10: {
      state.activeColor = card.color;
      addLog(
        state,
        `🔁 ¡10 – Play Again! ${actor.name} vuelve a jugar inmediatamente.`,
        'special'
      );
      setBanner(state, '¡10 – PLAY AGAIN!', `${actor.name} juega de nuevo`, 'special');
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = actorIndex;
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.SKIP: {
      state.activeColor = card.color;
      const skippedIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      const skippedPlayer = state.players[skippedIdx];
      addLog(state, `⊘ ${actor.name} saltó el turno de ${skippedPlayer.name}.`, 'action');
      setBanner(state, '¡TURNO SALTADO!', `${skippedPlayer.name} pierde el turno`, 'action');
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 2);
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.REVERSE: {
      state.activeColor = card.color;
      state.direction *= -1;
      if (activeCount === 2) {
        addLog(
          state,
          `⇄ ${actor.name} jugó Reverse (en 2 jugadores actúa como Skip y vuelve a jugar).`,
          'action'
        );
        setBanner(state, '¡REVERSE!', `${actor.name} vuelve a jugar`, 'action');
        evaluateUnoAfterPlay(state, actor);
        state.currentPlayerIndex = actorIndex;
      } else {
        const dirText = state.direction === 1 ? 'horario ↻' : 'antihorario ↺';
        addLog(state, `⇄ ${actor.name} cambió la dirección a ${dirText}.`, 'action');
        setBanner(state, '¡CAMBIO DE DIRECCIÓN!', `Ahora va en sentido ${dirText}`, 'action');
        evaluateUnoAfterPlay(state, actor);
        state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
      }
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.DISCARD_ALL: {
      state.activeColor = card.color;
      const sameColorCards = actor.hand.filter((c) => c.color === card.color);
      actor.hand = actor.hand.filter((c) => c.color !== card.color);

      if (sameColorCards.length > 0) {
        const topCard = state.discardPile.pop();
        state.discardPile.push(...sameColorCards, topCard);
      }

      const totalDropped = sameColorCards.length + 1;
      addLog(
        state,
        `🔥 ¡Discard All! ${actor.name} eliminó ${totalDropped} cartas ${COLOR_LABELS[card.color]} de su mano.`,
        'special'
      );
      setBanner(
        state,
        `¡DISCARD ALL! (-${totalDropped})`,
        `${actor.name} descartó todo su ${COLOR_LABELS[card.color]}`,
        'special'
      );

      if (checkMercyAndVictory(state) !== 'continue') return state;
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.SKIP_EVERYONE: {
      state.activeColor = card.color;
      addLog(
        state,
        `⚡ ¡Skip Everyone! ${actor.name} salta a todos y vuelve a jugar.`,
        'special'
      );
      setBanner(state, '¡SKIP EVERYONE!', `${actor.name} juega de nuevo`, 'special');
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = actorIndex;
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.DRAW2: {
      state.activeColor = card.color;
      state.pendingDraw += effectiveDraw;
      state.lastDrawValue = effectiveDraw;
      const nextIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      addLog(
        state,
        `💣 ${actor.name} lanzó +2${noMercyTag} (valor +${effectiveDraw} · acumulado: +${state.pendingDraw}) hacia ${state.players[nextIdx].name}.`,
        'danger'
      );
      setBanner(
        state,
        `¡ACUMULADO +${state.pendingDraw}!${doubledByNoMercy ? ' (×2 NO MERCY)' : ''}`,
        `${state.players[nextIdx].name} debe apilar ≥+${effectiveDraw} o robar`,
        'danger'
      );
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = nextIdx;
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.DRAW4: {
      state.activeColor = card.color;
      state.pendingDraw += effectiveDraw;
      state.lastDrawValue = effectiveDraw;
      const nextIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      addLog(
        state,
        `💣 ${actor.name} lanzó +4 ${COLOR_LABELS[card.color]}${noMercyTag} (valor +${effectiveDraw} · acumulado: +${state.pendingDraw}) hacia ${state.players[nextIdx].name}.`,
        'danger'
      );
      setBanner(
        state,
        `¡ACUMULADO +${state.pendingDraw}!${doubledByNoMercy ? ' (×2 NO MERCY)' : ''}`,
        `${state.players[nextIdx].name} debe apilar ≥+${effectiveDraw} o robar`,
        'danger'
      );
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = nextIdx;
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.WILD_REVERSE_DRAW4: {
      state.activeColor = chosenColor || 'red';
      state.direction *= -1;
      state.pendingDraw += effectiveDraw;
      state.lastDrawValue = effectiveDraw;
      const nextIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      addLog(
        state,
        `🌪️ ${actor.name} jugó +4 Reverse${noMercyTag} (${COLOR_LABELS[state.activeColor]}). Cambia dirección y ${state.players[nextIdx].name} enfrenta +${state.pendingDraw}.`,
        'danger'
      );
      setBanner(
        state,
        `¡+4 REVERSE${doubledByNoMercy ? ' ×2' : ''}! (Total +${state.pendingDraw})`,
        `Color: ${COLOR_LABELS[state.activeColor]} · Mín apilar: +${effectiveDraw}`,
        'danger'
      );
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = nextIdx;
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.WILD_DRAW6: {
      state.activeColor = chosenColor || 'red';
      state.pendingDraw += effectiveDraw;
      state.lastDrawValue = effectiveDraw;
      const nextIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      addLog(
        state,
        `💥 ${actor.name} jugó Wild +6${noMercyTag} (${COLOR_LABELS[state.activeColor]}). Acumulado: +${state.pendingDraw} para ${state.players[nextIdx].name}.`,
        'danger'
      );
      setBanner(
        state,
        `¡WILD +6${doubledByNoMercy ? ' ×2' : ''}! (Total +${state.pendingDraw})`,
        `${state.players[nextIdx].name} debe apilar ≥+${effectiveDraw} o robar`,
        'danger'
      );
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = nextIdx;
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.WILD_REVERSE_DRAW8: {
      state.activeColor = chosenColor || 'red';
      state.direction *= -1;
      state.pendingDraw += effectiveDraw;
      state.lastDrawValue = effectiveDraw;
      const nextIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      addLog(
        state,
        `🌋 ${actor.name} lanzó Wild Reverse +8${noMercyTag} (${COLOR_LABELS[state.activeColor]}). Cambia dirección y ${state.players[nextIdx].name} enfrenta +${state.pendingDraw}.`,
        'danger'
      );
      setBanner(
        state,
        `¡WILD REVERSE +8${doubledByNoMercy ? ' ×2' : ''}! (Total +${state.pendingDraw})`,
        `Color: ${COLOR_LABELS[state.activeColor]} · Mín apilar: +${effectiveDraw}`,
        'danger'
      );
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = nextIdx;
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.WILD_DRAW10: {
      state.activeColor = chosenColor || 'red';
      state.pendingDraw += effectiveDraw;
      state.lastDrawValue = effectiveDraw;
      const nextIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      addLog(
        state,
        `☄️ ${actor.name} desató WILD +10${noMercyTag} (${COLOR_LABELS[state.activeColor]}). ¡Acumulado: +${state.pendingDraw} para ${state.players[nextIdx].name}!`,
        'danger'
      );
      setBanner(
        state,
        `¡WILD +10${doubledByNoMercy ? ' ×2' : ''}! (Total +${state.pendingDraw})`,
        `${state.players[nextIdx].name} debe apilar ≥+${effectiveDraw} o robar`,
        'danger'
      );
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = nextIdx;
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.WILD_COLOR_ROULETTE: {
      const victimIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      const victim = state.players[victimIdx];
      evaluateUnoAfterPlay(state, actor);
      state.phase = 'choosing_roulette_color';
      state.pendingAction = {
        type: 'roulette_color',
        sourceId: actor.id,
        victimId: victim.id,
        victimIndex: victimIdx,
      };
      addLog(
        state,
        `🎡 ¡Color Roulette! ${actor.name} obliga a ${victim.name} a elegir un color y revelar cartas hasta encontrarlo.`,
        'special'
      );
      setBanner(
        state,
        '¡COLOR ROULETTE!',
        `${victim.name} debe elegir un color y tentar a la suerte`,
        'special'
      );
      return state;
    }

    case CARD_TYPES.WILD_DISCARD_ALL: {
      const targetDiscardColor = discardColor || chosenColor || 'red';
      const continueColor = chosenColor || targetDiscardColor;

      const matching = actor.hand.filter((c) => c.color === targetDiscardColor);
      actor.hand = actor.hand.filter((c) => c.color !== targetDiscardColor);

      if (matching.length > 0) {
        const topCard = state.discardPile.pop();
        state.discardPile.push(...matching, topCard);
      }

      state.activeColor = continueColor;
      addLog(
        state,
        `🌈 ¡Wild Discard All! ${actor.name} descartó ${matching.length} carta(s) ${COLOR_LABELS[targetDiscardColor]} y eligió continuar con ${COLOR_LABELS[continueColor]}.`,
        'special'
      );
      setBanner(
        state,
        `¡WILD DISCARD ALL! (-${matching.length})`,
        `Descartó ${COLOR_LABELS[targetDiscardColor]} · Sigue ${COLOR_LABELS[continueColor]}`,
        'special'
      );

      if (checkMercyAndVictory(state) !== 'continue') return state;
      evaluateUnoAfterPlay(state, actor);
      state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.WILD_FINAL_ATTACK: {
      state.activeColor = chosenColor || 'red';
      const revealedHand = [...actor.hand];
      const actionCount = revealedHand.filter(isActionOrWildCard).length;
      const megaTrigger = actionCount >= 7;

      const victimIdx = getNextActivePlayerIndex(state, actorIndex, 1);
      const victim = state.players[victimIdx];
      const others = state.players.filter(
        (p) => !p.eliminated && p.id !== actor.id && p.id !== victim.id
      );

      const victimsSummary = [];

      const victimDrawTarget = megaTrigger ? 25 : actionCount;
      let victimDrawn = 0;
      for (let i = 0; i < victimDrawTarget; i++) {
        const drawn = drawOneFromPile(state);
        if (!drawn) break;
        victim.hand.push(drawn);
        victimDrawn++;
      }
      victimsSummary.push({
        id: victim.id,
        name: victim.name,
        drawn: victimDrawn,
        isPrimary: true,
      });

      if (megaTrigger) {
        for (const other of others) {
          let otherDrawn = 0;
          for (let i = 0; i < 5; i++) {
            const drawn = drawOneFromPile(state);
            if (!drawn) break;
            other.hand.push(drawn);
            otherDrawn++;
          }
          victimsSummary.push({
            id: other.id,
            name: other.name,
            drawn: otherDrawn,
            isPrimary: false,
          });
        }
      }

      state.lastFinalAttack = {
        id: Date.now() + Math.random(),
        attackerId: actor.id,
        attackerName: actor.name,
        chosenColor: state.activeColor,
        revealedHand,
        actionCount,
        megaTrigger,
        victims: victimsSummary,
      };

      addLog(
        state,
        megaTrigger
          ? `⚔️ ¡WILD FINAL ATTACK DEFINITIVO! ${actor.name} reveló ${actionCount} cartas de acción/comodín: ¡${victim.name} roba ${victimDrawn} y los demás roban 5!`
          : `⚔️ ¡Wild Final Attack! ${actor.name} reveló ${actionCount} carta(s) de acción/comodín: ${victim.name} roba ${victimDrawn}.`,
        'danger'
      );
      setBanner(
        state,
        megaTrigger ? '⚔️ ¡FINAL ATTACK MASIVO (+25 / +5)!' : `⚔️ ¡FINAL ATTACK (+${victimDrawn})!`,
        `${actor.name} reveló ${actionCount} acciones/comodines · Color: ${COLOR_LABELS[state.activeColor]}`,
        'danger'
      );

      evaluateUnoAfterPlay(state, actor);

      const status = checkMercyAndVictory(state, {
        resumeTurnFromIndex: actorIndex,
        resumeTurnSteps: 1,
      });
      if (status !== 'continue') return state;

      state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
      state.turnCount++;
      return state;
    }

    case CARD_TYPES.WILD_SUDDEN_DEATH: {
      state.activeColor = chosenColor || 'red';
      const activeList = getActivePlayers(state);
      let totalDrawn = 0;

      for (const p of activeList) {
        while (p.hand.length < SUDDEN_DEATH_TARGET) {
          const drawn = drawOneFromPile(state);
          if (!drawn) break;
          p.hand.push(drawn);
          totalDrawn++;
        }
        state.preCalledUno[p.id] = false;
      }

      state.unoVulnerablePlayerId = null;

      addLog(
        state,
        `☠️ ¡WILD SUDDEN DEATH! (${COLOR_LABELS[state.activeColor]}). Todos los jugadores robaron hasta tener ${SUDDEN_DEATH_TARGET} cartas (${totalDrawn} cartas repartidas).`,
        'danger'
      );
      setBanner(
        state,
        `☠️ ¡SUDDEN DEATH (${SUDDEN_DEATH_TARGET} CARTAS)!`,
        `Todos al borde de la eliminación · Color: ${COLOR_LABELS[state.activeColor]}`,
        'danger'
      );

      state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
      state.turnCount++;
      return state;
    }

    default:
      state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
      state.turnCount++;
      return state;
  }
}

/**
 * Plays a card from the current player's hand.
 * `options` can be a color string (for backwards compatibility) or:
 * `{ chosenColor?: string, discardColor?: string, useNoMercyCoin?: boolean }`.
 */
export function playCard(prevState, playerId, cardId, options = null) {
  if (prevState.phase !== 'playing') return prevState;

  const opts =
    typeof options === 'string'
      ? { chosenColor: options }
      : options || {};
  const { chosenColor = null, discardColor = null, useNoMercyCoin = false } = opts;

  const actorIndex = prevState.currentPlayerIndex;
  const currentPlayer = prevState.players[actorIndex];
  if (!currentPlayer || currentPlayer.id !== playerId || currentPlayer.eliminated) {
    return prevState;
  }

  const cardIdx = currentPlayer.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return prevState;

  const card = currentPlayer.hand[cardIdx];
  const canUseNoMercy =
    useNoMercyCoin &&
    card.drawValue > 0 &&
    currentPlayer.coin?.side === COIN_SIDES.NO_MERCY &&
    !currentPlayer.coin?.used;

  if (!canPlayCard(card, prevState, { useNoMercyCoin: canUseNoMercy })) {
    return prevState;
  }

  const state = cloneState(prevState);

  // Starting the next turn's action closes any previous player's UNO catch window
  if (state.unoVulnerablePlayerId && state.unoVulnerablePlayerId !== playerId) {
    state.unoVulnerablePlayerId = null;
  }

  const actor = state.players[actorIndex];
  const [playedCard] = actor.hand.splice(cardIdx, 1);
  state.discardPile.push(playedCard);
  state.hasDrawnThisTurn = false;
  state.lastRoulette = null;
  state.lastFinalAttack = null;

  if (canUseNoMercy) {
    actor.coin.used = true;
  }

  // Immediate win if last card
  if (actor.hand.length === 0) {
    checkMercyAndVictory(state);
    return state;
  }

  // Wild Discard All has a 2-step choice (discardColor -> continueColor) unless both provided
  if (playedCard.type === CARD_TYPES.WILD_DISCARD_ALL) {
    if (!discardColor) {
      state.phase = 'choosing_wild_discard_color';
      state.pendingAction = {
        type: 'wild_discard_color',
        playerId: actor.id,
        actorIndex,
        card: playedCard,
      };
      return state;
    }
    if (!chosenColor) {
      return applyWildDiscardStep(state, actorIndex, discardColor);
    }
  }

  const needsColorChoice =
    playedCard.type === CARD_TYPES.WILD_REVERSE_DRAW4 ||
    playedCard.type === CARD_TYPES.WILD_DRAW6 ||
    playedCard.type === CARD_TYPES.WILD_REVERSE_DRAW8 ||
    playedCard.type === CARD_TYPES.WILD_DRAW10 ||
    playedCard.type === CARD_TYPES.WILD_FINAL_ATTACK ||
    playedCard.type === CARD_TYPES.WILD_SUDDEN_DEATH;

  if (needsColorChoice && !chosenColor) {
    state.phase = 'choosing_color';
    state.pendingAction = {
      type: 'wild_color',
      playerId: actor.id,
      actorIndex,
      card: playedCard,
      doubledByNoMercy: canUseNoMercy,
    };
    return state;
  }

  return finalizeCardEffect(state, actorIndex, playedCard, {
    chosenColor,
    discardColor,
    doubledByNoMercy: canUseNoMercy,
  });
}

function applyWildDiscardStep(state, actorIndex, discardColor) {
  const actor = state.players[actorIndex];
  const matching = actor.hand.filter((c) => c.color === discardColor);
  actor.hand = actor.hand.filter((c) => c.color !== discardColor);

  if (matching.length > 0) {
    const topCard = state.discardPile.pop();
    state.discardPile.push(...matching, topCard);
  }

  addLog(
    state,
    `🌈 ${actor.name} descartó ${matching.length} carta(s) ${COLOR_LABELS[discardColor]} con Wild Discard All.`,
    'special'
  );

  // If discarding emptied the player's hand -> instant victory!
  if (actor.hand.length === 0) {
    state.phase = 'playing';
    state.pendingAction = null;
    checkMercyAndVictory(state);
    return state;
  }

  state.phase = 'choosing_wild_continue_color';
  state.pendingAction = {
    type: 'wild_continue_color',
    playerId: actor.id,
    actorIndex,
    discardedColor: discardColor,
    discardedCount: matching.length,
  };
  return state;
}

/**
 * Step 1 of Wild Discard All: choose which color to discard from hand.
 */
export function resolveWildDiscardColor(prevState, discardColor) {
  if (prevState.phase !== 'choosing_wild_discard_color' || !prevState.pendingAction) {
    return prevState;
  }
  const state = cloneState(prevState);
  const { actorIndex } = state.pendingAction;
  return applyWildDiscardStep(state, actorIndex, discardColor);
}

/**
 * Step 2 of Wild Discard All: choose the active color that will continue the match.
 */
export function resolveWildContinueColor(prevState, continueColor) {
  if (prevState.phase !== 'choosing_wild_continue_color' || !prevState.pendingAction) {
    return prevState;
  }
  const state = cloneState(prevState);
  const { actorIndex, discardedColor, discardedCount } = state.pendingAction;
  const actor = state.players[actorIndex];

  state.activeColor = continueColor;
  state.phase = 'playing';
  state.pendingAction = null;

  addLog(
    state,
    `🌈 ${actor.name} eligió continuar con el color ${COLOR_LABELS[continueColor]}.`,
    'special'
  );
  setBanner(
    state,
    `¡WILD DISCARD ALL! (-${discardedCount})`,
    `Descartó ${COLOR_LABELS[discardedColor]} · Sigue ${COLOR_LABELS[continueColor]}`,
    'special'
  );

  evaluateUnoAfterPlay(state, actor);
  state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
  state.turnCount++;
  return state;
}

/**
 * Resolves color selection after playing a Wild card.
 */
export function resolveWildColor(prevState, color) {
  if (prevState.phase !== 'choosing_color' || !prevState.pendingAction) {
    return prevState;
  }
  const state = cloneState(prevState);
  const { actorIndex, card, doubledByNoMercy } = state.pendingAction;
  state.phase = 'playing';
  state.pendingAction = null;
  return finalizeCardEffect(state, actorIndex, card, {
    chosenColor: color,
    doubledByNoMercy: Boolean(doubledByNoMercy),
  });
}

/**
 * Resolves swap target selection after playing a 7 (in 3-4 player games).
 */
export function resolveSwapTarget(prevState, targetPlayerId) {
  if (prevState.phase !== 'choosing_swap_target' || !prevState.pendingAction) {
    return prevState;
  }
  const state = cloneState(prevState);
  const { actorIndex } = state.pendingAction;
  const actor = state.players[actorIndex];
  const target = state.players.find(
    (p) => p.id === targetPlayerId && !p.eliminated && p.id !== actor.id
  );
  if (!target) return prevState;

  const temp = actor.hand;
  actor.hand = target.hand;
  target.hand = temp;

  state.phase = 'playing';
  state.pendingAction = null;

  addLog(
    state,
    `🤝 ¡Carta 7! ${actor.name} intercambió su mano con ${target.name}.`,
    'special'
  );
  setBanner(
    state,
    '¡INTERCAMBIO DE MANOS! (7)',
    `${actor.name} ⇄ ${target.name}`,
    'special'
  );

  evaluateUnoAfterPlay(state, actor);
  state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
  state.turnCount++;
  return state;
}

/**
 * Resolves Color Roulette.
 */
export function resolveColorRoulette(prevState, chosenColor) {
  if (prevState.phase !== 'choosing_roulette_color' || !prevState.pendingAction) {
    return prevState;
  }

  const state = cloneState(prevState);
  const { victimIndex } = state.pendingAction;
  const victim = state.players[victimIndex];

  state.unoVulnerablePlayerId = null;

  const revealedCards = [];
  let matched = false;

  while (!matched) {
    const drawn = drawOneFromPile(state);
    if (!drawn) break;
    revealedCards.push(drawn);
    victim.hand.push(drawn);
    if (drawn.color === chosenColor) {
      matched = true;
    }
    if (victim.hand.length >= MERCY_LIMIT) {
      break;
    }
  }

  state.activeColor = chosenColor;
  state.phase = 'playing';
  state.pendingAction = null;
  state.lastRoulette = {
    id: Date.now() + Math.random(),
    victimId: victim.id,
    victimName: victim.name,
    chosenColor,
    revealedCards,
    eliminated: victim.hand.length >= MERCY_LIMIT,
  };

  addLog(
    state,
    `🎡 ${victim.name} eligió ${COLOR_LABELS[chosenColor]} en Color Roulette, reveló ${revealedCards.length} carta(s) y pierde su turno.`,
    'special'
  );
  setBanner(
    state,
    `COLOR ROULETTE: +${revealedCards.length}`,
    `${victim.name} eligió ${COLOR_LABELS[chosenColor]} y pierde el turno`,
    'special'
  );

  const status = checkMercyAndVictory(state, {
    resumeTurnFromIndex: victimIndex,
    resumeTurnSteps: 1,
  });
  if (status !== 'continue') return state;

  state.currentPlayerIndex = getNextActivePlayerIndex(state, victimIndex, 1);
  state.turnCount++;
  return state;
}

/**
 * Current player accepts accumulated draw stack or draws during a normal turn.
 */
export function drawAction(prevState, playerId) {
  if (prevState.phase !== 'playing') return prevState;

  const actorIndex = prevState.currentPlayerIndex;
  const currentPlayer = prevState.players[actorIndex];
  if (!currentPlayer || currentPlayer.id !== playerId || currentPlayer.eliminated) {
    return prevState;
  }

  const state = cloneState(prevState);

  if (state.unoVulnerablePlayerId && state.unoVulnerablePlayerId !== playerId) {
    state.unoVulnerablePlayerId = null;
  }

  const actor = state.players[actorIndex];
  state.lastRoulette = null;
  state.lastFinalAttack = null;

  // Case 1: Accepting accumulated draw penalty
  if (state.pendingDraw > 0) {
    const count = state.pendingDraw;
    let drawnCount = 0;
    for (let i = 0; i < count; i++) {
      const card = drawOneFromPile(state);
      if (!card) break;
      actor.hand.push(card);
      drawnCount++;
    }

    state.pendingDraw = 0;
    state.lastDrawValue = 0;
    state.hasDrawnThisTurn = false;
    state.preCalledUno[actor.id] = false;

    addLog(
      state,
      `💥 ${actor.name} no pudo apilar, robó ${drawnCount} cartas y perdió su turno.`,
      'danger'
    );
    setBanner(
      state,
      `¡ROBA ${drawnCount} CARTAS!`,
      `${actor.name} recibe la penalización y pierde turno`,
      'danger'
    );

    const status = checkMercyAndVictory(state, {
      resumeTurnFromIndex: actorIndex,
      resumeTurnSteps: 1,
    });
    if (status !== 'continue') return state;

    state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
    state.turnCount++;
    return state;
  }

  // Case 2: Already drew once in 'single' mode
  if (state.drawMode === 'single' && state.hasDrawnThisTurn) {
    return passTurnAfterDraw(state, playerId);
  }

  // Case 3: Official No Mercy "draw until playable" mode
  if (state.drawMode === 'until_playable') {
    let drawnCount = 0;
    let foundPlayable = false;

    while (!foundPlayable && actor.hand.length < MERCY_LIMIT) {
      const card = drawOneFromPile(state);
      if (!card) break;
      actor.hand.push(card);
      drawnCount++;
      if (canPlayCard(card, state)) {
        foundPlayable = true;
      }
    }

    state.preCalledUno[actor.id] = false;
    addLog(
      state,
      `🃏 ${actor.name} robó ${drawnCount} carta(s) buscando jugada.`,
      'info'
    );

    const status = checkMercyAndVictory(state, {
      resumeTurnFromIndex: actorIndex,
      resumeTurnSteps: 1,
      keepSameTurn: foundPlayable,
    });
    if (status !== 'continue') return state;

    if (!foundPlayable) {
      state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
      state.turnCount++;
    } else {
      state.hasDrawnThisTurn = true;
    }
    return state;
  }

  // Case 4: Standard single draw mode
  const drawn = drawOneFromPile(state);
  if (!drawn) {
    state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
    state.turnCount++;
    return state;
  }

  actor.hand.push(drawn);
  state.preCalledUno[actor.id] = false;

  const isPlayable = canPlayCard(drawn, state);
  const status = checkMercyAndVictory(state, {
    resumeTurnFromIndex: actorIndex,
    resumeTurnSteps: 1,
    keepSameTurn: isPlayable,
  });
  if (status !== 'continue') return state;

  if (isPlayable) {
    state.hasDrawnThisTurn = true;
    addLog(state, `🃏 ${actor.name} robó 1 carta (¡es jugable!).`, 'info');
    return state;
  }

  addLog(state, `🃏 ${actor.name} robó 1 carta y pasó su turno.`, 'info');
  state.hasDrawnThisTurn = false;
  state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
  state.turnCount++;
  return state;
}

export function passTurnAfterDraw(prevState, playerId) {
  if (prevState.phase !== 'playing' || !prevState.hasDrawnThisTurn) return prevState;
  const actorIndex = prevState.currentPlayerIndex;
  const currentPlayer = prevState.players[actorIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) return prevState;

  const state = cloneState(prevState);
  state.hasDrawnThisTurn = false;
  addLog(state, `⏭️ ${currentPlayer.name} pasó su turno.`, 'info');
  state.currentPlayerIndex = getNextActivePlayerIndex(state, actorIndex, 1);
  state.turnCount++;
  return state;
}

/**
 * Sandbox helper: injects a specific card into a player's hand.
 */
export function injectSandboxCard(prevState, playerId, cardSpec) {
  if (prevState.phase === 'game_over') return prevState;
  const state = cloneState(prevState);
  const player = state.players.find((p) => p.id === playerId && !p.eliminated);
  if (!player) return prevState;

  const card = createCard(cardSpec);
  player.hand.push(card);
  addLog(
    state,
    `🧪 [Pruebas] Se añadió ${getCardLabel(card)} a la mano de ${player.name}.`,
    'system'
  );
  checkMercyAndVictory(state, { keepSameTurn: true });
  return state;
}

/**
 * Sandbox helper: switches or resets a player's coin so you can test Mercy and No Mercy freely.
 */
export function setSandboxCoin(prevState, playerId, side) {
  if (prevState.phase === 'game_over') return prevState;
  const state = cloneState(prevState);
  const player = state.players.find((p) => p.id === playerId && !p.eliminated);
  if (!player) return prevState;

  player.coin = {
    side: side === COIN_SIDES.NO_MERCY ? COIN_SIDES.NO_MERCY : COIN_SIDES.MERCY,
    used: false,
  };
  addLog(
    state,
    `🧪 [Pruebas] Ficha de ${player.name} configurada a ${
      player.coin.side === COIN_SIDES.MERCY ? 'Mercy (Piedad)' : 'No Mercy (×2)'
    } (disponible).`,
    'system'
  );
  return state;
}
