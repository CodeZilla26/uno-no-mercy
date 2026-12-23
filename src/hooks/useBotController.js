import { useEffect } from 'react';
import {
  activateMercyCoin,
  catchUno,
  declareUno,
  drawAction,
  playCard,
  resolveColorRoulette,
  resolveSwapTarget,
  resolveWildColor,
  resolveWildContinueColor,
  resolveWildDiscardColor,
} from '../game/engine.js';
import {
  chooseBotColor,
  chooseBotMove,
  chooseBotSwapTarget,
  shouldBotRememberUno,
  shouldBotUseMercyCoin,
} from '../game/bot.js';
import { sfx } from '../utils/sound.js';

/**
 * Custom hook that automates AI bot turns, bot modal decisions,
 * and bot UNO catches (runs offline OR on the Host's device in online rooms with bots).
 */
export function useBotController({
  activeGame,
  canRunBots,
  modalPause,
  dispatchGameAction,
}) {
  useEffect(() => {
    if (!activeGame || !canRunBots || activeGame.phase === 'game_over' || modalPause) {
      return undefined;
    }

    if (activeGame.phase === 'choosing_roulette_color' && activeGame.pendingAction) {
      const victim = activeGame.players[activeGame.pendingAction.victimIndex];
      if (victim?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_roulette_color') return prev;
            const bot = prev.players[prev.pendingAction.victimIndex];
            if (!bot?.isBot) return prev;
            return resolveColorRoulette(prev, chooseBotColor(bot.hand));
          });
        }, 900);
        return () => clearTimeout(timer);
      }
      return undefined;
    }

    if (activeGame.phase === 'choosing_swap_target' && activeGame.pendingAction) {
      const actor = activeGame.players[activeGame.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_swap_target') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            if (!bot?.isBot) return prev;
            const targetId = chooseBotSwapTarget(prev, prev.pendingAction.playerId);
            return targetId ? resolveSwapTarget(prev, targetId) : prev;
          });
        }, 800);
        return () => clearTimeout(timer);
      }
      return undefined;
    }

    if (activeGame.phase === 'choosing_color' && activeGame.pendingAction) {
      const actor = activeGame.players[activeGame.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            if (!bot?.isBot) return prev;
            return resolveWildColor(prev, chooseBotColor(bot.hand));
          });
        }, 700);
        return () => clearTimeout(timer);
      }
      return undefined;
    }

    if (activeGame.phase === 'choosing_wild_discard_color' && activeGame.pendingAction) {
      const actor = activeGame.players[activeGame.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_wild_discard_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            if (!bot?.isBot) return prev;
            return resolveWildDiscardColor(prev, chooseBotColor(bot.hand));
          });
        }, 650);
        return () => clearTimeout(timer);
      }
      return undefined;
    }

    if (activeGame.phase === 'choosing_wild_continue_color' && activeGame.pendingAction) {
      const actor = activeGame.players[activeGame.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_wild_continue_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            if (!bot?.isBot) return prev;
            return resolveWildContinueColor(prev, chooseBotColor(bot.hand));
          });
        }, 650);
        return () => clearTimeout(timer);
      }
      return undefined;
    }

    if (activeGame.phase !== 'playing') return undefined;

    const currentPlayer = activeGame.players[activeGame.currentPlayerIndex];
    if (!currentPlayer) return undefined;

    // Bot catches a vulnerable human who forgot to shout UNO after a 3.2s grace window
    if (activeGame.unoVulnerablePlayerId) {
      const vulnPlayer = activeGame.players.find(
        (p) => p.id === activeGame.unoVulnerablePlayerId && !p.eliminated
      );
      const botCatcher = activeGame.players.find((p) => p.isBot && !p.eliminated);
      if (vulnPlayer && !vulnPlayer.isBot && botCatcher) {
        const catchTimer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.unoVulnerablePlayerId !== vulnPlayer.id) return prev;
            return catchUno(prev, botCatcher.id);
          });
        }, 3200);
        return () => clearTimeout(catchTimer);
      }
    }

    if (currentPlayer.isBot && !currentPlayer.eliminated) {
      const delay =
        activeGame.unoVulnerablePlayerId &&
        activeGame.unoVulnerablePlayerId !== currentPlayer.id
          ? 2000
          : activeGame.hasDrawnThisTurn
            ? 650
            : 950;

      const timer = setTimeout(() => {
        dispatchGameAction((prev) => {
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

          const { card, useNoMercyCoin, discardColor, chosenColor } = move;
          sfx.playCard();
          let afterPlay = playCard(prev, bot.id, card.id, {
            chosenColor,
            discardColor,
            useNoMercyCoin,
          });

          if (
            afterPlay.unoVulnerablePlayerId === bot.id &&
            shouldBotRememberUno()
          ) {
            afterPlay = declareUno(afterPlay, bot.id);
          }

          return afterPlay;
        });
      }, delay);

      return () => clearTimeout(timer);
    }

    return undefined;
  }, [activeGame, canRunBots, modalPause, dispatchGameAction]);
}
