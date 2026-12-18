import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CARD_TYPES,
  COIN_SIDES,
  COLORS,
  COLOR_LABELS,
  MERCY_LIMIT,
  getCardLabel,
} from './game/constants.js';
import {
  activateMercyCoin,
  canPlayCard,
  catchUno,
  createInitialGameState,
  declareUno,
  drawAction,
  getPlayableCards,
  getTopDiscard,
  injectSandboxCard,
  passTurnAfterDraw,
  playCard,
  resolveColorRoulette,
  resolveMercySave,
  resolveSwapTarget,
  resolveWildColor,
  resolveWildContinueColor,
  resolveWildDiscardColor,
  setSandboxCoin,
} from './game/engine.js';
import {
  chooseBotColor,
  chooseBotMove,
  chooseBotSwapTarget,
  shouldBotRememberUno,
  shouldBotUseMercyCoin,
} from './game/bot.js';
import {
  loadProfile,
  resetStatsInProfile,
  saveProfile,
} from './utils/storage.js';
import { setAudioPreferences, sfx } from './utils/sound.js';
import Lobby from './components/Lobby.jsx';
import UnoCard from './components/UnoCard.jsx';
import OpponentSeat from './components/OpponentSeat.jsx';
import ColorPickerModal from './components/ColorPickerModal.jsx';
import SwapPlayerModal from './components/SwapPlayerModal.jsx';
import RouletteModal from './components/RouletteModal.jsx';
import FinalAttackModal from './components/FinalAttackModal.jsx';
import MercySaveModal from './components/MercySaveModal.jsx';
import RulesModal from './components/RulesModal.jsx';
import CardGalleryModal from './components/CardGalleryModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import SandboxPanel from './components/SandboxPanel.jsx';

