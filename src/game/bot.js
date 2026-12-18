import {
  CARD_TYPES,
  COIN_SIDES,
  COLORS,
  isActionOrWildCard,
} from './constants.js';
import {
  getActivePlayers,
  getNextActivePlayerIndex,
  getPlayableCards,
} from './engine.js';

export function chooseBotColor(hand, rng = Math.random) {
  const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const card of hand) {
    if (counts[card.color] !== undefined) {
      counts[card.color]++;
    }
  }

  let bestCount = -1;
  let bestColors = [];
  for (const color of COLORS) {
    if (counts[color] > bestCount) {
      bestCount = counts[color];
      bestColors = [color];
    } else if (counts[color] === bestCount) {
      bestColors.push(color);
    }
  }

  return bestColors[Math.floor(rng() * bestColors.length)] || 'red';
}

export function chooseBotSwapTarget(state, botId) {
  const opponents = getActivePlayers(state).filter((p) => p.id !== botId);
  if (opponents.length === 0) return null;

  opponents.sort((a, b) => a.hand.length - b.hand.length);
  return opponents[0].id;
}

/**
 * Decides whether the bot should proactively use its Mercy Coin on its turn.
 * (Emergency saves at 25+ cards are handled automatically by the engine.)
 */
export function shouldBotUseMercyCoin(state, bot) {
  if (!bot || bot.eliminated) return false;
  if (bot.coin?.side !== COIN_SIDES.MERCY || bot.coin?.used) return false;
  if (state.pendingDraw > 0) return false;

  // Use Mercy proactively if hand is dangerously bloated (>= 17 cards)
  return bot.hand.length >= 17;
}

/**
 * Returns the best card + coin + color decision for a bot, or null if it must draw.
 */
