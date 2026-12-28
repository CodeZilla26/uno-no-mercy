import { describe, expect, it } from 'vitest';
import {
  CARD_REFERENCE,
  CARD_TYPES,
  COIN_SIDES,
  MERCY_LIMIT,
  SUDDEN_DEATH_TARGET,
} from './constants.js';
import { createCard, createNoMercyDeck } from './deck.js';
import {
  activateMercyCoin,
  canPlayCard,
  catchUno,
  createInitialGameState,
  declareUno,
  drawAction,
  playCard,
  resolveColorRoulette,
  resolveMercySave,
  resolveSwapTarget,
  resolveWildContinueColor,
  resolveWildDiscardColor,
} from './engine.js';
import {
  applyPlayerAbandonment,
  hydrateGameState,
  serializeGameState,
} from '../firebase/onlineGame.js';
import { MAX_ROOM_PLAYERS } from '../firebase/rooms.js';

function makeControlledState({
  botCount = 1,
  topCard = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 5 }),
  hands = [],
  drawPile = [],
  humanCoinSide = COIN_SIDES.NO_MERCY,
  botCoinSides = null,
} = {}) {
  const base = createInitialGameState({
    botCount,
    includeExpansion: true,
    humanCoinSide,
    botCoinSides:
      botCoinSides || Array.from({ length: botCount }, () => COIN_SIDES.NO_MERCY),
  });
  base.discardPile = [topCard];
  base.activeColor = topCard.color === 'wild' ? 'red' : topCard.color;
  base.currentPlayerIndex = 0;
  base.pendingDraw = 0;
  base.lastDrawValue = 0;
  base.unoVulnerablePlayerId = null;

  hands.forEach((h, i) => {
    if (base.players[i]) base.players[i].hand = h;
  });

  if (drawPile.length > 0) {
    base.drawPile = drawPile;
  }
  return base;
}

