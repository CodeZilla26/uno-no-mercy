import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  COIN_SIDES,
  COLORS,
  COLOR_LABELS,
  MERCY_LIMIT,
  getCardLabel,
} from '../game/constants.js';
import {
  activateMercyCoin,
  canPlayCard,
  catchUno,
  declareUno,
  drawAction,
  getPlayableCards,
  passTurnAfterDraw,
  playCard,
  resolveColorRoulette,
  resolveMercySave,
  resolveSwapTarget,
  resolveWildColor,
  resolveWildContinueColor,
  resolveWildDiscardColor,
} from '../game/engine.js';
import { useBotController } from '../hooks/useBotController.js';
import {
  INTERACTION_TYPES,
  getInteractionMeta,
} from '../game/interactions.js';
import { sfx } from '../utils/sound.js';
import UnoCard from './UnoCard.jsx';
import OpponentSeat from './OpponentSeat.jsx';
import HandCarousel from './HandCarousel.jsx';
import ScreenEffectOverlay from './ScreenEffectOverlay.jsx';
import EpicCinematicOverlay from './EpicCinematicOverlay.jsx';
import ColorPickerModal from './ColorPickerModal.jsx';
import SwapPlayerModal from './SwapPlayerModal.jsx';
import RouletteModal from './RouletteModal.jsx';
import FinalAttackModal from './FinalAttackModal.jsx';
import MercySaveModal from './MercySaveModal.jsx';
import RulesModal from './RulesModal.jsx';
import SettingsModal from './SettingsModal.jsx';

const COLOR_ORDER = { red: 0, yellow: 1, green: 2, blue: 3, wild: 4 };

// Maps 1..5 opponents (2..6 total players) in true clockwise order around the table
// starting from the bottom (You at 6 o'clock -> Left -> Top-Left -> Top -> Top-Right -> Right)
const TABLE_SEAT_LAYOUTS = {
  1: ['seat-top'],
  2: ['seat-top-left', 'seat-top-right'],
  3: ['seat-mid-left', 'seat-top', 'seat-mid-right'],
  4: ['seat-mid-left', 'seat-top-left', 'seat-top-right', 'seat-mid-right'],
  5: ['seat-bot-left', 'seat-top-left', 'seat-top', 'seat-top-right', 'seat-bot-right'],
};

// Exact launch vector per physical table seat so every played card flies from who threw it
const SEAT_FLIGHT_ORIGINS = {
  self: { '--flight-x': '0px', '--flight-y': '118px', '--flight-rot': '-8deg' },
  'seat-top': { '--flight-x': '0px', '--flight-y': '-95px', '--flight-rot': '12deg' },
  'seat-top-left': { '--flight-x': '-125px', '--flight-y': '-78px', '--flight-rot': '-22deg' },
  'seat-top-right': { '--flight-x': '125px', '--flight-y': '-78px', '--flight-rot': '22deg' },
  'seat-mid-left': { '--flight-x': '-145px', '--flight-y': '0px', '--flight-rot': '-24deg' },
  'seat-mid-right': { '--flight-x': '145px', '--flight-y': '0px', '--flight-rot': '24deg' },
  'seat-bot-left': { '--flight-x': '-135px', '--flight-y': '68px', '--flight-rot': '-18deg' },
  'seat-bot-right': { '--flight-x': '135px', '--flight-y': '68px', '--flight-rot': '18deg' },
};

/**
 * Maps major table banners to short (~1s) non-blocking cinematics (3D coin flip or epic card flash).
 */
function classifyBannerCinematic(banner) {
  if (!banner || banner.id === 1 || !banner.title) return null;
  const title = banner.title;
  const upper = title.toUpperCase();

  if (upper.includes('SE SALVÓ CON MERCY') || upper.includes('FICHA MERCY ACTIVADA')) {
    return {
      id: banner.id,
      kind: 'coin_mercy',
      title: '¡FICHA MERCY!',
      subtitle: banner.subtitle || 'Mano renovada a 7 cartas',
      tone: 'special',
      durationMs: 1120,
    };
  }
  if (upper.includes('×2')) {
    return {
      id: banner.id,
      kind: 'coin_nomercy',
      title: '¡NO MERCY ×2!',
      subtitle: title,
      tone: 'danger',
      durationMs: 1120,
    };
  }
  if (upper.includes('COMODÍN +10')) {
    return {
      id: banner.id,
      kind: 'epic_draw10',
      icon: '+10',
      title: '¡COMODÍN +10!',
      subtitle: banner.subtitle,
      tone: 'danger',
      durationMs: 1020,
    };
  }
  if (upper.includes('REVERSA +8')) {
    return {
      id: banner.id,
      kind: 'epic_rev8',
      icon: '⇄+8',
      title: '¡REVERSA +8!',
      subtitle: banner.subtitle,
      tone: 'danger',
      durationMs: 1020,
    };
  }
  if (upper.includes('ATAQUE FINAL')) {
    return {
      id: banner.id,
      kind: 'epic_final_attack',
      icon: '⚔️',
      title: upper.includes('MASIVO') ? '¡ATAQUE FINAL +25!' : '¡ATAQUE FINAL!',
      subtitle: banner.subtitle,
      tone: 'danger',
      durationMs: 1050,
    };
  }
  if (upper.includes('MUERTE SÚBITA')) {
    return {
      id: banner.id,
      kind: 'epic_sudden_death',
      icon: '☠️ 24',
      title: '¡MUERTE SÚBITA!',
      subtitle: banner.subtitle,
      tone: 'danger',
      durationMs: 1100,
    };
  }
  if (upper.includes('MANOS ROTADAS')) {
    return {
      id: banner.id,
      kind: 'epic_pass_hands',
      icon: '↻ 0',
      title: '¡MANOS ROTADAS!',
      subtitle: banner.subtitle,
      tone: 'special',
      durationMs: 920,
    };
  }
  if (upper.includes('INTERCAMBIO DE MANOS')) {
    return {
      id: banner.id,
      kind: 'epic_swap_hands',
      icon: '⇄ 7',
      title: '¡CAMBIO DE MANO!',
      subtitle: banner.subtitle,
      tone: 'special',
      durationMs: 920,
    };
  }
  if (banner.tone === 'uno' && upper === '¡UNO!') {
    return {
      id: banner.id,
      kind: 'epic_uno',
      icon: 'UNO!',
      title: '¡UNO!',
      subtitle: banner.subtitle,
      tone: 'uno',
      durationMs: 900,
    };
  }
  if (upper.includes('ELIMINADO')) {
    return {
      id: banner.id,
      kind: 'epic_eliminated',
      icon: '☠️',
      title,
      subtitle: banner.subtitle,
      tone: 'danger',
      durationMs: 1050,
    };
  }
  return null;
}