export function chooseBotMove(state, bot, rng = Math.random) {
  const hasNoMercy =
    bot.coin?.side === COIN_SIDES.NO_MERCY && !bot.coin?.used;

  const normalPlayable = getPlayableCards(bot, state, { useNoMercyCoin: false });
  const boostedPlayable = hasNoMercy
    ? getPlayableCards(bot, state, { useNoMercyCoin: true })
    : [];

  const botIndex = state.players.findIndex((p) => p.id === bot.id);
  const nextIdx = getNextActivePlayerIndex(state, botIndex, 1);
  const nextPlayer = state.players[nextIdx];
  const opponents = getActivePlayers(state).filter((p) => p.id !== bot.id);
  const minOpponentCards = opponents.reduce(
    (min, p) => Math.min(min, p.hand.length),
    Infinity
  );

  // Under draw stack pressure
  if (state.pendingDraw > 0) {
    if (normalPlayable.length > 0) {
      const sorted = [...normalPlayable].sort((a, b) => a.drawValue - b.drawValue);
      const nextDangerous =
        nextPlayer && (nextPlayer.hand.length <= 4 || nextPlayer.hand.length >= 15);
      const chosen = nextDangerous ? sorted[sorted.length - 1] : sorted[0];
      const useNoMercyCoin =
        hasNoMercy &&
        chosen.drawValue >= 4 &&
        (nextDangerous || state.pendingDraw >= 6);
      return buildMoveMeta(chosen, bot, { useNoMercyCoin }, rng);
    }

    // Couldn't defend normally — can No Mercy coin double a draw card to survive?
    if (boostedPlayable.length > 0) {
      const sorted = [...boostedPlayable].sort((a, b) => a.drawValue - b.drawValue);
      return buildMoveMeta(sorted[0], bot, { useNoMercyCoin: true }, rng);
    }

    return null;
  }

  if (normalPlayable.length === 0) return null;

  let bestScore = -Infinity;
  let bestCard = normalPlayable[0];

  for (const card of normalPlayable) {
    let score = 10 + rng() * 2;

    if (bot.hand.length === 1) {
      score += 500;
    }

    // 10 – Play Again & Skip Everyone grant immediate extra turn
    if (
      card.type === CARD_TYPES.SKIP_EVERYONE ||
      card.type === CARD_TYPES.PLAY_AGAIN_10
    ) {
      score += 34;
    }

    // Colored Discard All
    if (card.type === CARD_TYPES.DISCARD_ALL) {
      const sameColorCount = bot.hand.filter(
        (c) => c.id !== card.id && c.color === card.color
      ).length;
      score += 24 + sameColorCount * 18;
      if (sameColorCount + 1 === bot.hand.length) score += 500;
    }

    // Wild Discard All
    if (card.type === CARD_TYPES.WILD_DISCARD_ALL) {
      const rest = bot.hand.filter((c) => c.id !== card.id);
      const bestDiscardColor = chooseBotColor(rest, rng);
      const dropCount = rest.filter((c) => c.color === bestDiscardColor).length;
      score += 22 + dropCount * 17;
      if (dropCount === rest.length) score += 500;
    }

    const nextIsDangerous =
      nextPlayer && (nextPlayer.hand.length <= 3 || nextPlayer.hand.length >= 17);

    if (card.drawValue > 0) {
      score += nextIsDangerous ? 36 + card.drawValue * 3 : 8 + card.drawValue;
    }

    if (card.type === CARD_TYPES.WILD_COLOR_ROULETTE) {
      score += nextIsDangerous ? 40 : 12;
    }

    // Wild Final Attack: scales with number of action/wild cards remaining in hand
    if (card.type === CARD_TYPES.WILD_FINAL_ATTACK) {
      const actionCount = bot.hand.filter(
        (c) => c.id !== card.id && isActionOrWildCard(c)
      ).length;
      if (actionCount >= 7) {
        score += 120; // Massive +25 / +5 finisher!
      } else {
        score += actionCount * 11 - 6;
      }
    }

    // Wild Sudden Death: great comeback tool when behind, bad when close to winning
    if (card.type === CARD_TYPES.WILD_SUDDEN_DEATH) {
      if (bot.hand.length >= 14 && minOpponentCards <= 6) {
        score += 65;
      } else if (bot.hand.length <= 5) {
        score -= 45;
      } else {
        score -= 10;
      }
    }

    if (card.type === CARD_TYPES.SKIP || card.type === CARD_TYPES.REVERSE) {
      score += nextIsDangerous ? 28 : 16;
    }

    if (card.type === CARD_TYPES.NUMBER && card.value === 7) {
      if (bot.hand.length - 1 > minOpponentCards) {
        score += 40 + (bot.hand.length - minOpponentCards) * 6;
      } else {
        score -= 35;
      }
    }

    if (card.type === CARD_TYPES.NUMBER && card.value === 0) {
      const total = state.players.length;
      let prevIdx = botIndex;
      let guard = 0;
      while (guard < total) {
        prevIdx = (prevIdx - state.direction + total) % total;
        if (!state.players[prevIdx].eliminated) break;
        guard++;
      }
      const giver = state.players[prevIdx];
      if (giver && giver.hand.length < bot.hand.length - 1) {
        score += 35;
      } else {
        score -= 20;
      }
    }

    if (card.color === 'wild' && !nextIsDangerous) {
      score -= 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCard = card;
    }
  }

  // Decide whether to combine No Mercy Coin with a strong offensive draw card
  const shouldBoostOffense =
    hasNoMercy &&
    bestCard.drawValue >= 6 &&
    nextPlayer &&
    (nextPlayer.hand.length <= 4 || nextPlayer.hand.length + bestCard.drawValue * 2 >= 25);

  return buildMoveMeta(bestCard, bot, { useNoMercyCoin: Boolean(shouldBoostOffense) }, rng);
}

function buildMoveMeta(card, bot, { useNoMercyCoin = false } = {}, rng = Math.random) {
  const restHand = bot.hand.filter((c) => c.id !== card.id);

  if (card.type === CARD_TYPES.WILD_DISCARD_ALL) {
    const discardColor = chooseBotColor(restHand, rng);
    const afterDiscard = restHand.filter((c) => c.color !== discardColor);
    const chosenColor = chooseBotColor(afterDiscard, rng);
    return { card, useNoMercyCoin: false, discardColor, chosenColor };
  }

  const needsColor =
    card.type === CARD_TYPES.WILD_REVERSE_DRAW4 ||
    card.type === CARD_TYPES.WILD_DRAW6 ||
    card.type === CARD_TYPES.WILD_REVERSE_DRAW8 ||
    card.type === CARD_TYPES.WILD_DRAW10 ||
    card.type === CARD_TYPES.WILD_FINAL_ATTACK ||
    card.type === CARD_TYPES.WILD_SUDDEN_DEATH;

  return {
    card,
    useNoMercyCoin,
    discardColor: null,
    chosenColor: needsColor ? chooseBotColor(restHand, rng) : null,
  };
}

// Keep legacy export name in case anything imports it directly
export function chooseBotCard(state, bot, rng = Math.random) {
  return chooseBotMove(state, bot, rng)?.card || null;
}

export function shouldBotRememberUno(rng = Math.random) {
  return rng() < 0.65;
}