describe('UNO No Mercy Game Engine (Base + Expansion + Coins)', () => {
  it('builds a deck containing all base and expansion UNO No Mercy card types', () => {
    const deck = createNoMercyDeck({ includeExpansion: true });
    const types = new Set(deck.map((c) => c.type));
    expect(types.has(CARD_TYPES.NUMBER)).toBe(true);
    expect(types.has(CARD_TYPES.DRAW2)).toBe(true);
    expect(types.has(CARD_TYPES.DRAW4)).toBe(true);
    expect(types.has(CARD_TYPES.SKIP)).toBe(true);
    expect(types.has(CARD_TYPES.REVERSE)).toBe(true);
    expect(types.has(CARD_TYPES.DISCARD_ALL)).toBe(true);
    expect(types.has(CARD_TYPES.SKIP_EVERYONE)).toBe(true);
    expect(types.has(CARD_TYPES.WILD_REVERSE_DRAW4)).toBe(true);
    expect(types.has(CARD_TYPES.WILD_DRAW6)).toBe(true);
    expect(types.has(CARD_TYPES.WILD_DRAW10)).toBe(true);
    expect(types.has(CARD_TYPES.WILD_COLOR_ROULETTE)).toBe(true);
    // Expansion
    expect(types.has(CARD_TYPES.PLAY_AGAIN_10)).toBe(true);
    expect(types.has(CARD_TYPES.WILD_DISCARD_ALL)).toBe(true);
    expect(types.has(CARD_TYPES.WILD_REVERSE_DRAW8)).toBe(true);
    expect(types.has(CARD_TYPES.WILD_FINAL_ATTACK)).toBe(true);
    expect(types.has(CARD_TYPES.WILD_SUDDEN_DEATH)).toBe(true);

    // Ensure menu CARD_REFERENCE counts match actual generated decks
    const refTotalWithExp = CARD_REFERENCE.reduce((sum, item) => sum + item.count, 0);
    const refTotalBase = CARD_REFERENCE.filter((i) => !i.expansion).reduce(
      (sum, item) => sum + item.count,
      0
    );
    const draw2Cards = deck.filter((c) => c.type === CARD_TYPES.DRAW2);
    const wildDiscardAllCards = deck.filter((c) => c.type === CARD_TYPES.WILD_DISCARD_ALL);
    expect(draw2Cards.length).toBe(12); // 3 per color
    expect(wildDiscardAllCards.length).toBe(8);
    expect(deck.length).toBe(192);
    expect(deck.length).toBe(refTotalWithExp);
    expect(createNoMercyDeck({ includeExpansion: false }).length).toBe(168);
    expect(createNoMercyDeck({ includeExpansion: false }).length).toBe(refTotalBase);
  });

  it('Card 0 passes all active players hands to the next player in direction', () => {
    const zeroRed = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 0 });
    const h0Keep = createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: 1 });
    const h1Card = createCard({ color: 'green', type: CARD_TYPES.NUMBER, value: 2 });
    const h2Card = createCard({ color: 'yellow', type: CARD_TYPES.NUMBER, value: 3 });

    const state = makeControlledState({
      botCount: 2,
      hands: [[zeroRed, h0Keep], [h1Card], [h2Card]],
    });

    const next = playCard(state, 'human', zeroRed.id);
    expect(next.players[0].hand.map((c) => c.id)).toEqual([h2Card.id]);
    expect(next.players[1].hand.map((c) => c.id)).toEqual([h0Keep.id]);
    expect(next.players[2].hand.map((c) => c.id)).toEqual([h1Card.id]);
  });

  it('Card 7 swaps hands immediately in 1v1 and prompts target selection in 3+ players', () => {
    const sevenRed = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 7 });
    const p0Extra = createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: 8 });
    const p1Card = createCard({ color: 'green', type: CARD_TYPES.NUMBER, value: 9 });

    const state1v1 = makeControlledState({
      botCount: 1,
      hands: [[sevenRed, p0Extra], [p1Card]],
    });
    const after1v1 = playCard(state1v1, 'human', sevenRed.id);
    expect(after1v1.phase).toBe('playing');
    expect(after1v1.players[0].hand.map((c) => c.id)).toEqual([p1Card.id]);
    expect(after1v1.players[1].hand.map((c) => c.id)).toEqual([p0Extra.id]);

    const sevenRed2 = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 7 });
    const p2Card = createCard({ color: 'yellow', type: CARD_TYPES.NUMBER, value: 4 });
    const state3p = makeControlledState({
      botCount: 2,
      hands: [[sevenRed2, p0Extra], [p1Card], [p2Card]],
    });
    const pending = playCard(state3p, 'human', sevenRed2.id);
    expect(pending.phase).toBe('choosing_swap_target');

    const resolved = resolveSwapTarget(pending, 'bot-2');
    expect(resolved.phase).toBe('playing');
    expect(resolved.players[0].hand.map((c) => c.id)).toEqual([p2Card.id]);
    expect(resolved.players[2].hand.map((c) => c.id)).toEqual([p0Extra.id]);
  });

  it('10 – Play Again lets the current player play again immediately', () => {
    const tenRed = createCard({ color: 'red', type: CARD_TYPES.PLAY_AGAIN_10 });
    const extra = createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: 3 });
    const state = makeControlledState({
      botCount: 2,
      hands: [[tenRed, extra], [extra], [extra]],
    });

    const next = playCard(state, 'human', tenRed.id);
    expect(next.currentPlayerIndex).toBe(0);
    expect(next.activeColor).toBe('red');
  });

  it('Wild Discard All discards all cards of one chosen color and continues with another chosen color', () => {
    const wildDiscard = createCard({ color: 'wild', type: CARD_TYPES.WILD_DISCARD_ALL });
    const blue1 = createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: 1 });
    const blue8 = createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: 8 });
    const green3 = createCard({ color: 'green', type: CARD_TYPES.NUMBER, value: 3 });
    const botCard = createCard({ color: 'yellow', type: CARD_TYPES.NUMBER, value: 4 });

    let state = makeControlledState({
      botCount: 1,
      hands: [[wildDiscard, blue1, blue8, green3], [botCard]],
    });

    state = playCard(state, 'human', wildDiscard.id);
    expect(state.phase).toBe('choosing_wild_discard_color');

    state = resolveWildDiscardColor(state, 'blue');
    expect(state.phase).toBe('choosing_wild_continue_color');
    expect(state.players[0].hand.map((c) => c.id)).toEqual([green3.id]);

    state = resolveWildContinueColor(state, 'green');
    expect(state.phase).toBe('playing');
    expect(state.activeColor).toBe('green');
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('Wild Reverse Draw 8 reverses direction, stacks +8, and integrates with stacking rules', () => {
    const rev8 = createCard({ color: 'wild', type: CARD_TYPES.WILD_REVERSE_DRAW8 });
    const wild6 = createCard({ color: 'wild', type: CARD_TYPES.WILD_DRAW6 });
    const wild10 = createCard({ color: 'wild', type: CARD_TYPES.WILD_DRAW10 });
    const filler = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 2 });

    let state = makeControlledState({
      botCount: 2,
      hands: [
        [rev8, filler],
        [filler],
        [wild6, wild10, filler],
      ],
    });

    // Human plays Wild Reverse Draw 8 -> direction flips to -1 -> next player is bot-2 (index 2)!
    state = playCard(state, 'human', rev8.id, { chosenColor: 'yellow' });
    expect(state.direction).toBe(-1);
    expect(state.activeColor).toBe('yellow');
    expect(state.pendingDraw).toBe(8);
    expect(state.lastDrawValue).toBe(8);
    expect(state.currentPlayerIndex).toBe(2);

    // Bot-2 cannot stack Wild +6 (6 < 8), CAN stack Wild +10 (10 >= 8)
    expect(canPlayCard(wild6, state)).toBe(false);
    expect(canPlayCard(wild10, state)).toBe(true);

    state = playCard(state, 'bot-2', wild10.id, { chosenColor: 'blue' });
    expect(state.pendingDraw).toBe(18);
    expect(state.lastDrawValue).toBe(10);
  });

  it('Wild Final Attack counts action/wild cards (<7 normal draw, >=7 triggers 25 for next & 5 for others)', () => {
    // Subcase A: < 7 actions (2 actions + 1 number) -> next player draws 2
    const fa1 = createCard({ color: 'wild', type: CARD_TYPES.WILD_FINAL_ATTACK });
    const skipR = createCard({ color: 'red', type: CARD_TYPES.SKIP });
    const tenB = createCard({ color: 'blue', type: CARD_TYPES.PLAY_AGAIN_10 });
    const num4 = createCard({ color: 'green', type: CARD_TYPES.NUMBER, value: 4 });
    const filler = createCard({ color: 'yellow', type: CARD_TYPES.NUMBER, value: 2 });

    let s1 = makeControlledState({
      botCount: 2,
      hands: [[fa1, skipR, tenB, num4], [filler], [filler]],
    });
    s1 = playCard(s1, 'human', fa1.id, { chosenColor: 'blue' });
    expect(s1.lastFinalAttack.actionCount).toBe(2);
    expect(s1.lastFinalAttack.megaTrigger).toBe(false);
    expect(s1.players[1].hand.length).toBe(3); // 1 + 2
    expect(s1.players[2].hand.length).toBe(1); // untouched

    // Subcase B: >= 7 actions -> next draws 25 (eliminated!), other player draws 5!
    const fa2 = createCard({ color: 'wild', type: CARD_TYPES.WILD_FINAL_ATTACK });
    const sevenActions = Array.from({ length: 7 }, () =>
      createCard({ color: 'red', type: CARD_TYPES.SKIP })
    );
    let s2 = makeControlledState({
      botCount: 2,
      hands: [[fa2, ...sevenActions], [filler], [filler]],
      botCoinSides: [COIN_SIDES.NO_MERCY, COIN_SIDES.NO_MERCY],
    });
    s2 = playCard(s2, 'human', fa2.id, { chosenColor: 'red' });
    expect(s2.lastFinalAttack.actionCount).toBe(7);
    expect(s2.lastFinalAttack.megaTrigger).toBe(true);
    // bot-1 received 25 cards (1 + 25 = 26 >= 25) and had No Mercy coin -> eliminated!
    expect(s2.players[1].eliminated).toBe(true);
    // bot-2 received 5 cards (1 + 5 = 6)
    expect(s2.players[2].hand.length).toBe(6);
  });

  it('Wild Sudden Death forces all active players (including actor) to draw up to 24 cards', () => {
    const sudden = createCard({ color: 'wild', type: CARD_TYPES.WILD_SUDDEN_DEATH });
    const keep = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 2 });

    let state = makeControlledState({
      botCount: 2,
      hands: [[sudden, keep], [keep, keep], [keep]],
    });

    state = playCard(state, 'human', sudden.id, { chosenColor: 'green' });
    expect(state.activeColor).toBe('green');
    expect(state.players[0].hand.length).toBe(SUDDEN_DEATH_TARGET);
    expect(state.players[1].hand.length).toBe(SUDDEN_DEATH_TARGET);
    expect(state.players[2].hand.length).toBe(SUDDEN_DEATH_TARGET);
    expect(state.players.every((p) => !p.eliminated)).toBe(true);
  });

  it('Mercy Coin (defensive) puts hand under draw pile and draws 7 new cards on your turn', () => {
    const oldCards = Array.from({ length: 12 }, (_, i) =>
      createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: (i % 8) + 1 })
    );
    const botCard = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 3 });

    const state = makeControlledState({
      botCount: 1,
      hands: [oldCards, [botCard]],
      humanCoinSide: COIN_SIDES.MERCY,
    });
    const oldIds = oldCards.map((c) => c.id);

    const next = activateMercyCoin(state, 'human');
    expect(next.players[0].coin.used).toBe(true);
    expect(next.players[0].hand.length).toBe(7);
    // Old cards were placed at the BOTTOM (index 0..11) of drawPile
    expect(next.drawPile.slice(0, 12).map((c) => c.id)).toEqual(oldIds);
    // Still human's turn
    expect(next.currentPlayerIndex).toBe(0);
  });

  it('Mercy Coin cannot be used proactively during pendingDraw; triggers after drawing 25+ (15 + 10 -> save to 7)', () => {
    const wild10 = createCard({ color: 'wild', type: CARD_TYPES.WILD_DRAW10 });
    const filler = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 4 });
    const humanHand = Array.from({ length: 15 }, (_, i) =>
      createCard({ color: 'green', type: CARD_TYPES.NUMBER, value: (i % 8) + 1 })
    );

    let state = makeControlledState({
      botCount: 1,
      hands: [humanHand, [wild10, filler]],
      humanCoinSide: COIN_SIDES.MERCY,
    });
    state.currentPlayerIndex = 1;

    // Bot plays Wild +10 -> human has 15 cards and faces pendingDraw = 10
    state = playCard(state, 'bot-1', wild10.id, { chosenColor: 'red' });
    expect(state.pendingDraw).toBe(10);

    // Proactive Mercy activation is blocked while pendingDraw > 0 (avoids 7 + 10 = 17 trap)
    expect(activateMercyCoin(state, 'human')).toBe(state);

    // Human draws the +10 (15 + 10 = 25 >= 25) -> mercy_save triggers immediately!
    state = drawAction(state, 'human');
    expect(state.phase).toBe('mercy_save');
    expect(state.pendingAction.cardCount).toBe(25);
    expect(state.pendingDraw).toBe(0);

    // Human activates Mercy Coin -> discards all 25 cards and survives with 7 new cards!
    state = resolveMercySave(state, true);
    expect(state.phase).toBe('playing');
    expect(state.players[0].eliminated).toBe(false);
    expect(state.players[0].hand.length).toBe(7);
    expect(state.players[0].coin.used).toBe(true);
  });

  it('No Mercy Coin doubles draw penalty (+4 -> +8, +10 -> +20) while keeping base value for stacking', () => {
    const draw4Red = createCard({ color: 'red', type: CARD_TYPES.DRAW4 });
    const draw4Blue = createCard({ color: 'blue', type: CARD_TYPES.DRAW4 });
    const wild10A = createCard({ color: 'wild', type: CARD_TYPES.WILD_DRAW10 });
    const wild10B = createCard({ color: 'wild', type: CARD_TYPES.WILD_DRAW10 });
    const draw2Green = createCard({ color: 'green', type: CARD_TYPES.DRAW2 });
    const filler = createCard({ color: 'yellow', type: CARD_TYPES.NUMBER, value: 1 });

    let state = makeControlledState({
      botCount: 1,
      hands: [
        [draw4Red, wild10B, filler],
        [draw4Blue, wild10A, draw2Green, filler],
      ],
      humanCoinSide: COIN_SIDES.NO_MERCY,
      botCoinSides: [COIN_SIDES.NO_MERCY],
    });

    // Human plays +4 with No Mercy Coin -> adds +8 to pendingDraw, base value stays 4!
    state = playCard(state, 'human', draw4Red.id, { useNoMercyCoin: true });
    expect(state.players[0].coin.used).toBe(true);
    expect(state.pendingDraw).toBe(8);
    expect(state.lastDrawValue).toBe(4);
    // Opponent CAN still stack a regular +4 (base 4 >= 4), cannot stack +2 (2 < 4)
    expect(canPlayCard(draw4Blue, state)).toBe(true);
    expect(canPlayCard(draw2Green, state)).toBe(false);

    // Bot stacks Wild +10 with its own No Mercy Coin -> adds +20 (total +28), base value stays 10!
    state = playCard(state, 'bot-1', wild10A.id, {
      chosenColor: 'blue',
      useNoMercyCoin: true,
    });
    expect(state.players[1].coin.used).toBe(true);
    expect(state.pendingDraw).toBe(28);
    expect(state.lastDrawValue).toBe(10);

    // Human CAN stack a regular Wild +10 (base 10 >= 10) on top of Wild +10 x2 -> total +38!
    expect(canPlayCard(wild10B, state)).toBe(true);
    state = playCard(state, 'human', wild10B.id, { chosenColor: 'red' });
    expect(state.pendingDraw).toBe(38);
    expect(state.lastDrawValue).toBe(10);
  });

  it('Color Roulette reveals cards until chosen color (ignoring wilds) and skips victim turn', () => {
    const roulette = createCard({ color: 'wild', type: CARD_TYPES.WILD_COLOR_ROULETTE });
    const keep = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 3 });

    const cMatch = createCard({ color: 'green', type: CARD_TYPES.NUMBER, value: 8 });
    const cWild = createCard({ color: 'wild', type: CARD_TYPES.WILD_DRAW6 });
    const cMiss = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 2 });

    let state = makeControlledState({
      botCount: 2,
      hands: [[roulette, keep], [keep], [keep]],
      drawPile: [cMatch, cWild, cMiss],
    });

    state = playCard(state, 'human', roulette.id);
    expect(state.phase).toBe('choosing_roulette_color');
    state = resolveColorRoulette(state, 'green');
    expect(state.activeColor).toBe('green');
    expect(state.players[1].hand.length).toBe(4);
    expect(state.currentPlayerIndex).toBe(2);
  });

  it('enforces UNO call and +2 penalty when caught before next turn starts', () => {
    const c1 = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 2 });
    const c2 = createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: 9 });
    const botCard = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 8 });

    let s1 = makeControlledState({
      botCount: 1,
      hands: [[c1, c2], [botCard, c2]],
    });
    s1 = playCard(s1, 'human', c1.id);
    expect(s1.unoVulnerablePlayerId).toBe('human');
    s1 = catchUno(s1, 'bot-1');
    expect(s1.players[0].hand.length).toBe(3);

    let s2 = makeControlledState({
      botCount: 1,
      hands: [[c1, c2], [botCard, c2]],
    });
    // Cannot declare UNO when holding more than 1 card (even with Discard All)
    const sMany = makeControlledState({
      botCount: 1,
      hands: [
        [c1, c2, createCard({ color: 'red', type: CARD_TYPES.DISCARD_ALL })],
        [botCard, c2],
      ],
    });
    expect(declareUno(sMany, 'human')).toBe(sMany);

    s2 = playCard(s2, 'human', c1.id);
    s2 = declareUno(s2, 'human');
    expect(s2.unoVulnerablePlayerId).toBe(null);
    expect(MERCY_LIMIT).toBe(25);
  });

  it('supports multiplayer customPlayers with Firebase UIDs and sequential Mercy saves', () => {
    const state = createInitialGameState({
      customPlayers: [
        { id: 'uid-alice', name: '@alice', avatar: '🦊', isBot: false, coinSide: COIN_SIDES.NO_MERCY },
        { id: 'uid-bob', name: '@bob', avatar: '🐉', isBot: false, coinSide: COIN_SIDES.MERCY },
        { id: 'uid-carol', name: '@carol', avatar: '👑', isBot: false, coinSide: COIN_SIDES.MERCY },
      ],
      includeExpansion: true,
    });

    expect(state.players.map((p) => p.id)).toEqual(['uid-alice', 'uid-bob', 'uid-carol']);
    expect(state.players[0].avatar).toBe('🦊');
    expect(state.players[1].coin.side).toBe(COIN_SIDES.MERCY);

    // Simulate Alice unleashing Wild Final Attack with 7 actions while Carol already has 21 cards
    const fa = createCard({ color: 'wild', type: CARD_TYPES.WILD_FINAL_ATTACK });
    const sevenActions = Array.from({ length: 7 }, () =>
      createCard({ color: 'red', type: CARD_TYPES.SKIP })
    );
    const carol21 = Array.from({ length: 21 }, (_, i) =>
      createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: (i % 8) + 1 })
    );
    const bob1 = [createCard({ color: 'green', type: CARD_TYPES.NUMBER, value: 3 })];

    state.players[0].hand = [fa, ...sevenActions];
    state.players[1].hand = bob1;
    state.players[2].hand = carol21;
    state.currentPlayerIndex = 0;

    // Both Bob (1+25=26) and Carol (21+5=26) hit 25+ with unused Mercy coins!
    let next = playCard(state, 'uid-alice', fa.id, { chosenColor: 'red' });
    expect(next.phase).toBe('mercy_save');
    const firstSaver = next.pendingAction.playerId;
    expect(['uid-bob', 'uid-carol']).toContain(firstSaver);

    // First player uses Mercy -> engine immediately prompts the second human who also crossed 25!
    next = resolveMercySave(next, true);
    expect(next.phase).toBe('mercy_save');
    expect(next.pendingAction.playerId).not.toBe(firstSaver);

    // Second player uses Mercy -> game resumes cleanly with both at 7 cards!
    next = resolveMercySave(next, true);
    expect(next.phase).toBe('playing');
    expect(next.players[1].hand.length).toBe(7);
    expect(next.players[2].hand.length).toBe(7);
  });

  it('serializes and hydrates gameState safely when Firebase RTDB omits empty arrays', () => {
    const initial = createInitialGameState({ botCount: 1 });
    const serialized = serializeGameState(initial);

    // Simulate Firebase RTDB stripping empty arrays
    delete serialized.removedCards;
    serialized.players[1].hand = undefined;

    const hydrated = hydrateGameState(serialized);
    expect(Array.isArray(hydrated.removedCards)).toBe(true);
    expect(hydrated.removedCards.length).toBe(0);
    expect(Array.isArray(hydrated.players[1].hand)).toBe(true);
    expect(hydrated.players[1].hand.length).toBe(0);
  });

  it('handles online abandonment: crowns remaining player in 1v1 and advances turn in 3-player', () => {
    // 1v1 abandonment -> immediate victory by opponent_abandoned
    const s1v1 = createInitialGameState({
      customPlayers: [
        { id: 'uid-a', name: '@alice', isBot: false, coinSide: COIN_SIDES.MERCY },
        { id: 'uid-b', name: '@bob', isBot: false, coinSide: COIN_SIDES.NO_MERCY },
      ],
    });
    const after1v1 = applyPlayerAbandonment(s1v1, 'uid-b');
    expect(after1v1.phase).toBe('game_over');
    expect(after1v1.winnerId).toBe('uid-a');
    expect(after1v1.winReason).toBe('opponent_abandoned');
    expect(after1v1.abandonedByName).toBe('@bob');

    // 3-player abandonment while quitter held the turn -> unblocks and moves to next player
    const s3p = createInitialGameState({
      customPlayers: [
        { id: 'uid-a', name: '@alice', isBot: false, coinSide: COIN_SIDES.MERCY },
        { id: 'uid-b', name: '@bob', isBot: false, coinSide: COIN_SIDES.NO_MERCY },
        { id: 'uid-c', name: '@carol', isBot: false, coinSide: COIN_SIDES.MERCY },
      ],
    });
    s3p.currentPlayerIndex = 0; // Alice's turn
    const after3p = applyPlayerAbandonment(s3p, 'uid-a');
    expect(after3p.phase).toBe('playing');
    expect(after3p.players[0].eliminated).toBe(true);
    expect(after3p.players[0].abandoned).toBe(true);
    expect(after3p.currentPlayerIndex).toBe(1); // Advances cleanly to Bob
  });

  it('supports up to 6 players cleanly (bots + humans) with full hand dealing and Card 0 rotation', () => {
    expect(MAX_ROOM_PLAYERS).toBe(6);

    const state6 = createInitialGameState({
      botCount: 5,
      includeExpansion: true,
    });
    expect(state6.players.length).toBe(6);
    expect(state6.players.every((p) => p.hand.length === 7)).toBe(true);

    // Card 0 rotates all 6 hands clockwise
    const zeroRed = createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 0 });
    const markers = Array.from({ length: 6 }, (_, i) =>
      createCard({ color: 'blue', type: CARD_TYPES.NUMBER, value: (i % 6) + 1 })
    );
    state6.discardPile = [createCard({ color: 'red', type: CARD_TYPES.NUMBER, value: 5 })];
    state6.activeColor = 'red';
    state6.currentPlayerIndex = 0;
    state6.players[0].hand = [zeroRed, markers[0]];
    for (let i = 1; i < 6; i++) {
      state6.players[i].hand = [markers[i]];
    }

    const rotated = playCard(state6, 'human', zeroRed.id);
    expect(rotated.players[0].hand.map((c) => c.id)).toEqual([markers[5].id]);
    for (let i = 1; i < 6; i++) {
      expect(rotated.players[i].hand.map((c) => c.id)).toEqual([markers[i - 1].id]);
    }
  });
});