export default function App() {
  const [profile, setProfile] = useState(() => loadProfile());
  const [config, setConfig] = useState(null);
  const [game, setGame] = useState(null);
  const [showPauseMenu, setShowPauseMenu] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSandbox, setShowSandbox] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [peekCards, setPeekCards] = useState(false);
  const [armedNoMercy, setArmedNoMercy] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [dismissedRouletteId, setDismissedRouletteId] = useState(null);
  const [dismissedAttackId, setDismissedAttackId] = useState(null);

  const shellRef = useRef(null);
  const recordedGameRef = useRef(false);
  const lastBannerIdRef = useRef(null);

  // Sync sound & haptics prefs with profile
  useEffect(() => {
    setAudioPreferences({
      sound: profile.soundEnabled,
      haptics: profile.hapticsEnabled,
    });
  }, [profile.soundEnabled, profile.hapticsEnabled]);

  const updateProfile = (patch) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      saveProfile(next);
      return next;
    });
  };

  const handleResetStats = () => {
    setProfile((prev) => resetStatsInProfile(prev));
  };

  const triggerShake = () => {
    const el = shellRef.current;
    if (!el) return;
    el.classList.remove('is-shaking');
    void el.offsetWidth;
    el.classList.add('is-shaking');
    setTimeout(() => el.classList.remove('is-shaking'), 380);
  };

  const activeRoulette =
    game?.lastRoulette && game.lastRoulette.id !== dismissedRouletteId
      ? game.lastRoulette
      : null;

  const activeFinalAttack =
    game?.lastFinalAttack && game.lastFinalAttack.id !== dismissedAttackId
      ? game.lastFinalAttack
      : null;

  const modalPause = Boolean(
    activeRoulette || activeFinalAttack || showPauseMenu
  );

  // Sound / shake feedback whenever a significant banner appears
  useEffect(() => {
    if (!game?.banner || game.banner.id === lastBannerIdRef.current) return;
    lastBannerIdRef.current = game.banner.id;

    if (game.banner.tone === 'danger') {
      sfx.heavyAttack();
      triggerShake();
    } else if (game.banner.tone === 'uno') {
      sfx.uno();
    } else if (game.banner.tone === 'win') {
      sfx.win();
    } else if (game.banner.tone === 'warning') {
      sfx.danger();
    }
  }, [game?.banner]);

  // Persist stats when a match finishes
  useEffect(() => {
    if (!game || game.phase !== 'game_over' || recordedGameRef.current) return;
    recordedGameRef.current = true;
    const won = game.winnerId === 'human';
    setProfile((prev) => {
      const next = {
        ...prev,
        stats: {
          ...prev.stats,
          gamesPlayed: prev.stats.gamesPlayed + 1,
          wins: prev.stats.wins + (won ? 1 : 0),
        },
      };
      saveProfile(next);
      return next;
    });
  }, [game]);

  const startGame = (newConfig) => {
    recordedGameRef.current = false;
    setConfig(newConfig);
    setDismissedRouletteId(null);
    setDismissedAttackId(null);
    setArmedNoMercy(false);
    setSelectedCardId(null);
    setShowPauseMenu(false);
    setGame(createInitialGameState(newConfig));
  };

  const restartGame = () => {
    if (!config) return;
    recordedGameRef.current = false;
    setDismissedRouletteId(null);
    setDismissedAttackId(null);
    setArmedNoMercy(false);
    setSelectedCardId(null);
    setShowPauseMenu(false);
    setGame(createInitialGameState(config));
  };

  // Bot automation & UNO catch window timer
  useEffect(() => {
    if (!game || game.phase === 'game_over' || modalPause) return;

    if (game.phase === 'choosing_roulette_color' && game.pendingAction) {
      const victim = game.players[game.pendingAction.victimIndex];
      if (victim?.isBot) {
        const timer = setTimeout(() => {
          setGame((prev) => {
            if (!prev || prev.phase !== 'choosing_roulette_color') return prev;
            const bot = prev.players[prev.pendingAction.victimIndex];
            return resolveColorRoulette(prev, chooseBotColor(bot.hand));
          });
        }, 900);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (game.phase === 'choosing_swap_target' && game.pendingAction) {
      const actor = game.players[game.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          setGame((prev) => {
            if (!prev || prev.phase !== 'choosing_swap_target') return prev;
            const targetId = chooseBotSwapTarget(prev, prev.pendingAction.playerId);
            return targetId ? resolveSwapTarget(prev, targetId) : prev;
          });
        }, 800);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (game.phase === 'choosing_color' && game.pendingAction) {
      const actor = game.players[game.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          setGame((prev) => {
            if (!prev || prev.phase !== 'choosing_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            return resolveWildColor(prev, chooseBotColor(bot.hand));
          });
        }, 700);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (game.phase === 'choosing_wild_discard_color' && game.pendingAction) {
      const actor = game.players[game.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          setGame((prev) => {
            if (!prev || prev.phase !== 'choosing_wild_discard_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            return resolveWildDiscardColor(prev, chooseBotColor(bot.hand));
          });
        }, 650);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (game.phase === 'choosing_wild_continue_color' && game.pendingAction) {
      const actor = game.players[game.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          setGame((prev) => {
            if (!prev || prev.phase !== 'choosing_wild_continue_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            return resolveWildContinueColor(prev, chooseBotColor(bot.hand));
          });
        }, 650);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (game.phase !== 'playing') return;

    const currentPlayer = game.players[game.currentPlayerIndex];
    if (!currentPlayer) return;

    if (game.unoVulnerablePlayerId === 'human') {
      const botCatcher = game.players.find((p) => p.isBot && !p.eliminated);
      if (botCatcher) {
        const catchTimer = setTimeout(() => {
          setGame((prev) => {
            if (!prev || prev.unoVulnerablePlayerId !== 'human') return prev;
            return catchUno(prev, botCatcher.id);
          });
        }, 3200);
        return () => clearTimeout(catchTimer);
      }
    }

    if (currentPlayer.isBot && !currentPlayer.eliminated) {
      const delay =
        game.unoVulnerablePlayerId && game.unoVulnerablePlayerId !== 'human'
          ? 2000
          : game.hasDrawnThisTurn
            ? 650
            : 950;

      const timer = setTimeout(() => {
        setGame((prev) => {
          if (!prev || prev.phase !== 'playing') return prev;
          const bot = prev.players[prev.currentPlayerIndex];
          if (!bot || !bot.isBot || bot.eliminated) return prev;

          if (shouldBotUseMercyCoin(prev, bot)) {
            sfx.coinFlip();
            return activateMercyCoin(prev, bot.id);
          }

          const move = chooseBotMove(prev, bot);
          if (!move) {
            sfx.drawCard();
            return drawAction(prev, bot.id);
          }

          let nextState = prev;
          const { card, useNoMercyCoin, discardColor, chosenColor } = move;

          let cardsDropped = 1;
          if (card.type === CARD_TYPES.DISCARD_ALL) {
            cardsDropped = bot.hand.filter((c) => c.color === card.color).length;
          } else if (card.type === CARD_TYPES.WILD_DISCARD_ALL && discardColor) {
            cardsDropped =
              1 +
              bot.hand.filter(
                (c) => c.id !== card.id && c.color === discardColor
              ).length;
          }
          const remainingAfter = bot.hand.length - cardsDropped;

          if (remainingAfter === 1 && shouldBotRememberUno()) {
            nextState = declareUno(nextState, bot.id);
          }

          sfx.playCard();
          return playCard(nextState, bot.id, card.id, {
            chosenColor,
            discardColor,
            useNoMercyCoin,
          });
        });
      }, delay);

      return () => clearTimeout(timer);
    }
  }, [game, modalPause]);

  const human = game?.players[0] || null;
  const opponents = useMemo(
    () => (game ? game.players.slice(1) : []),
    [game]
  );

  if (!game) {
    return (
      <Lobby
        profile={profile}
        onUpdateProfile={updateProfile}
        onResetStats={handleResetStats}
        onStart={startGame}
      />
    );
  }

  const topDiscard = getTopDiscard(game);
  const currentPlayer = game.players[game.currentPlayerIndex];
  const isHumanTurn =
    game.phase === 'playing' &&
    currentPlayer?.id === 'human' &&
    !human.eliminated &&
    !modalPause;

  const humanHasMercy =
    human.coin?.side === COIN_SIDES.MERCY && !human.coin?.used;
  const humanHasNoMercy =
    human.coin?.side === COIN_SIDES.NO_MERCY && !human.coin?.used;
  const effectiveArmedNoMercy = isHumanTurn && humanHasNoMercy && armedNoMercy;

  const humanPlayableIds = new Set(
    isHumanTurn
      ? getPlayableCards(human, game, {
          useNoMercyCoin: effectiveArmedNoMercy,
        }).map((c) => c.id)
      : []
  );

  const selectedCard =
    isHumanTurn && selectedCardId
      ? human.hand.find(
          (c) => c.id === selectedCardId && humanPlayableIds.has(c.id)
        ) || null
      : null;

  const humanCardCount = human.hand.length;
  const humanDangerRatio = Math.min(100, Math.round((humanCardCount / MERCY_LIMIT) * 100));
  const humanDangerLevel =
    humanCardCount >= 20 ? 'critical' : humanCardCount >= 15 ? 'warning' : 'safe';

  const humanIsUnoVulnerable = game.unoVulnerablePlayerId === 'human';
  const humanHasPreCalled = Boolean(game.preCalledUno?.human);
  const humanCanPreCallUno =
    !human.eliminated &&
    !humanHasPreCalled &&
    (humanCardCount === 2 ||
      (humanCardCount > 1 &&
        human.hand.some(
          (c) =>
            c.type === CARD_TYPES.DISCARD_ALL ||
            c.type === CARD_TYPES.WILD_DISCARD_ALL
        )));

  const unoButtonActive = humanIsUnoVulnerable || humanCanPreCallUno;

  const humanColorCounts = COLORS.reduce((acc, c) => {
    acc[c] = human.hand.filter((card) => card.color === c).length;
    return acc;
  }, {});

  const commitPlayCard = (card) => {
    if (!isHumanTurn) return;
    const useCoin = effectiveArmedNoMercy && card.drawValue > 0;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.playCard();
    setGame((prev) =>
      playCard(prev, 'human', card.id, { useNoMercyCoin: useCoin })
    );
  };

  const handleCardTap = (card) => {
    if (!isHumanTurn) return;
    if (!profile.twoTapPlay || selectedCard?.id === card.id) {
      commitPlayCard(card);
    } else {
      sfx.select();
      setSelectedCardId(card.id);
    }
  };

  const handleDrawClick = () => {
    if (!isHumanTurn) return;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.drawCard();
    setGame((prev) => drawAction(prev, 'human'));
  };

  const handlePassTurn = () => {
    if (!isHumanTurn || !game.hasDrawnThisTurn) return;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.select();
    setGame((prev) => passTurnAfterDraw(prev, 'human'));
  };

  const handleUseMercyCoin = () => {
    if (!isHumanTurn || !humanHasMercy) return;
    setSelectedCardId(null);
    sfx.coinFlip();
    setGame((prev) => activateMercyCoin(prev, 'human'));
  };

  const handleToggleNoMercy = () => {
    if (!isHumanTurn || !humanHasNoMercy) return;
    sfx.coinFlip();
    setArmedNoMercy((v) => !v);
  };

  const handleDeclareUno = () => {
    if (!unoButtonActive) return;
    sfx.uno();
    setGame((prev) => declareUno(prev, 'human'));
  };

  const handleCatchUno = () => {
    sfx.danger();
    setGame((prev) => catchUno(prev, 'human'));
  };

  const handleInjectCard = (targetId, cardSpec) => {
    setGame((prev) => injectSandboxCard(prev, targetId, cardSpec));
  };

  const handleSetCoin = (targetId, side) => {
    setArmedNoMercy(false);
    setGame((prev) => setSandboxCoin(prev, targetId, side));
  };

  const winner = game.winnerId
    ? game.players.find((p) => p.id === game.winnerId)
    : null;

  const colorOrder = { red: 0, yellow: 1, green: 2, blue: 3, wild: 4 };
  const sortedHumanHand = [...human.hand].sort((a, b) => {
    if (colorOrder[a.color] !== colorOrder[b.color]) {
      return colorOrder[a.color] - colorOrder[b.color];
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
          <span className="hud-turn-pill">
            T#{game.turnCount} · {game.direction === 1 ? '↻ Horario' : '↺ Antihorario'}
          </span>
          {game.removedCards.length > 0 && (
            <span className="hud-removed-pill" title="Cartas apartadas de eliminados">
              ☠️ {game.removedCards.length}
            </span>
          )}
        </div>

        <div className="hud-right-group">
          <button
            type="button"
            className="hud-circle-btn"
            onClick={() => {
              updateProfile({ soundEnabled: !profile.soundEnabled });
            }}
            aria-label="Sonido"
          >
            {profile.soundEnabled ? '🔊' : '🔇'}
          </button>
        </div>
      </header>

      <div className="apk-table-body">
        <main className="apk-table-main">
          {/* Compact Opponents Strip */}
          <section className={`opponents-strip count-${opponents.length}`}>
            {opponents.map((bot) => (
              <OpponentSeat
                key={bot.id}
                player={bot}
                isCurrentTurn={
                  game.phase !== 'game_over' && currentPlayer?.id === bot.id
                }
                isUnoVulnerable={game.unoVulnerablePlayerId === bot.id}
                hasPreCalledUno={Boolean(game.preCalledUno?.[bot.id])}
                peekCards={peekCards}
                onCatchUno={handleCatchUno}
              />
            ))}
          </section>

          {/* Center Table Arena */}
          <section className="apk-center-arena">
            {game.banner && (
              <div key={game.banner.id} className={`event-banner compact tone-${game.banner.tone}`}>
                <strong>{game.banner.title}</strong>
                {game.banner.subtitle && <span>{game.banner.subtitle}</span>}
              </div>
            )}

            <div className="apk-arena-core">
              {/* Draw Pile */}
              <div className="pile-block">
                <div className="draw-pile-wrap">
                  <UnoCard
                    faceDown
                    size="md"
                    onClick={isHumanTurn ? handleDrawClick : undefined}
                    className={
                      isHumanTurn && (game.pendingDraw > 0 || humanPlayableIds.size === 0)
                        ? 'draw-pulse'
                        : ''
                    }
                  />
                  <span className="pile-count-tag">{game.drawPile.length}</span>
                  {game.pendingDraw > 0 && (
                    <div className="stack-badge">
                      <span>+{game.pendingDraw}</span>
                      <small>≥+{game.lastDrawValue}</small>
                    </div>
                  )}
                </div>
                {isHumanTurn && (
                  <button
                    type="button"
                    className={
                      game.pendingDraw > 0 ? 'btn-danger-sm' : 'btn-secondary-sm'
                    }
                    onClick={handleDrawClick}
                  >
                    {game.pendingDraw > 0
                      ? `Robar +${game.pendingDraw}`
                      : game.hasDrawnThisTurn
                        ? 'Pasar'
                        : 'Robar'}
                  </button>
                )}
              </div>

              {/* Active Color Orb */}
              <div className="apk-orb-wrap">
                <div className={`active-color-orb compact orb-${game.activeColor}`}>
                  <span className="orb-title">Color</span>
                  <strong>{COLOR_LABELS[game.activeColor]}</strong>
                </div>
                <span className="apk-turn-status">
                  {game.phase === 'game_over'
                    ? 'Fin'
                    : isHumanTurn
                      ? effectiveArmedNoMercy
                        ? '🔥 ×2 Listo'
                        : '¡Tu turno!'
                      : currentPlayer?.name}
                </span>
              </div>

              {/* Discard Pile */}
              <div className="pile-block">
                <div className="discard-pile-wrap">
                  {topDiscard && <UnoCard card={topDiscard} size="md" />}
                </div>
                <span className="pile-caption">Descarte</span>
              </div>
            </div>
          </section>

          {/* Bottom Player Dock (Thumb Controls + Swipeable Hand) */}
          <section
            className={`apk-player-dock ${isHumanTurn ? 'is-your-turn' : ''} ${
              human.eliminated ? 'is-eliminated' : ''
            }`}
          >
            {/* Thumb Action Bar */}
            <div className="thumb-action-bar">
              {/* Left Thumb: Physical Circular Coin */}
              {!human.eliminated && human.coin ? (
                human.coin.side === COIN_SIDES.MERCY ? (
                  <button
                    type="button"
                    className={`thumb-coin-btn mercy ${human.coin.used ? 'used' : ''}`}
                    disabled={!isHumanTurn || human.coin.used}
                    onClick={handleUseMercyCoin}
                    title="Usar Ficha Mercy (pon mano bajo mazo y roba 7)"
                  >
                    <span className="thumb-coin-icon">🛡️</span>
                    <span className="thumb-coin-label">
                      {human.coin.used ? 'USADA' : 'MERCY'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`thumb-coin-btn no-mercy ${human.coin.used ? 'used' : ''} ${
                      effectiveArmedNoMercy ? 'armed' : ''
                    }`}
                    disabled={!isHumanTurn || human.coin.used}
                    onClick={handleToggleNoMercy}
                    title="Activar Ficha No Mercy (×2 a tu carta de robo)"
                  >
                    <span className="thumb-coin-icon">🔥</span>
                    <span className="thumb-coin-label">
                      {human.coin.used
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
                ) : isHumanTurn && game.hasDrawnThisTurn ? (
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
                      {human.name} · {humanCardCount}/{MERCY_LIMIT}
                    </span>
                    {!human.eliminated && (
                      <div className="mercy-meter-track dock-track">
                        <div
                          className={`mercy-meter-fill ${humanDangerLevel}`}
                          style={{ width: `${humanDangerRatio}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Thumb: Giant Circular UNO Button */}
              <button
                type="button"
                className={[
                  'thumb-uno-btn',
                  humanIsUnoVulnerable ? 'is-urgent' : '',
                  humanCanPreCallUno ? 'is-ready' : '',
                  humanHasPreCalled || (humanCardCount === 1 && !humanIsUnoVulnerable)
                    ? 'is-safe'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={!unoButtonActive}
                onClick={handleDeclareUno}
                title="Anunciar UNO"
              >
                <span>
                  {humanHasPreCalled
                    ? '✓ UNO'
                    : humanIsUnoVulnerable
                      ? '¡UNO!'
                      : 'UNO'}
                </span>
              </button>
            </div>

            {/* Swipeable Single-Row Hand */}
            {human.eliminated ? (
              <div className="eliminated-notice">
                ☠️ Superaste las {MERCY_LIMIT} cartas y quedaste eliminado.
              </div>
            ) : (
              <div className="apk-hand-carousel">
                <div className="apk-hand-track">
                  {sortedHumanHand.map((card) => {
                    const playable =
                      isHumanTurn &&
                      canPlayCard(card, game, {
                        useNoMercyCoin: effectiveArmedNoMercy,
                      });
                    const isSelected = selectedCard?.id === card.id;
                    const boostLabel =
                      effectiveArmedNoMercy && card.drawValue > 0 && playable
                        ? `×2→+${card.drawValue * 2}`
                        : null;

                    return (
                      <div
                        key={card.id}
                        className={`apk-hand-slot ${isSelected ? 'is-selected' : ''}`}
                      >
                        <UnoCard
                          card={card}
                          size="md"
                          playable={playable}
                          selected={isSelected}
                          disabled={!playable}
                          boostLabel={boostLabel}
                          onClick={handleCardTap}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </main>

        {/* Optional Side Drawers (opened from Pause Menu) */}
        {showSandbox && (
          <SandboxPanel
            activeColor={game.activeColor}
            players={game.players}
            peekCards={peekCards}
            onTogglePeek={setPeekCards}
            onInjectCard={handleInjectCard}
            onSetCoin={handleSetCoin}
            onClose={() => setShowSandbox(false)}
          />
        )}

        {showLog && (
          <aside className="log-panel">
            <div className="sandbox-head">
              <h3>📜 Registro</h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowLog(false)}
                aria-label="Cerrar registro"
              >
                ✕
              </button>
            </div>
            <ul className="log-list">
              {game.logs.map((entry) => (
                <li key={entry.id} className={`log-item tone-${entry.tone}`}>
                  <span className="log-turn">T{entry.turn}</span>
                  <span>{entry.text}</span>
                </li>
              ))}
            </ul>
          </aside>
        )}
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
              <h2>⏸️ Pausa</h2>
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
                  setShowGallery(true);
                }}
              >
                🃏 Catálogo de cartas
              </button>
              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowRules(true);
                }}
              >
                ❓ Reglas del juego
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
              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowSandbox((v) => !v);
                }}
              >
                🧪 {showSandbox ? 'Ocultar' : 'Abrir'} Modo Pruebas
              </button>
              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowLog((v) => !v);
                }}
              >
                📜 {showLog ? 'Ocultar' : 'Ver'} Registro
              </button>
              <button
                type="button"
                className="pause-action-btn"
                onClick={restartGame}
              >
                ↻ Reiniciar mesa
              </button>
              <button
                type="button"
                className="pause-action-btn danger"
                onClick={() => {
                  setShowPauseMenu(false);
                  setGame(null);
                }}
              >
                🏠 Salir al menú principal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {game.phase === 'choosing_color' &&
        game.pendingAction?.playerId === 'human' && (
          <ColorPickerModal
            title="Elige el nuevo color activo"
            subtitle={
              game.pendingAction.doubledByNoMercy
                ? '🔥 Ficha No Mercy activada: el robo de esta carta se duplicará.'
                : 'Tu carta comodín cambiará el color en juego.'
            }
            onSelectColor={(color) => {
              sfx.select();
              setGame((prev) => resolveWildColor(prev, color));
            }}
          />
        )}

      {game.phase === 'choosing_wild_discard_color' &&
        game.pendingAction?.playerId === 'human' && (
          <ColorPickerModal
            title="🌈 Wild Discard All — Paso 1/2"
            subtitle="Elige qué color de tu mano quieres descartar por completo:"
            colorCounts={humanColorCounts}
            onSelectColor={(color) => {
              sfx.select();
              setGame((prev) => resolveWildDiscardColor(prev, color));
            }}
          />
        )}

      {game.phase === 'choosing_wild_continue_color' &&
        game.pendingAction?.playerId === 'human' && (
          <ColorPickerModal
            title="🌈 Wild Discard All — Paso 2/2"
            subtitle={`Descartaste ${game.pendingAction.discardedCount} carta(s) ${COLOR_LABELS[game.pendingAction.discardedColor]}. Ahora elige el color que continuará:`}
            onSelectColor={(color) => {
              sfx.select();
              setGame((prev) => resolveWildContinueColor(prev, color));
            }}
          />
        )}

      {game.phase === 'choosing_roulette_color' &&
        game.pendingAction?.victimId === 'human' && (
          <ColorPickerModal
            title="🎡 ¡Color Roulette!"
            subtitle="Elige un color: revelarás y robarás cartas hasta que salga ese color (los comodines no cuentan) y perderás tu turno."
            onSelectColor={(color) => {
              sfx.heavyAttack();
              setGame((prev) => resolveColorRoulette(prev, color));
            }}
          />
        )}

      {game.phase === 'choosing_swap_target' &&
        game.pendingAction?.playerId === 'human' && (
          <SwapPlayerModal
            opponents={opponents.filter((o) => !o.eliminated)}
            onSelectTarget={(targetId) => {
              sfx.select();
              setGame((prev) => resolveSwapTarget(prev, targetId));
            }}
          />
        )}

      {game.phase === 'mercy_save' &&
        !modalPause &&
        game.pendingAction?.playerId === 'human' && (
          <MercySaveModal
            cardCount={game.pendingAction.cardCount}
            onDecision={(useMercy) => {
              if (useMercy) sfx.coinFlip();
              else sfx.danger();
              setGame((prev) => resolveMercySave(prev, useMercy));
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

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {showGallery && (
        <CardGalleryModal
          includeExpansion={game.includeExpansion}
          onClose={() => setShowGallery(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          profile={profile}
          onUpdateProfile={updateProfile}
          onResetStats={handleResetStats}
          onClose={() => setShowSettings(false)}
        />
      )}

      {game.phase === 'game_over' && !modalPause && winner && (
        <div className="modal-backdrop">
          <div className="modal-panel winner-modal">
            <div className="winner-trophy">
              {winner.id === 'human' ? '🏆' : '🤖'}
            </div>
            <h2>
              {winner.id === 'human'
                ? '¡VICTORIA SIN PIEDAD!'
                : `${winner.name} ganó la partida`}
            </h2>
            <p className="modal-subtitle">
              {game.winReason === 'empty_hand'
                ? `${winner.name} se quedó sin cartas en el turno #${game.turnCount}.`
                : `${winner.name} fue el último jugador en pie tras la regla de 25 cartas.`}
            </p>
            <div className="winner-actions">
              <button type="button" className="btn-primary" onClick={restartGame}>
                ↻ Jugar revancha
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setGame(null)}
              >
                🏠 Menú principal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