/**
 * Deterministic slight rotation & offset per card ID so cards in the discard pile
 * stay planted naturally where they landed without jumping when new cards arrive.
 */
function getDiscardCardPose(cardId = '') {
  let hash = 0;
  for (let i = 0; i < cardId.length; i++) {
    hash = (hash * 31 + cardId.charCodeAt(i)) | 0;
  }
  const abs = Math.abs(hash);
  const angle = ((abs % 23) - 11); // -11deg .. +11deg
  const tx = (((abs >> 4) % 9) - 4); // -4px .. +4px
  const ty = (((abs >> 8) % 7) - 3); // -3px .. +3px
  return {
    '--rot': `${angle}deg`,
    '--tx': `${tx}px`,
    '--ty': `${ty}px`,
  };
}

export default function GameBoard({
  activeGame,
  myPlayerId,
  isOnlineMatch,
  isOnlineHost,
  roomCode,
  roomInteraction,
  disconnectedTimers = {},
  onSendInteraction,
  unreadChatCount = 0,
  onOpenChat,
  profile,
  onUpdateProfile,
  dispatchGameAction,
  onReturnOnlineToLobby,
  onLeaveOnlineRoom,
}) {
  const [showPauseMenu, setShowPauseMenu] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [armedNoMercy, setArmedNoMercy] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [dismissedRouletteId, setDismissedRouletteId] = useState(null);
  const [dismissedAttackId, setDismissedAttackId] = useState(null);
  const [showInteractionPicker, setShowInteractionPicker] = useState(false);
  const [interactionCooldown, setInteractionCooldown] = useState(false);
  const [activeScreenEffect, setActiveScreenEffect] = useState(null);
  const [activeCinematic, setActiveCinematic] = useState(null);
  const [sentEffectHint, setSentEffectHint] = useState('');

  const shellRef = useRef(null);
  const drawPileRef = useRef(null);
  const prevDrawCountRef = useRef(activeGame.drawPile.length);
  const lastBannerIdRef = useRef(null);
  const lastInteractionIdRef = useRef(roomInteraction?.id || null);
  const effectTimerRef = useRef(null);
  const cinematicTimerRef = useRef(null);

  const activeRoulette =
    activeGame.lastRoulette &&
    activeGame.lastRoulette.id !== dismissedRouletteId
      ? activeGame.lastRoulette
      : null;

  const activeFinalAttack =
    activeGame.lastFinalAttack &&
    activeGame.lastFinalAttack.id !== dismissedAttackId
      ? activeGame.lastFinalAttack
      : null;

  const modalPause = Boolean(
    activeRoulette || activeFinalAttack || (!isOnlineMatch && showPauseMenu)
  );

  // Automate AI bots (offline OR Host in online rooms with bots)
  useBotController({
    activeGame,
    canRunBots: !isOnlineMatch || isOnlineHost,
    modalPause,
    dispatchGameAction,
  });

  // Sound, screen-shake & short non-blocking cinematics for major table banners
  useEffect(() => {
    if (!activeGame.banner || activeGame.banner.id === lastBannerIdRef.current) {
      return undefined;
    }
    lastBannerIdRef.current = activeGame.banner.id;

    if (activeGame.banner.tone === 'danger') {
      sfx.heavyAttack();
      const el = shellRef.current;
      if (el) {
        el.classList.remove('is-shaking');
        void el.offsetWidth;
        el.classList.add('is-shaking');
        setTimeout(() => el.classList.remove('is-shaking'), 380);
      }
    } else if (activeGame.banner.tone === 'uno') {
      sfx.uno();
    } else if (activeGame.banner.tone === 'win') {
      sfx.win();
    } else if (activeGame.banner.tone === 'warning') {
      sfx.danger();
    }

    const nextCinematic = classifyBannerCinematic(activeGame.banner);
    if (!nextCinematic) return undefined;

    const showTimer = setTimeout(() => {
      setActiveCinematic(nextCinematic);
      if (cinematicTimerRef.current) clearTimeout(cinematicTimerRef.current);
      cinematicTimerRef.current = setTimeout(() => {
        setActiveCinematic((curr) =>
          curr?.id === nextCinematic.id ? null : curr
        );
      }, nextCinematic.durationMs);
    }, 0);

    return () => clearTimeout(showTimer);
  }, [activeGame.banner]);

  useEffect(() => {
    return () => {
      if (cinematicTimerRef.current) clearTimeout(cinematicTimerRef.current);
    };
  }, []);

  // Pulse the 3D draw pile whenever cards are drawn from it
  useEffect(() => {
    const nextCount = activeGame.drawPile.length;
    if (nextCount < prevDrawCountRef.current && drawPileRef.current) {
      const el = drawPileRef.current;
      el.classList.remove('is-drawing');
      void el.offsetWidth;
      el.classList.add('is-drawing');
      const t = setTimeout(() => el.classList.remove('is-drawing'), 340);
      prevDrawCountRef.current = nextCount;
      return () => clearTimeout(t);
    }
    prevDrawCountRef.current = nextCount;
    return undefined;
  }, [activeGame.drawPile.length]);

  // React to incoming live screen interactions from other online players
  useEffect(() => {
    if (!isOnlineMatch || !roomInteraction?.id) return undefined;
    if (roomInteraction.id === lastInteractionIdRef.current) return undefined;
    lastInteractionIdRef.current = roomInteraction.id;

    // Only apply visual effect on OTHER players' screens
    if (roomInteraction.fromUid === myPlayerId) return undefined;

    // Ignore stale interactions older than 10s
    if (
      roomInteraction.createdAt &&
      Date.now() - roomInteraction.createdAt > 10000
    ) {
      return undefined;
    }

    const meta = getInteractionMeta(roomInteraction.type);
    if (!meta) return undefined;

    if (sfx[meta.sound]) sfx[meta.sound]();
    if (roomInteraction.type === 'lightning' || roomInteraction.type === 'tomato') {
      const el = shellRef.current;
      if (el) {
        el.classList.remove('is-shaking');
        void el.offsetWidth;
        el.classList.add('is-shaking');
        setTimeout(() => el.classList.remove('is-shaking'), 380);
      }
    }

    const showTimer = setTimeout(() => {
      setActiveScreenEffect(roomInteraction);
      if (effectTimerRef.current) clearTimeout(effectTimerRef.current);
      effectTimerRef.current = setTimeout(() => {
        setActiveScreenEffect((curr) =>
          curr?.id === roomInteraction.id ? null : curr
        );
      }, meta.durationMs);
    }, 0);

    return () => clearTimeout(showTimer);
  }, [isOnlineMatch, roomInteraction, myPlayerId]);

  useEffect(() => {
    return () => {
      if (effectTimerRef.current) clearTimeout(effectTimerRef.current);
    };
  }, []);

  const handleTriggerInteraction = (typeId) => {
    if (!isOnlineMatch || interactionCooldown || !onSendInteraction) return;
    const meta = getInteractionMeta(typeId);
    if (!meta) return;

    sfx.select();
    onSendInteraction(typeId);
    setShowInteractionPicker(false);
    setInteractionCooldown(true);
    setSentEffectHint(`${meta.emoji} ¡Enviaste ${meta.label} a los rivales!`);

    setTimeout(() => setSentEffectHint(''), 2200);
    setTimeout(() => setInteractionCooldown(false), 4000);
  };

  // Order opponents clockwise starting right after `myPlayerId`
  const { me, opponents } = useMemo(() => {
    const myIdx = activeGame.players.findIndex((p) => p.id === myPlayerId);
    if (myIdx === -1) {
      return {
        me: activeGame.players[0] || null,
        opponents: activeGame.players.slice(1),
      };
    }
    const ordered = [];
    for (let offset = 1; offset < activeGame.players.length; offset++) {
      ordered.push(
        activeGame.players[(myIdx + offset) % activeGame.players.length]
      );
    }
    return { me: activeGame.players[myIdx], opponents: ordered };
  }, [activeGame, myPlayerId]);

  const reconnectingTurnBanner = useMemo(() => {
    if (!activeGame || activeGame.phase === 'game_over') return null;
    const blockingId =
      activeGame.pendingAction?.playerId ||
      activeGame.pendingAction?.victimId ||
      activeGame.players[activeGame.currentPlayerIndex]?.id;
    if (!blockingId || blockingId === myPlayerId) return null;
    const timer = disconnectedTimers[blockingId];
    if (!timer) return null;
    const target = activeGame.players.find((p) => p.id === blockingId);
    if (!target || target.eliminated) return null;
    return `📡 Esperando reconexión de ${target.name} (${timer.remainingSec}s)...`;
  }, [activeGame, myPlayerId, disconnectedTimers]);

  if (!me) return null;

  const hasHumanOpponents = opponents.some((o) => !o.isBot);
  const visibleDiscardStack = activeGame.discardPile.slice(-4);
  const currentPlayer = activeGame.players[activeGame.currentPlayerIndex];
  const isMyTurn =
    activeGame.phase === 'playing' &&
    currentPlayer?.id === myPlayerId &&
    !me.eliminated &&
    !modalPause;

  const iHaveMercy = me.coin?.side === COIN_SIDES.MERCY && !me.coin?.used;
  const iHaveNoMercy = me.coin?.side === COIN_SIDES.NO_MERCY && !me.coin?.used;
  const effectiveArmedNoMercy = isMyTurn && iHaveNoMercy && armedNoMercy;

  const myPlayableIds = new Set(
    isMyTurn ? getPlayableCards(me, activeGame).map((c) => c.id) : []
  );

  const selectedCard =
    isMyTurn && selectedCardId
      ? me.hand.find(
          (c) => c.id === selectedCardId && myPlayableIds.has(c.id)
        ) || null
      : null;

  const myCardCount = me.hand.length;
  const myDangerRatio = Math.min(100, Math.round((myCardCount / MERCY_LIMIT) * 100));
  const myDangerLevel =
    myCardCount >= 20 ? 'critical' : myCardCount >= 15 ? 'warning' : 'safe';

  const iAmUnoVulnerable =
    !me.eliminated &&
    myCardCount === 1 &&
    activeGame.unoVulnerablePlayerId === myPlayerId;
  const iAlreadyCalledUno =
    !me.eliminated && myCardCount === 1 && !iAmUnoVulnerable;
  const unoButtonActive = iAmUnoVulnerable;

  const myColorCounts = COLORS.reduce((acc, c) => {
    acc[c] = me.hand.filter((card) => card.color === c).length;
    return acc;
  }, {});

  // Friendly status if another online player is choosing a modal option
  let waitingRemotePrompt = null;
  if (
    activeGame.phase !== 'playing' &&
    activeGame.phase !== 'game_over' &&
    activeGame.pendingAction
  ) {
    const actorId =
      activeGame.phase === 'choosing_roulette_color'
        ? activeGame.pendingAction.victimId
        : activeGame.pendingAction.playerId;
    if (actorId && actorId !== myPlayerId) {
      const targetPlayer = activeGame.players.find((p) => p.id === actorId);
      const who = targetPlayer?.name || 'Jugador';
      if (activeGame.phase === 'choosing_roulette_color') {
        waitingRemotePrompt = `🎡 ${who} está eligiendo color en Ruleta de Color...`;
      } else if (activeGame.phase === 'mercy_save') {
        waitingRemotePrompt = `🛡️ ${who} alcanzó 25+ cartas y decide si usa su Ficha Mercy...`;
      } else if (activeGame.phase === 'choosing_swap_target') {
        waitingRemotePrompt = `🤝 ${who} está eligiendo con quién intercambiar mano...`;
      } else {
        waitingRemotePrompt = `🎨 ${who} está eligiendo color...`;
      }
    }
  }

  const commitPlayCard = (card) => {
    if (!isMyTurn) return;
    const useCoin = effectiveArmedNoMercy && card.drawValue > 0;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.playCard();
    dispatchGameAction((prev) =>
      playCard(prev, myPlayerId, card.id, { useNoMercyCoin: useCoin })
    );
  };

  const handleCardTap = (card) => {
    if (!isMyTurn) return;
    if (!profile.twoTapPlay || selectedCard?.id === card.id) {
      commitPlayCard(card);
    } else {
      sfx.select();
      setSelectedCardId(card.id);
    }
  };

  const handleDrawClick = () => {
    if (!isMyTurn) return;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.drawCard();
    dispatchGameAction((prev) => drawAction(prev, myPlayerId));
  };

  const handlePassTurn = () => {
    if (!isMyTurn || !activeGame.hasDrawnThisTurn) return;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.select();
    dispatchGameAction((prev) => passTurnAfterDraw(prev, myPlayerId));
  };

  const handleUseMercyCoin = () => {
    if (!isMyTurn || !iHaveMercy) return;
    setSelectedCardId(null);
    sfx.coinFlip();
    dispatchGameAction((prev) => activateMercyCoin(prev, myPlayerId));
  };

  const handleToggleNoMercy = () => {
    if (!isMyTurn || !iHaveNoMercy) return;
    sfx.coinFlip();
    setArmedNoMercy((v) => !v);
  };

  const handleDeclareUno = () => {
    if (!unoButtonActive) return;
    sfx.uno();
    dispatchGameAction((prev) => declareUno(prev, myPlayerId));
  };

  const handleCatchUno = () => {
    sfx.danger();
    dispatchGameAction((prev) => catchUno(prev, myPlayerId));
  };

  const winner = activeGame.winnerId
    ? activeGame.players.find((p) => p.id === activeGame.winnerId)
    : null;

  const sortedMyHand = [...me.hand].sort((a, b) => {
    if (COLOR_ORDER[a.color] !== COLOR_ORDER[b.color]) {
      return COLOR_ORDER[a.color] - COLOR_ORDER[b.color];
    }
    if (a.type !== b.type) return a.type.localeCompare(b.type);
    return (a.value ?? 99) - (b.value ?? 99);
  });

  return (
    <div ref={shellRef} className="apk-game-shell">
      {/* Minimal Native Game HUD */}
      <header className="apk-hud">
        <button
          type="button"
          className="hud-circle-btn"
          onClick={() => {
            sfx.select();
            setShowPauseMenu(true);
          }}
          aria-label="Menú de pausa"
        >
          ☰
        </button>

        <div className="apk-hud-center">
          {isOnlineMatch && roomCode && (
            <span className="hud-online-pill" title="Sala activa">
              🌐 {roomCode}
            </span>
          )}
          {activeGame.removedCards.length > 0 && (
            <span className="hud-removed-pill" title="Cartas apartadas de eliminados">
              ☠️ {activeGame.removedCards.length}
            </span>
          )}
        </div>

        <div className="hud-right-group">
          {isOnlineMatch && hasHumanOpponents && onOpenChat && (
            <button
              type="button"
              className="hud-circle-btn hud-chat-btn"
              onClick={() => {
                sfx.select();
                setShowInteractionPicker(false);
                onOpenChat();
              }}
              aria-label="Abrir chat de la sala"
              title="Chat de la sala"
            >
              💬
              {unreadChatCount > 0 && (
                <span className="chat-unread-badge">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>
          )}
          {isOnlineMatch && hasHumanOpponents && (
            <button
              type="button"
              className={`hud-circle-btn fx-trigger-btn ${showInteractionPicker ? 'active' : ''} ${
                interactionCooldown ? 'cooling' : ''
              }`}
              onClick={() => {
                sfx.select();
                setShowInteractionPicker((v) => !v);
              }}
              aria-label="Lanzar efecto a rivales"
              title="Lanzar efectos (tomates, hielo, fuego...)"
            >
              🎭
            </button>
          )}
          <button
            type="button"
            className="hud-circle-btn"
            onClick={() =>
              onUpdateProfile({ soundEnabled: !profile.soundEnabled })
            }
            aria-label="Sonido"
          >
            {profile.soundEnabled ? '🔊' : '🔇'}
          </button>
        </div>
      </header>

      {/* Floating Emoji Screen-Effects Picker (when facing humans) */}
      {isOnlineMatch && hasHumanOpponents && showInteractionPicker && (
        <div className="fx-picker-popover">
          <div className="fx-picker-head">
            <span>Lanzar a los rivales</span>
            {interactionCooldown && <small>Espera un momento...</small>}
          </div>
          <div className="fx-picker-row">
            {INTERACTION_TYPES.map((item) => (
              <button
                key={item.id}
                type="button"
                className="fx-pick-btn"
                disabled={interactionCooldown}
                onClick={() => handleTriggerInteraction(item.id)}
                title={item.label}
              >
                <span className="fx-pick-emoji">{item.emoji}</span>
                <small>{item.label}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      {sentEffectHint && (
        <div className="fx-sent-toast" role="status">
          {sentEffectHint}
        </div>
      )}

      <div className="apk-table-body">
        <main className="apk-table-main">
          {/* Spatial 2-6 Player Circular Felt Table */}
          <section
            className={`table-arena-stage players-${opponents.length + 1} felt-${activeGame.activeColor} ${
              activeGame.pendingDraw > 0 ? 'has-pending-draw' : ''
            }`}
          >
            {/* Ambient Felt Mat + Animated Direction Ring */}
            <div className="table-felt-mat" aria-hidden="true">
              <svg
                viewBox="0 0 320 220"
                className={`table-direction-ring ${
                  activeGame.direction === 1 ? 'dir-cw' : 'dir-ccw'
                }`}
                preserveAspectRatio="none"
              >
                <ellipse
                  cx="160"
                  cy="110"
                  rx="144"
                  ry="94"
                  className="dir-orbit-track"
                />
              </svg>
              <div
                className={`dir-orbit-arrows ${
                  activeGame.direction === 1 ? 'dir-cw' : 'dir-ccw'
                }`}
              >
                <span className="dir-arrow top">➤</span>
                <span className="dir-arrow bottom">➤</span>
              </div>
            </div>

            {/* Opponents positioned around the table in true clockwise order */}
            {opponents.map((opp, idx) => {
              const layout = TABLE_SEAT_LAYOUTS[opponents.length] || TABLE_SEAT_LAYOUTS[5];
              const seatSlot = layout[idx] || 'seat-top';
              return (
                <OpponentSeat
                  key={opp.id}
                  player={opp}
                  seatSlot={seatSlot}
                  isCurrentTurn={
                    activeGame.phase !== 'game_over' && currentPlayer?.id === opp.id
                  }
                  isGameOver={activeGame.phase === 'game_over'}
                  isUnoVulnerable={activeGame.unoVulnerablePlayerId === opp.id}
                  reconnectSeconds={disconnectedTimers[opp.id]?.remainingSec ?? null}
                  onCatchUno={handleCatchUno}
                />
              );
            })}

            {/* Center Table Core (Banner + 3D Draw Pile + Rotated Discard Pile + Status Pill) */}
            <div className="table-center-hub">
              {reconnectingTurnBanner ? (
                <div
                  className={`event-banner compact tone-warning ${
                    activeCinematic ? 'is-cinematic-hidden' : ''
                  }`}
                >
                  <strong>{reconnectingTurnBanner}</strong>
                </div>
              ) : waitingRemotePrompt ? (
                <div
                  className={`event-banner compact tone-special ${
                    activeCinematic ? 'is-cinematic-hidden' : ''
                  }`}
                >
                  <strong>{waitingRemotePrompt}</strong>
                </div>
              ) : (
                activeGame.banner && (
                  <div
                    key={activeGame.banner.id}
                    className={`event-banner compact tone-${activeGame.banner.tone} ${
                      activeCinematic ? 'is-cinematic-hidden' : ''
                    }`}
                  >
                    <strong>{activeGame.banner.title}</strong>
                    {activeGame.banner.subtitle && (
                      <span>{activeGame.banner.subtitle}</span>
                    )}
                  </div>
                )
              )}

              <div className="apk-arena-core">
                {/* 3D Layered Draw Pile */}
                <div className="pile-block">
                  <div
                    ref={drawPileRef}
                    className={`draw-pile-wrap draw-pile-3d depth-${
                      activeGame.drawPile.length > 35
                        ? 3
                        : activeGame.drawPile.length > 12
                          ? 2
                          : activeGame.drawPile.length > 0
                            ? 1
                            : 0
                    }`}
                  >
                    <UnoCard
                      faceDown
                      size="md"
                      onClick={isMyTurn ? handleDrawClick : undefined}
                      className={
                        isMyTurn &&
                        (activeGame.pendingDraw > 0 || myPlayableIds.size === 0)
                          ? 'draw-pulse'
                          : ''
                      }
                    />
                    <span className="pile-count-tag">{activeGame.drawPile.length}</span>
                    {activeGame.pendingDraw > 0 && (
                      <div className="stack-badge">
                        <span>+{activeGame.pendingDraw}</span>
                        <small>≥+{activeGame.lastDrawValue}</small>
                      </div>
                    )}
                  </div>
                  {isMyTurn && (
                    <button
                      type="button"
                      className={
                        activeGame.pendingDraw > 0
                          ? 'btn-danger-sm'
                          : 'btn-secondary-sm'
                      }
                      onClick={handleDrawClick}
                    >
                      {activeGame.pendingDraw > 0
                        ? iHaveMercy &&
                          me.hand.length + activeGame.pendingDraw >= MERCY_LIMIT
                          ? `Tomar +${activeGame.pendingDraw} · 🛡️`
                          : `Tomar +${activeGame.pendingDraw}`
                        : activeGame.hasDrawnThisTurn
                          ? 'Pasar'
                          : 'Tomar'}
                    </button>
                  )}
                </div>

                {/* Discard Pile (physical rotated stack + launch trajectory & impact shockwave) */}
                <div className="pile-block">
                  <div className="discard-pile-wrap discard-pile-stack">
                    {visibleDiscardStack.length > 0 && (
                      <span
                        key={`ring-${visibleDiscardStack[visibleDiscardStack.length - 1].id}`}
                        className={`discard-impact-ring impact-${activeGame.activeColor} ${
                          visibleDiscardStack[visibleDiscardStack.length - 1].drawValue >= 4
                            ? 'is-heavy'
                            : ''
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    {visibleDiscardStack.map((card, idx) => {
                      const isTop = idx === visibleDiscardStack.length - 1;
                      let flightOrigin = null;
                      if (isTop && activeGame.lastPlayedById) {
                        if (activeGame.lastPlayedById === myPlayerId) {
                          flightOrigin = SEAT_FLIGHT_ORIGINS.self;
                        } else {
                          const oppIdx = opponents.findIndex(
                            (o) => o.id === activeGame.lastPlayedById
                          );
                          const layout =
                            TABLE_SEAT_LAYOUTS[opponents.length] || TABLE_SEAT_LAYOUTS[5];
                          const seatSlot = oppIdx >= 0 ? layout[oppIdx] : 'seat-top';
                          flightOrigin =
                            SEAT_FLIGHT_ORIGINS[seatSlot] || SEAT_FLIGHT_ORIGINS['seat-top'];
                        }
                      }
                      return (
                        <div
                          key={card.id}
                          className={`discard-stack-layer ${isTop ? 'is-top' : 'is-under'} ${
                            flightOrigin ? 'has-flight' : ''
                          }`}
                          style={{
                            ...getDiscardCardPose(card.id),
                            ...(flightOrigin || {}),
                            zIndex: idx + 1,
                          }}
                        >
                          <UnoCard card={card} size="md" />
                        </div>
                      );
                    })}
                  </div>
                  <span className="pile-caption">Descarte</span>
                </div>
              </div>

              {/* Compact Active Color & Turn Status Pill */}
              <div className={`table-status-strip strip-${activeGame.activeColor}`}>
                <span className={`color-gem gem-${activeGame.activeColor}`} />
                <strong className="strip-color-name">
                  {COLOR_LABELS[activeGame.activeColor]}
                </strong>
                <span className="strip-sep">·</span>
                <span className="strip-turn">
                  {activeGame.phase === 'game_over'
                    ? 'Fin'
                    : isMyTurn
                      ? effectiveArmedNoMercy
                        ? '🔥 ×2 Listo'
                        : '¡Tu turno!'
                      : currentPlayer?.name}
                </span>
              </div>
            </div>
          </section>

          {/* Bottom Player Dock */}
          <section
            className={`apk-player-dock ${isMyTurn ? 'is-your-turn' : ''} ${
              me.eliminated ? 'is-eliminated' : ''
            }`}
          >
            <div className="thumb-action-bar">
              {/* Left Thumb: Physical Circular Coin */}
              {!me.eliminated && me.coin ? (
                me.coin.side === COIN_SIDES.MERCY ? (
                  <button
                    type="button"
                    className={`thumb-coin-btn mercy ${me.coin.used ? 'used' : ''}`}
                    disabled={!isMyTurn || me.coin.used || activeGame.pendingDraw > 0}
                    onClick={handleUseMercyCoin}
                    title={
                      activeGame.pendingDraw > 0
                        ? `Resuelve primero el +${activeGame.pendingDraw} (si llegas a ${MERCY_LIMIT}+ cartas podrás salvarte con Mercy)`
                        : 'Usar Ficha Mercy (pon mano bajo mazo y toma 7)'
                    }
                  >
                    <span className="thumb-coin-icon">🛡️</span>
                    <span className="thumb-coin-label">
                      {me.coin.used ? 'USADA' : 'MERCY'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`thumb-coin-btn no-mercy ${me.coin.used ? 'used' : ''} ${
                      effectiveArmedNoMercy ? 'armed' : ''
                    }`}
                    disabled={!isMyTurn || me.coin.used}
                    onClick={handleToggleNoMercy}
                    title="Activar Ficha No Mercy (×2 a tu carta para tomar)"
                  >
                    <span className="thumb-coin-icon">🔥</span>
                    <span className="thumb-coin-label">
                      {me.coin.used
                        ? 'USADA'
                        : effectiveArmedNoMercy
                          ? '×2 ON'
                          : '×2'}
                    </span>
                  </button>
                )
              ) : (
                <div className="thumb-spacer" />
              )}

              {/* Center: Selected Card Confirm OR Pass OR Mercy Danger Bar */}
              <div className="thumb-center-slot">
                {selectedCard ? (
                  <button
                    type="button"
                    className="confirm-play-pill"
                    onClick={() => commitPlayCard(selectedCard)}
                  >
                    <span>{getCardLabel(selectedCard)}</span>
                    <strong>JUGAR ▶</strong>
                  </button>
                ) : isMyTurn && activeGame.hasDrawnThisTurn ? (
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={handlePassTurn}
                  >
                    ⏭️ Pasar turno
                  </button>
                ) : (
                  <div className="dock-player-status">
                    <span className="dock-player-name">
                      {me.name} · {myCardCount}/{MERCY_LIMIT}
                    </span>
                    {!me.eliminated && (
                      <div className="mercy-meter-track dock-track">
                        <div
                          className={`mercy-meter-fill ${myDangerLevel}`}
                          style={{ width: `${myDangerRatio}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Thumb: Giant Circular UNO Button (active ONLY at 1 card) */}
              <button
                type="button"
                className={[
                  'thumb-uno-btn',
                  iAmUnoVulnerable ? 'is-urgent' : '',
                  iAlreadyCalledUno ? 'is-safe' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={!unoButtonActive}
                onClick={handleDeclareUno}
                title={
                  iAmUnoVulnerable
                    ? '¡Grita UNO ahora!'
                    : iAlreadyCalledUno
                      ? '¡UNO anunciado!'
                      : 'Se activa cuando te quede 1 sola carta'
                }
              >
                <span>
                  {iAlreadyCalledUno
                    ? '✓ UNO'
                    : iAmUnoVulnerable
                      ? '¡UNO!'
                      : 'UNO'}
                </span>
              </button>
            </div>

            {me.eliminated ? (
              <div className="eliminated-notice">
                ☠️ Superaste las {MERCY_LIMIT} cartas y quedaste eliminado.
              </div>
            ) : (
              <HandCarousel
                cards={sortedMyHand}
                isMyTurn={isMyTurn}
                activeGame={activeGame}
                effectiveArmedNoMercy={effectiveArmedNoMercy}
                selectedCardId={selectedCard?.id || null}
                canPlayCardFn={canPlayCard}
                onCardTap={handleCardTap}
              />
            )}
          </section>
        </main>
      </div>

      {/* Pause Menu Sheet */}
      {showPauseMenu && (
        <div
          className="modal-backdrop"
          onClick={() => setShowPauseMenu(false)}
        >
          <div
            className="modal-panel pause-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-top">
              <h2>{isOnlineMatch ? `🌐 Sala ${roomCode}` : '⏸️ Pausa'}</h2>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowPauseMenu(false)}
                aria-label="Reanudar"
              >
                ✕
              </button>
            </div>

            <div className="pause-menu-grid">
              <button
                type="button"
                className="pause-action-btn primary"
                onClick={() => setShowPauseMenu(false)}
              >
                ▶ Continuar partida
              </button>
              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowRules(true);
                }}
              >
                📖 Reglas y Cartas
              </button>
              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowSettings(true);
                }}
              >
                ⚙️ Ajustes (Sonido / Control)
              </button>

              {isOnlineHost && (
                <button
                  type="button"
                  className="pause-action-btn"
                  onClick={() => {
                    setShowPauseMenu(false);
                    onReturnOnlineToLobby();
                  }}
                >
                  ↩️ Volver a la sala
                </button>
              )}

              <button
                type="button"
                className="pause-action-btn danger"
                onClick={() => {
                  setShowPauseMenu(false);
                  onLeaveOnlineRoom();
                }}
              >
                🚪 Salir de la sala
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Targeted Action Modals */}
      {activeGame.phase === 'choosing_color' &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <ColorPickerModal
            title="Elige el nuevo color activo"
            subtitle={
              activeGame.pendingAction.doubledByNoMercy
                ? '🔥 Ficha No Mercy activada: las cartas a tomar se duplicarán.'
                : 'Tu carta comodín cambiará el color en juego.'
            }
            onSelectColor={(color) => {
              sfx.select();
              dispatchGameAction((prev) => resolveWildColor(prev, color));
            }}
          />
        )}

      {activeGame.phase === 'choosing_wild_discard_color' &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <ColorPickerModal
            title="🌈 Comodín Descarta Todo — Paso 1/2"
            subtitle="Elige qué color de tu mano quieres descartar por completo:"
            colorCounts={myColorCounts}
            onSelectColor={(color) => {
              sfx.select();
              dispatchGameAction((prev) => resolveWildDiscardColor(prev, color));
            }}
          />
        )}

      {activeGame.phase === 'choosing_wild_continue_color' &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <ColorPickerModal
            title="🌈 Comodín Descarta Todo — Paso 2/2"
            subtitle={`Descartaste ${activeGame.pendingAction.discardedCount} carta(s) ${COLOR_LABELS[activeGame.pendingAction.discardedColor]}. Ahora elige el color que continuará:`}
            onSelectColor={(color) => {
              sfx.select();
              dispatchGameAction((prev) => resolveWildContinueColor(prev, color));
            }}
          />
        )}

      {activeGame.phase === 'choosing_roulette_color' &&
        activeGame.pendingAction?.victimId === myPlayerId && (
          <ColorPickerModal
            title="🎡 ¡Ruleta de Color!"
            subtitle="Elige un color: revelarás y tomarás cartas hasta que salga ese color (los comodines no cuentan) y perderás tu turno."
            onSelectColor={(color) => {
              sfx.heavyAttack();
              dispatchGameAction((prev) => resolveColorRoulette(prev, color));
            }}
          />
        )}

      {activeGame.phase === 'choosing_swap_target' &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <SwapPlayerModal
            opponents={opponents.filter((o) => !o.eliminated)}
            onSelectTarget={(targetId) => {
              sfx.select();
              dispatchGameAction((prev) => resolveSwapTarget(prev, targetId));
            }}
          />
        )}

      {activeGame.phase === 'mercy_save' &&
        !modalPause &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <MercySaveModal
            cardCount={activeGame.pendingAction.cardCount}
            onDecision={(useMercy) => {
              if (useMercy) sfx.coinFlip();
              else sfx.danger();
              dispatchGameAction((prev) => resolveMercySave(prev, useMercy));
            }}
          />
        )}

      {activeRoulette && (
        <RouletteModal
          roulette={activeRoulette}
          onClose={() => setDismissedRouletteId(activeRoulette.id)}
        />
      )}

      {activeFinalAttack && (
        <FinalAttackModal
          attack={activeFinalAttack}
          onClose={() => setDismissedAttackId(activeFinalAttack.id)}
        />
      )}

      {showRules && (
        <RulesModal
          includeExpansion={activeGame.includeExpansion}
          onClose={() => setShowRules(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          profile={profile}
          onUpdateProfile={onUpdateProfile}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Game Over Modal */}
      {activeGame.phase === 'game_over' && !modalPause && winner && (
        <div className="modal-backdrop">
          <div className="modal-panel winner-modal">
            <div className="winner-trophy">
              {winner.id === myPlayerId ? '🏆' : winner.avatar || '🤖'}
            </div>
            <h2>
              {activeGame.winReason === 'opponent_abandoned' &&
              winner.id === myPlayerId
                ? '¡GANASTE POR ABANDONO!'
                : winner.id === myPlayerId
                  ? '¡VICTORIA SIN PIEDAD!'
                  : `${winner.name} ganó la partida`}
            </h2>
            <p className="modal-subtitle">
              {activeGame.winReason === 'opponent_abandoned'
                ? `${activeGame.abandonedByName || 'El otro jugador'} abandonó la sala. ¡Has ganado la partida automáticamente!`
                : activeGame.winReason === 'empty_hand'
                  ? `${winner.name} se quedó sin cartas en el turno #${activeGame.turnCount}.`
                  : `${winner.name} fue el último jugador en pie tras la regla de 25 cartas.`}
            </p>
            <div className="winner-actions">
              {isOnlineHost ? (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={onReturnOnlineToLobby}
                >
                  ↻ Volver a la sala (Revancha)
                </button>
              ) : (
                <p className="waiting-host-note">
                  ⏳ Esperando a que el anfitrión inicie la revancha...
                </p>
              )}
              <button
                type="button"
                className="btn-secondary"
                onClick={onLeaveOnlineRoom}
              >
                🚪 Salir al menú principal
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Short Non-Blocking Cinematics (3D Coin Flip & Epic Cards) */}
      <EpicCinematicOverlay cinematic={activeCinematic} />
      {/* Live Screen Interaction Overlay (Tomatoes, Freeze, Fire, Lightning, Laugh) */}
      <ScreenEffectOverlay effect={activeScreenEffect} />
    </div>
  );
}
